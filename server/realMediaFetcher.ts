import { execFile } from 'child_process';
import crypto from 'crypto';
import ffmpegPath from 'ffmpeg-static';
import fs from 'fs';
import path from 'path';
import { promisify } from 'util';
import {
  getOpenSourceBgmCandidates,
  resolveOpenSourceBgmTrack,
} from './openSourceBgm';

const execFileAsync = promisify(execFile);

const CACHE_ROOT = path.resolve(process.cwd(), 'uploads', 'media_cache');
const MOTION_IMG_CACHE_DIR = path.join(CACHE_ROOT, 'motion_imgs');
const SFX_CACHE_DIR = path.join(CACHE_ROOT, 'sfx');
const BGM_CACHE_DIR = path.join(CACHE_ROOT, 'bgm');

for (const dir of [MOTION_IMG_CACHE_DIR, SFX_CACHE_DIR, BGM_CACHE_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

const HTTP_HEADERS = {
  'User-Agent': 'ZingAIStudio/1.0 (+https://zingai.local; contact@zingai.local)',
  Accept: 'application/json, */*',
};

export interface FetchedAudioAsset {
  url: string;
  query: string;
  sourceName: string;
}

function getFfmpeg(): string {
  if (!ffmpegPath) throw new Error('ffmpeg-static not found');
  return ffmpegPath;
}

function hashKey(prefix: string, input: string): string {
  return `${prefix}-${crypto.createHash('sha1').update(input.trim().toLowerCase()).digest('hex').slice(0, 14)}`;
}

async function fetchJsonSafe(url: string, headers: Record<string, string> = {}, timeoutMs = 9000): Promise<any | null> {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: { ...HTTP_HEADERS, ...headers },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

async function downloadBinarySafe(
  url: string,
  destPath: string,
  expectedPrefix: 'image/' | 'video/' | 'audio/' | 'any',
  minBytes = 3500,
  maxBytes = 18 * 1024 * 1024
): Promise<boolean> {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(14000),
      headers: {
        'User-Agent': HTTP_HEADERS['User-Agent'],
        Accept: '*/*',
      },
      redirect: 'follow',
    });
    if (!res.ok) return false;

    const ct = (res.headers.get('content-type') || '').toLowerCase();
    const isOggOrWebm = ct.includes('ogg') || ct.includes('webm');
    const validType =
      expectedPrefix === 'any' ||
      !ct ||
      ct.startsWith(expectedPrefix) ||
      ct.includes('octet-stream') ||
      ((expectedPrefix === 'video/' || expectedPrefix === 'audio/') && isOggOrWebm);
    if (!validType) {
      return false;
    }

    const lenHeader = Number(res.headers.get('content-length') || 0);
    if (lenHeader > maxBytes) return false;

    const arrBuf = await res.arrayBuffer();
    if (arrBuf.byteLength < minBytes || arrBuf.byteLength > maxBytes) return false;

    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    fs.writeFileSync(destPath, Buffer.from(arrBuf));
    return true;
  } catch {
    return false;
  }
}

/**
 * Extracts normalized stereo MP3 audio from ANY uploaded audio or video (e.g., trending song or Reference Reel).
 */
export async function extractCleanBgmAudio(
  inputPath: string,
  outMp3Path: string,
  maxDurationSec = 95
): Promise<boolean> {
  try {
    fs.mkdirSync(path.dirname(outMp3Path), { recursive: true });
    await execFileAsync(getFfmpeg(), [
      '-y',
      '-t',
      String(maxDurationSec),
      '-i',
      inputPath,
      '-vn',
      '-acodec',
      'libmp3lame',
      '-ar',
      '44100',
      '-ac',
      '2',
      '-b:a',
      '192k',
      outMp3Path,
    ]);
    return fs.existsSync(outMp3Path) && fs.statSync(outMp3Path).size > 4000;
  } catch {
    return false;
  }
}

interface ImageCandidate {
  url: string;
  title: string;
  sourceRank: number;
  score: number;
}

const ENTITY_STOP_WORDS = new Set([
  'the',
  'a',
  'an',
  'of',
  'in',
  'on',
  'for',
  'with',
  'and',
  'or',
  'photo',
  'image',
  'picture',
  'pic',
  'hd',
  '4k',
  'real',
  'close',
  'up',
  'shot',
  'background',
  'modern',
  'smartphone',
  'mobile',
  'phone',
  'laptop',
  'product',
  'device',
]);

function extractEntityTokens(query: string): string[] {
  return query
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !ENTITY_STOP_WORDS.has(w));
}

function scoreImageCandidate(query: string, title: string, url: string, sourceRank: number): number {
  const hay = `${title} ${decodeURIComponent(url)}`.toLowerCase();
  const qTokens = query
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
  const entityTokens = extractEntityTokens(query);

  let score = sourceRank * 10;
  let entityHits = 0;
  for (const tok of entityTokens) {
    if (hay.includes(tok)) {
      score += 35;
      entityHits++;
    }
  }
  for (const tok of qTokens) {
    if (hay.includes(tok)) score += 8;
  }
  // Heavily penalize generic candidates that miss ALL core entity words (e.g., generic phone when "oneplus" asked)
  if (entityTokens.length > 0 && entityHits === 0) {
    score -= 45;
  }
  return score;
}

/**
 * Uses Gemini 3.1 Flash-Lite Vision (~0.9s) to pick ONLY an image that accurately depicts the target subject.
 */
async function selectBestImageWithGeminiVision(
  query: string,
  candidates: Array<{ filePath: string; title: string; mimeType: string }>
): Promise<number> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || candidates.length === 0) return candidates.length > 0 ? 0 : -1;

  const parts: any[] = [];
  candidates.forEach((c, idx) => {
    parts.push({ text: `Candidate ${idx} (title: "${c.title}"):` });
    parts.push({
      inlineData: {
        mimeType: c.mimeType,
        data: fs.readFileSync(c.filePath).toString('base64'),
      },
    });
  });

  parts.push({
    text: `Strict visual relevance judge:
Requested target subject: "${query}".
Inspect Candidates 0..${candidates.length - 1} above.
RULES:
1. Pick the single index (0..${candidates.length - 1}) of the sharpest, cleanest image that UNAMBIGUOUSLY and ACCURATELY depicts "${query}".
2. CRITICAL BRAND / PRODUCT CHECK: If "${query}" mentions a specific brand, model, or person (e.g. "OnePlus", "iPhone", "Samsung", "Tesla", "Nike", celebrity name), REJECT generic lookalikes (e.g. if "${query}" says "OnePlus", reject generic phones or iPhones that don't clearly belong to OnePlus!).
3. Reject images with ugly watermarks, blurry icons, unrelated charts, or wrong subjects.
4. If NONE of the candidates accurately match "${query}", return bestIndex: -1.
Return strictly JSON: {"bestIndex": number, "reason": "short phrase"}`,
  });

  for (const model of ['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite']) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          signal: AbortSignal.timeout(12000),
          headers: { 'Content-Type': 'application/json', 'X-goog-api-key': apiKey },
          body: JSON.stringify({
            contents: [{ parts }],
            generationConfig: {
              temperature: 0.1,
              responseMimeType: 'application/json',
              responseSchema: {
                type: 'OBJECT',
                required: ['bestIndex', 'reason'],
                properties: {
                  bestIndex: { type: 'INTEGER' },
                  reason: { type: 'STRING' },
                },
              },
            },
          }),
        }
      );
      if (!res.ok) continue;
      const json = await res.json();
      const raw = json?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      const idx = Number(parsed.bestIndex);
      if (Number.isInteger(idx) && idx >= -1 && idx < candidates.length) {
        console.log(`🖼️ Gemini Vision check for "${query}": bestIndex=${idx} (${parsed.reason})`);
        return idx;
      }
    } catch {
      // try next vision fallback
    }
  }

  return 0;
}

/**
 * Fetches & Gemini-Vision-verifies an exact high-res image for a motion card (Google Custom Search -> Wikipedia/Wikimedia exact entities -> stock fallback).
 */
export async function fetchMotionGraphicPhotoAsset(
  query: string
): Promise<{ url: string; query: string } | null> {
  const cleanQ = query.trim().replace(/\s+/g, ' ');
  if (!cleanQ) return null;

  const key = hashKey('mimg2', cleanQ);
  const cachedJpg = path.join(MOTION_IMG_CACHE_DIR, `${key}.jpg`);
  if (fs.existsSync(cachedJpg) && fs.statSync(cachedJpg).size > 8000) {
    return {
      url: `/media/media_cache/motion_imgs/${key}.jpg`,
      query: cleanQ,
    };
  }

  // Block raw .svg files and map/flag/coat_of_arms stubs, while still allowing Wikimedia rendered .svg.png thumbs
  const badUrlRe = /(\.(svg|gif)(\?|$)|coat_of_arms|location_map|flag_of|_signature\.)/i;
  const rawCandidates: ImageCandidate[] = [];

  const pushCand = (url: unknown, title: unknown, sourceRank: number) => {
    if (typeof url !== 'string' || !url.startsWith('http') || badUrlRe.test(url)) return;
    const t = typeof title === 'string' ? title : '';
    rawCandidates.push({
      url,
      title: t,
      sourceRank,
      score: scoreImageCandidate(cleanQ, t, url, sourceRank),
    });
  };

  // 1. Official Google Custom Search JSON API (Exact Google Images when GOOGLE_SEARCH_API_KEY + GOOGLE_SEARCH_CX set)
  const gKey = process.env.GOOGLE_SEARCH_API_KEY;
  const gCx = process.env.GOOGLE_SEARCH_CX;
  if (gKey && gCx) {
    const gUrl = `https://www.googleapis.com/customsearch/v1?key=${encodeURIComponent(gKey)}&cx=${encodeURIComponent(gCx)}&q=${encodeURIComponent(cleanQ)}&searchType=image&num=6&imgSize=large&safe=active`;
    const gData = await fetchJsonSafe(gUrl);
    if (Array.isArray(gData?.items)) {
      for (const item of gData.items) {
        pushCand(item?.link, `${item?.title || ''} ${item?.snippet || ''}`, 5);
      }
    }
  }

  // 2. Wikipedia Exact Entity PageImages + Wikimedia Commons Bitmap Search (Best zero-key match for brands, phones, cars, people, places)
  const [wpData, wcData] = await Promise.all([
    fetchJsonSafe(
      `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(cleanQ)}&gsrlimit=5&prop=pageimages&piprop=thumbnail&pithumbsize=1080&format=json`
    ),
    fetchJsonSafe(
      `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(`${cleanQ} filetype:bitmap`)}&gsrlimit=5&prop=imageinfo&iiprop=url|mime|size&iiurlwidth=1080&format=json`
    ),
  ]);

  if (wpData?.query?.pages) {
    for (const page of Object.values(wpData.query.pages) as any[]) {
      const w = Number(page?.thumbnail?.width || 0);
      if (w === 0 || w >= 380) {
        pushCand(page?.thumbnail?.source, page?.title || '', 4);
      }
    }
  }
  if (wcData?.query?.pages) {
    for (const page of Object.values(wcData.query.pages) as any[]) {
      const info = Array.isArray(page?.imageinfo) ? page.imageinfo[0] : null;
      const mime = String(info?.mime || '').toLowerCase();
      if (mime.includes('jpeg') || mime.includes('png') || mime.includes('webp')) {
        pushCand(info?.thumburl || info?.url, page?.title || '', 3.8);
      }
    }
  }

  // 3. Openverse + Optional Stock APIs (scored so generic mismatches lose to exact entity results)
  const entityTokens = extractEntityTokens(cleanQ);
  const [ovData, pData, pxData] = await Promise.all([
    fetchJsonSafe(
      `https://api.openverse.org/v1/images/?q=${encodeURIComponent(cleanQ)}&page_size=6&mature=false`
    ),
    process.env.PEXELS_API_KEY
      ? fetchJsonSafe(
          `https://api.pexels.com/v1/search?query=${encodeURIComponent(cleanQ)}&per_page=3&orientation=portrait`,
          { Authorization: process.env.PEXELS_API_KEY }
        )
      : Promise.resolve(null),
    process.env.PIXABAY_API_KEY
      ? fetchJsonSafe(
          `https://pixabay.com/api/?key=${encodeURIComponent(process.env.PIXABAY_API_KEY)}&q=${encodeURIComponent(cleanQ)}&image_type=photo&per_page=3&safesearch=true`
        )
      : Promise.resolve(null),
  ]);

  if (Array.isArray(ovData?.results)) {
    for (const item of ovData.results) {
      const w = Number(item?.width || 0);
      const tags = Array.isArray(item?.tags) ? item.tags.map((t: any) => t?.name || '').join(' ') : '';
      if (w === 0 || w >= 480) {
        pushCand(item?.url || item?.thumbnail, `${item?.title || ''} ${tags}`, 2.5);
      }
    }
  }
  if (Array.isArray(pData?.photos)) {
    for (const ph of pData.photos) {
      pushCand(ph?.src?.large2x || ph?.src?.large, ph?.alt || '', entityTokens.length > 0 ? 1.5 : 3.2);
    }
  }
  if (Array.isArray(pxData?.hits)) {
    for (const hit of pxData.hits) {
      pushCand(hit?.largeImageURL || hit?.webformatURL, hit?.tags || '', entityTokens.length > 0 ? 1.5 : 3.0);
    }
  }

  // Deduplicate by URL & rank highest exact-entity score first
  const seenUrls = new Set<string>();
  const ranked = rawCandidates
    .filter((c) => {
      if (seenUrls.has(c.url)) return false;
      seenUrls.add(c.url);
      return true;
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  // Download up to 3 top candidates and verify with Gemini Vision
  const downloaded: Array<{ rawJpg: string; title: string; mimeType: string }> = [];
  for (let i = 0; i < ranked.length && downloaded.length < 3; i++) {
    const cand = ranked[i];
    const tmpRaw = path.join(MOTION_IMG_CACHE_DIR, `${key}_cand_${i}_raw`);
    const candJpg = path.join(MOTION_IMG_CACHE_DIR, `${key}_cand_${i}.jpg`);
    const ok = await downloadBinarySafe(cand.url, tmpRaw, 'image/', 10000, 12 * 1024 * 1024);
    if (!ok) continue;

    try {
      await execFileAsync(getFfmpeg(), [
        '-y',
        '-i',
        tmpRaw,
        '-vf',
        'scale=min(1080\\,iw):-2:flags=lanczos',
        '-q:v',
        '2',
        '-frames:v',
        '1',
        candJpg,
      ]);
      fs.unlink(tmpRaw, () => {});
      if (fs.existsSync(candJpg) && fs.statSync(candJpg).size > 8000) {
        downloaded.push({ rawJpg: candJpg, title: cand.title, mimeType: 'image/jpeg' });
      }
    } catch {
      fs.unlink(tmpRaw, () => {});
      fs.unlink(candJpg, () => {});
    }
  }

  if (downloaded.length === 0) return null;

  const pickedIdx = await selectBestImageWithGeminiVision(
    cleanQ,
    downloaded.map((d) => ({ filePath: d.rawJpg, title: d.title, mimeType: d.mimeType }))
  );

  let wonPath: string | null = null;
  if (pickedIdx >= 0 && downloaded[pickedIdx]) {
    fs.renameSync(downloaded[pickedIdx].rawJpg, cachedJpg);
    wonPath = `/media/media_cache/motion_imgs/${key}.jpg`;
  }

  for (let i = 0; i < downloaded.length; i++) {
    if (i !== pickedIdx) {
      fs.unlink(downloaded[i].rawJpg, () => {});
    }
  }

  return wonPath ? { url: wonPath, query: cleanQ } : null;
}

function seededIndex(seed: string, len: number): number {
  if (len <= 1) return 0;
  const h = crypto.createHash('sha1').update(seed || String(Date.now())).digest();
  return h.readUInt32BE(0) % len;
}

function rotateArrayBySeed<T>(items: T[], seed: string): T[] {
  if (items.length <= 1 || !seed) return items;
  const offset = seededIndex(seed, items.length);
  return [...items.slice(offset), ...items.slice(0, offset)];
}

/**
 * Searches & caches unique real SFX MP3/WAV per video beat from Freesound / Openverse Audio.
 */
export async function fetchRealSfxAsset(
  query: string,
  variationSeed = ''
): Promise<FetchedAudioAsset | null> {
  const cleanQ = query.trim().replace(/\s+/g, ' ');
  if (!cleanQ) return null;

  const key = hashKey('sfx', `${cleanQ}:${variationSeed}`);
  const cachedMp3 = path.join(SFX_CACHE_DIR, `${key}.mp3`);
  if (fs.existsSync(cachedMp3) && fs.statSync(cachedMp3).size > 1500) {
    return {
      url: `/media/media_cache/sfx/${key}.mp3`,
      query: cleanQ,
      sourceName: 'Cached Real SFX',
    };
  }

  const fsKey = process.env.FREESOUND_API_KEY;
  if (fsKey) {
    const url = `https://freesound.org/apiv2/search/text/?query=${encodeURIComponent(cleanQ)}&filter=duration:[0.08%20TO%202.2]&fields=id,name,previews&page_size=10&token=${encodeURIComponent(fsKey)}`;
    const data = await fetchJsonSafe(url);
    if (Array.isArray(data?.results)) {
      const pool = rotateArrayBySeed<any>(data.results, variationSeed || cleanQ);
      for (const r of pool) {
        const prev = r?.previews?.['preview-hq-mp3'] || r?.previews?.['preview-lq-mp3'];
        if (typeof prev === 'string') {
          const ok = await downloadBinarySafe(prev, cachedMp3, 'audio/', 1500, 3 * 1024 * 1024);
          if (ok) {
            return {
              url: `/media/media_cache/sfx/${key}.mp3`,
              query: cleanQ,
              sourceName: `Freesound: ${r.name || cleanQ}`,
            };
          }
        }
      }
    }
  }

  // Zero-Key Openverse Audio SFX fallback (rotated per video variation seed)
  const ovUrl = `https://api.openverse.org/v1/audio/?q=${encodeURIComponent(cleanQ)}&page_size=10`;
  const ovData = await fetchJsonSafe(ovUrl);
  if (Array.isArray(ovData?.results)) {
    const pool = rotateArrayBySeed<any>(ovData.results, variationSeed || cleanQ);
    for (const r of pool) {
      const audioUrl = r?.url;
      if (typeof audioUrl === 'string') {
        const tmpRaw = path.join(SFX_CACHE_DIR, `${key}_raw`);
        const ok = await downloadBinarySafe(audioUrl, tmpRaw, 'audio/', 1200, 4 * 1024 * 1024);
        if (ok) {
          const mp3Ok = await extractCleanBgmAudio(tmpRaw, cachedMp3, 1.5);
          fs.unlink(tmpRaw, () => {});
          if (mp3Ok) {
            return {
              url: `/media/media_cache/sfx/${key}.mp3`,
              query: cleanQ,
              sourceName: `Openverse SFX: ${r.title || cleanQ}`,
            };
          }
        }
      }
    }
  }

  return null;
}

/**
 * Searches & caches unique royalty-free BGM per video from Jamendo / Freesound / Openverse Audio.
 */
export async function fetchRealBgmAsset(
  moodQuery: string,
  variationSeed = ''
): Promise<FetchedAudioAsset | null> {
  const cleanQ = moodQuery.trim().replace(/\s+/g, ' ');
  if (!cleanQ) return null;

  const key = hashKey('bgm', `${cleanQ}:${variationSeed}`);
  const cachedMp3 = path.join(BGM_CACHE_DIR, `${key}.mp3`);
  if (fs.existsSync(cachedMp3) && fs.statSync(cachedMp3).size > 15000) {
    return {
      url: `/media/media_cache/bgm/${key}.mp3`,
      query: cleanQ,
      sourceName: 'Cached Real Music',
    };
  }

  const jamendoId = process.env.JAMENDO_CLIENT_ID;
  if (jamendoId) {
    const jUrl = `https://api.jamendo.com/v3.0/tracks/?client_id=${encodeURIComponent(jamendoId)}&format=json&limit=10&search=${encodeURIComponent(cleanQ)}&vocalinstrumental=instrumental&audioformat=mp32`;
    const jData = await fetchJsonSafe(jUrl);
    if (Array.isArray(jData?.results)) {
      const pool = rotateArrayBySeed<any>(jData.results, variationSeed || cleanQ);
      for (const tr of pool) {
        if (typeof tr?.audio === 'string') {
          const ok = await downloadBinarySafe(tr.audio, cachedMp3, 'audio/', 15000, 15 * 1024 * 1024);
          if (ok) {
            return {
              url: `/media/media_cache/bgm/${key}.mp3`,
              query: cleanQ,
              sourceName: `Jamendo: ${tr.name || cleanQ}`,
            };
          }
        }
      }
    }
  }

  const fsKey = process.env.FREESOUND_API_KEY;
  if (fsKey) {
    const fUrl = `https://freesound.org/apiv2/search/text/?query=${encodeURIComponent(`${cleanQ} music beat loop`)}&filter=duration:[12%20TO%20120]&fields=id,name,previews&page_size=10&token=${encodeURIComponent(fsKey)}`;
    const fData = await fetchJsonSafe(fUrl);
    if (Array.isArray(fData?.results)) {
      const pool = rotateArrayBySeed<any>(fData.results, variationSeed || cleanQ);
      for (const r of pool) {
        const prev = r?.previews?.['preview-hq-mp3'] || r?.previews?.['preview-lq-mp3'];
        if (typeof prev === 'string') {
          const ok = await downloadBinarySafe(prev, cachedMp3, 'audio/', 15000, 15 * 1024 * 1024);
          if (ok) {
            return {
              url: `/media/media_cache/bgm/${key}.mp3`,
              query: cleanQ,
              sourceName: `Freesound Music: ${r.name || cleanQ}`,
            };
          }
        }
      }
    }
  }

  // Zero-Key Open-Source CC0 / CC-BY Music Fallback (Internet Archive royalty-free collections)
  const archiveCandidates = getOpenSourceBgmCandidates(cleanQ, variationSeed);
  const dynamicCandidate = await resolveOpenSourceBgmTrack(cleanQ, variationSeed, 8_000_000);
  const orderedPool = dynamicCandidate
    ? [
        dynamicCandidate,
        ...archiveCandidates.filter((c) => c.url !== dynamicCandidate.url),
      ]
    : archiveCandidates;

  for (const track of orderedPool.slice(0, 6)) {
    const tmpRaw = path.join(BGM_CACHE_DIR, `${key}_raw`);
    const ok = await downloadBinarySafe(track.url, tmpRaw, 'audio/', 15000, 15 * 1024 * 1024);
    if (ok) {
      const mp3Ok = await extractCleanBgmAudio(tmpRaw, cachedMp3, 90);
      fs.unlink(tmpRaw, () => {});
      if (mp3Ok) {
        return {
          url: `/media/media_cache/bgm/${key}.mp3`,
          query: cleanQ,
          sourceName: track.sourceName || `Open-Source Music: ${track.title}`,
        };
      }
    }
  }

  return null;
}
