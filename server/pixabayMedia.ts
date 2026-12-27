import crypto from 'node:crypto';
import { resolveOpenSourceVideoAsset } from './openSourceMedia.js';

export type PixabayImageType = 'all' | 'photo' | 'illustration' | 'vector';

export interface PixabayVisualResult {
  url: string;
  previewUrl?: string;
  query: string;
  imageType: PixabayImageType;
  tags: string;
  sourceName: string;
  license: string;
  mimeType: string;
}

export interface PixabayVideoResult {
  url: string;
  query: string;
  tags: string;
  sizeBytes?: number;
  sourceName: string;
  license: string;
}

const DEFAULT_PIXABAY_KEY = '59428850-502156a4d799d60e2402ebbb5';

export function getPixabayApiKey(): string {
  return (process.env.PIXABAY_API_KEY || '').trim() || DEFAULT_PIXABAY_KEY;
}

export function parseTypedMediaQuery(
  rawQuery: string,
  explicitType?: PixabayImageType
): { query: string; imageType: PixabayImageType } {
  const trimmed = rawQuery.trim();
  const match = /^(photo|illustration|vector|all):\s*(.+)$/i.exec(trimmed);
  if (match) {
    return {
      imageType: explicitType && explicitType !== 'all'
        ? explicitType
        : (match[1].toLowerCase() as PixabayImageType),
      query: match[2].trim(),
    };
  }
  return {
    query: trimmed,
    imageType: explicitType || 'all',
  };
}

export function formatTypedMediaQuery(query: string, imageType: PixabayImageType): string {
  const clean = query.replace(/^(photo|illustration|vector|all):\s*/i, '').trim();
  if (!clean) return '';
  return imageType === 'all' ? clean : `${imageType}:${clean}`;
}

function tokenizeQuery(q: string): string[] {
  const stop = new Set([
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
    'to',
    'hd',
    '4k',
    'background',
    'effect',
  ]);
  return q
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !stop.has(w));
}

function scoreTags(tags: string, tokens: string[], likes = 0, downloads = 0): number {
  const hay = (tags || '').toLowerCase();
  let score = Math.min(20, Math.log10(Math.max(10, likes + downloads / 10)) * 4);
  for (const tok of tokens) {
    if (hay.includes(tok)) score += 30;
  }
  return score;
}

function seededOffset(seed: string, len: number): number {
  if (len <= 1 || !seed) return 0;
  return crypto.createHash('sha1').update(seed).digest().readUInt32BE(0) % len;
}

function buildPixabayImageUrlCandidates(hit: any): string[] {
  const preview = typeof hit?.previewURL === 'string' ? hit.previewURL : '';
  const cdn640 = preview ? preview.replace(/_150(\.[a-z0-9]+)$/i, '_640$1') : '';
  const cdn960 = preview ? preview.replace(/_150(\.[a-z0-9]+)$/i, '_960_720$1') : '';
  const web = typeof hit?.webformatURL === 'string' ? hit.webformatURL : '';
  const large = typeof hit?.largeImageURL === 'string' ? hit.largeImageURL : '';
  return [cdn640, web, cdn960, large, preview].filter(
    (u, idx, arr): u is string => Boolean(u) && arr.indexOf(u) === idx
  );
}

/**
 * Searches Pixabay across photo / illustration / vector / all with automatic query relaxation.
 * Note: Pixabay API enforces per_page >= 3 (passing < 3 causes HTTP 400).
 */
export async function resolvePixabayVisualAsset(
  rawQuery: string,
  preferredType: PixabayImageType = 'all',
  seed = ''
): Promise<PixabayVisualResult | null> {
  const key = getPixabayApiKey();
  const parsed = parseTypedMediaQuery(rawQuery, preferredType);
  const tokens = tokenizeQuery(parsed.query);
  if (!parsed.query) return null;

  const queriesToTry = [
    parsed.query,
    tokens.slice(0, 2).join(' '),
    tokens[0] || '',
  ].filter((q, idx, arr) => Boolean(q) && arr.indexOf(q) === idx);

  const typesToTry: PixabayImageType[] =
    parsed.imageType === 'vector'
      ? ['vector', 'illustration', 'all']
      : parsed.imageType === 'illustration'
        ? ['illustration', 'vector', 'all']
        : parsed.imageType === 'photo'
          ? ['photo', 'all']
          : ['all'];

  for (const imgType of typesToTry) {
    for (const q of queriesToTry) {
      try {
        const apiUrl = `https://pixabay.com/api/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(q)}&image_type=${imgType}&per_page=8&safesearch=true`;
        const res = await fetch(apiUrl, { signal: AbortSignal.timeout(7000) });
        if (!res.ok) continue;
        const json = (await res.json()) as any;
        const hits: any[] = Array.isArray(json?.hits) ? json.hits : [];
        if (hits.length === 0) continue;

        const ranked = hits
          .map((h) => ({
            hit: h,
            score: scoreTags(h.tags || '', tokens, Number(h.likes || 0), Number(h.downloads || 0)),
          }))
          .sort((a, b) => b.score - a.score);

        const topPool = ranked.slice(0, Math.min(3, ranked.length));
        const pick = topPool[seededOffset(seed || q, topPool.length)]?.hit || ranked[0].hit;
        const urlCandidates = buildPixabayImageUrlCandidates(pick);
        const bestUrl = urlCandidates[0];
        if (!bestUrl) continue;

        const isPng = /\.png(\?|$)/i.test(bestUrl);
        return {
          url: bestUrl,
          previewUrl: pick.previewURL,
          query: q,
          imageType: imgType,
          tags: String(pick.tags || q),
          sourceName:
            imgType === 'vector'
              ? 'Pixabay Vector'
              : imgType === 'illustration'
                ? 'Pixabay Illustration'
                : 'Pixabay Photo',
          license: 'Pixabay Content License',
          mimeType: isPng ? 'image/png' : 'image/jpeg',
        };
      } catch {
        // try next query / type
      }
    }
  }

  return null;
}

/**
 * Resolves a Pixabay visual and inlines small assets (< 550 KB) into data URLs so Serverless browser
 * playback and Canvas MP4 export never hit 429 or CORS/expiry issues.
 */
export async function fetchPixabayInlineDataUrl(
  rawQuery: string,
  preferredType: PixabayImageType = 'all',
  seed = ''
): Promise<{ dataUrl: string; query: string; sourceName: string; imageType: PixabayImageType } | null> {
  const key = getPixabayApiKey();
  const parsed = parseTypedMediaQuery(rawQuery, preferredType);
  const resolved = await resolvePixabayVisualAsset(parsed.query, parsed.imageType, seed);
  if (!resolved) return null;

  // Try resolved CDN URL and fallback webformat if needed
  const retryUrls = [resolved.url];
  try {
    const apiUrl = `https://pixabay.com/api/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(resolved.query)}&image_type=${resolved.imageType}&per_page=8&safesearch=true`;
    const r = await fetch(apiUrl, { signal: AbortSignal.timeout(5500) });
    if (r.ok) {
      const j = (await r.json()) as any;
      const first = j?.hits?.[0];
      if (first) {
        for (const u of buildPixabayImageUrlCandidates(first)) {
          if (!retryUrls.includes(u)) retryUrls.push(u);
        }
      }
    }
  } catch {
    // ignore metadata refresh failure
  }

  for (const url of retryUrls.slice(0, 3)) {
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(7000),
        headers: { 'User-Agent': 'ZingAIStudio/1.0 (+https://zingaiedit.vercel.app)' },
      });
      if (!res.ok) continue;
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (!ct.startsWith('image/')) continue;
      const buf = await res.arrayBuffer();
      if (buf.byteLength < 1500 || buf.byteLength > 600_000) continue;
      const mime = ct.includes('png') ? 'image/png' : ct.includes('webp') ? 'image/webp' : 'image/jpeg';
      return {
        dataUrl: `data:${mime};base64,${Buffer.from(buf).toString('base64')}`,
        query: resolved.query,
        sourceName: resolved.sourceName,
        imageType: resolved.imageType,
      };
    } catch {
      // try next CDN URL
    }
  }

  // Fallback to CORS proxy path if asset > 600 KB or transient fetch failed
  return {
    dataUrl: `/api/media-proxy?url=${encodeURIComponent(resolved.url)}`,
    query: resolved.query,
    sourceName: resolved.sourceName,
    imageType: resolved.imageType,
  };
}

/**
 * Searches Pixabay Video API (per_page >= 3), picking clips <= maxBytes (default 3.9 MB for Vercel proxy)
 * and falling back gracefully to Wikimedia/Internet Archive open-source video if zero Pixabay hits exist.
 */
export async function resolvePixabayVideoAsset(
  query: string,
  seed = '',
  maxBytes = 3_900_000
): Promise<PixabayVideoResult | null> {
  const key = getPixabayApiKey();
  const cleanQ = query.trim().replace(/\s+/g, ' ');
  const tokens = tokenizeQuery(cleanQ);

  if (cleanQ) {
    const queriesToTry = [cleanQ, tokens.slice(0, 2).join(' '), tokens[0] || ''].filter(
      (q, idx, arr) => Boolean(q) && arr.indexOf(q) === idx
    );

    for (const q of queriesToTry) {
      try {
        const apiUrl = `https://pixabay.com/api/videos/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(q)}&per_page=8&safesearch=true`;
        const res = await fetch(apiUrl, { signal: AbortSignal.timeout(7000) });
        if (!res.ok) continue;
        const json = (await res.json()) as any;
        const hits: any[] = Array.isArray(json?.hits) ? json.hits : [];
        if (hits.length === 0) continue;

        const candidates: Array<{ url: string; tags: string; size: number; score: number }> = [];
        for (const hit of hits) {
          const baseScore = scoreTags(
            hit.tags || '',
            tokens,
            Number(hit.likes || 0),
            Number(hit.downloads || 0)
          );
          const variants = [hit.videos?.small, hit.videos?.tiny, hit.videos?.medium];
          for (const v of variants) {
            if (!v?.url) continue;
            const sz = Number(v.size || 0);
            if (sz > 0 && sz <= maxBytes) {
              candidates.push({
                url: v.url,
                tags: String(hit.tags || q),
                size: sz,
                score: baseScore + (v === hit.videos?.small ? 6 : 2),
              });
              break;
            }
          }
        }

        if (candidates.length > 0) {
          candidates.sort((a, b) => b.score - a.score);
          const topPool = candidates.slice(0, Math.min(3, candidates.length));
          const chosen = topPool[seededOffset(seed || q, topPool.length)] || candidates[0];
          return {
            url: chosen.url,
            query: q,
            tags: chosen.tags,
            sizeBytes: chosen.size,
            sourceName: 'Pixabay Video',
            license: 'Pixabay Content License',
          };
        }
      } catch {
        // try simpler query or fallback
      }
    }
  }

  // Fallback to Internet Archive / Wikimedia CC video if Pixabay found no match
  const osVid = await resolveOpenSourceVideoAsset(cleanQ || 'motion background', seed, maxBytes);
  if (!osVid) return null;
  return {
    url: osVid.url,
    query: cleanQ || 'motion background',
    tags: osVid.title,
    sourceName: osVid.sourceName,
    license: osVid.license,
  };
}
