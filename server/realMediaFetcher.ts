import { execFile } from 'child_process';
import crypto from 'crypto';
import ffmpegPath from 'ffmpeg-static';
import fs from 'fs';
import path from 'path';
import { promisify } from 'util';
import { generateNanoBananaImage } from './nanoBanana';
import {
  getOpenSourceBgmCandidates,
  resolveOpenSourceBgmTrack,
} from './openSourceBgm';
import {
  getOpenSourceSfxCandidates,
  getOpenSourceVideoCandidates,
  resolveOpenSourceSfxAsset,
  resolveOpenSourceVideoAsset,
} from './openSourceMedia';

const execFileAsync = promisify(execFile);

const CACHE_ROOT = path.resolve(process.cwd(), 'uploads', 'media_cache');
const MOTION_IMG_CACHE_DIR = path.join(CACHE_ROOT, 'motion_imgs');
const VIDEO_CACHE_DIR = path.join(CACHE_ROOT, 'videos');
const SFX_CACHE_DIR = path.join(CACHE_ROOT, 'sfx');
const BGM_CACHE_DIR = path.join(CACHE_ROOT, 'bgm');

for (const dir of [MOTION_IMG_CACHE_DIR, VIDEO_CACHE_DIR, SFX_CACHE_DIR, BGM_CACHE_DIR]) {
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

export interface FetchedVideoAsset {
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
  maxBytes = 25 * 1024 * 1024
): Promise<boolean> {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(16000),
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
    if (!validType) return false;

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

/**
 * Generates & caches a bespoke AI visual image strictly via Google Nano Banana on local disk.
 */
export async function fetchNanoBananaMotionImageAsset(params: {
  prompt: string;
  spokenContext?: string;
  aspectRatio?: '1:1' | '9:16' | '4:5';
  paletteColors?: { bg?: string; primary?: string; secondary?: string };
  colorGrade?: string;
}): Promise<{ url: string; query: string } | null> {
  const apiKey = process.env.GEMINI_API_KEY || '';
  const cleanQ = params.prompt.trim().replace(/\s+/g, ' ');
  if (!cleanQ || !apiKey) return null;

  const key = hashKey('nb', `${cleanQ}:${params.aspectRatio || '1:1'}:${params.paletteColors?.primary || ''}`);
  const cachedImg = path.join(MOTION_IMG_CACHE_DIR, `${key}.jpg`);
  if (fs.existsSync(cachedImg) && fs.statSync(cachedImg).size > 8000) {
    return {
      url: `/media/media_cache/motion_imgs/${key}.jpg`,
      query: cleanQ,
    };
  }

  const generated = await generateNanoBananaImage({
    apiKey,
    subjectPrompt: cleanQ,
    spokenContext: params.spokenContext,
    aspectRatio: params.aspectRatio || '1:1',
    paletteColors: params.paletteColors,
    colorGrade: params.colorGrade,
  });

  const b64 = generated.dataUrl.split(',')[1];
  if (!b64) return null;

  const tmpRaw = path.join(MOTION_IMG_CACHE_DIR, `${key}_raw`);
  fs.writeFileSync(tmpRaw, Buffer.from(b64, 'base64'));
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
      cachedImg,
    ]);
    fs.unlink(tmpRaw, () => {});
    if (fs.existsSync(cachedImg) && fs.statSync(cachedImg).size > 8000) {
      return {
        url: `/media/media_cache/motion_imgs/${key}.jpg`,
        query: cleanQ,
      };
    }
  } catch {
    fs.renameSync(tmpRaw, cachedImg);
    return {
      url: `/media/media_cache/motion_imgs/${key}.jpg`,
      query: cleanQ,
    };
  }
  return null;
}

/**
 * Fetches & normalizes an open-source B-roll MP4 clip from Wikimedia Commons / Internet Archive CC libraries.
 */
export async function fetchOpenSourceBrollVideoAsset(
  query: string,
  variationSeed = ''
): Promise<FetchedVideoAsset | null> {
  const cleanQ = query.trim().replace(/\s+/g, ' ');
  if (!cleanQ) return null;

  const key = hashKey('osvid', `${cleanQ}:${variationSeed}`);
  const cachedMp4 = path.join(VIDEO_CACHE_DIR, `${key}.mp4`);
  if (fs.existsSync(cachedMp4) && fs.statSync(cachedMp4).size > 40000) {
    return {
      url: `/media/media_cache/videos/${key}.mp4`,
      query: cleanQ,
      sourceName: 'Cached Open-Source Video',
    };
  }

  const liveHit = await resolveOpenSourceVideoAsset(cleanQ, variationSeed, 15 * 1024 * 1024);
  const pool = liveHit
    ? [liveHit, ...getOpenSourceVideoCandidates(cleanQ, variationSeed).filter((c) => c.url !== liveHit.url)]
    : getOpenSourceVideoCandidates(cleanQ, variationSeed);

  for (const cand of pool.slice(0, 4)) {
    const tmpRaw = path.join(VIDEO_CACHE_DIR, `${key}_raw`);
    const ok = await downloadBinarySafe(cand.url, tmpRaw, 'video/', 40000, 20 * 1024 * 1024);
    if (!ok) continue;

    try {
      await execFileAsync(getFfmpeg(), [
        '-y',
        '-t',
        '5',
        '-i',
        tmpRaw,
        '-an',
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        '23',
        '-pix_fmt',
        'yuv420p',
        '-vf',
        'scale=720:-2:flags=lanczos',
        cachedMp4,
      ]);
      fs.unlink(tmpRaw, () => {});
      if (fs.existsSync(cachedMp4) && fs.statSync(cachedMp4).size > 30000) {
        return {
          url: `/media/media_cache/videos/${key}.mp4`,
          query: cleanQ,
          sourceName: cand.sourceName,
        };
      }
    } catch {
      fs.unlink(tmpRaw, () => {});
      fs.unlink(cachedMp4, () => {});
    }
  }

  return null;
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
 * Fetches & caches unique open-source SFX MP3 per beat from Freesound (if key set) or Archive CC SFX collections.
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
      sourceName: 'Cached Open-Source SFX',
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

  const resolvedSfx = await resolveOpenSourceSfxAsset(cleanQ, variationSeed);
  const candidates = resolvedSfx
    ? [resolvedSfx, ...getOpenSourceSfxCandidates(cleanQ, variationSeed).filter((c) => c.url !== resolvedSfx.url)]
    : getOpenSourceSfxCandidates(cleanQ, variationSeed);

  for (const sfx of candidates.slice(0, 4)) {
    const tmpRaw = path.join(SFX_CACHE_DIR, `${key}_raw`);
    const ok = await downloadBinarySafe(sfx.url, tmpRaw, 'audio/', 1200, 4 * 1024 * 1024);
    if (ok) {
      const mp3Ok = await extractCleanBgmAudio(tmpRaw, cachedMp3, 1.8);
      fs.unlink(tmpRaw, () => {});
      if (mp3Ok) {
        return {
          url: `/media/media_cache/sfx/${key}.mp3`,
          query: cleanQ,
          sourceName: sfx.sourceName || `Open-Source SFX: ${sfx.title}`,
        };
      }
    }
  }

  return null;
}

/**
 * Searches & caches unique royalty-free BGM per video from Jamendo / Freesound / Open-Source Archive CC audio.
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
      sourceName: 'Cached Open-Source Music',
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
