import crypto from 'node:crypto';
import { resolveOpenSourceVideoAsset } from './openSourceMedia.js';

export type PixabayImageType = 'all' | 'photo' | 'illustration' | 'vector';

export interface PixabayVisualResult {
  url: string;
  previewUrl?: string;
  pageUrl?: string;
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
      imageType:
        explicitType && explicitType !== 'all'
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
    '3d',
    'render',
    'icon',
    'vector',
    'illustration',
    'background',
    'effect',
  ]);
  return q
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !stop.has(w));
}

function scoreTags(
  tags: string,
  tokens: string[],
  likes = 0,
  downloads = 0
): { score: number; tokenMatches: number } {
  const hay = (tags || '').toLowerCase();
  let tokenMatches = 0;
  for (const tok of tokens) {
    if (hay.includes(tok)) tokenMatches++;
  }
  const pop = Math.min(18, Math.log10(Math.max(10, likes + downloads / 12)) * 3.5);
  return {
    score: tokenMatches * 35 + (hay.includes('3d') ? 8 : 0) + pop,
    tokenMatches,
  };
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
 * Searches Pixabay across photo / illustration / vector / all (including 3D illustrations),
 * requiring tag relevance and excluding already-used URLs so different scenes or videos get unique visuals.
 * Note: Pixabay API enforces per_page >= 3 (passing < 3 causes HTTP 400).
 */
export async function resolvePixabayVisualAsset(
  rawQuery: string,
  preferredType: PixabayImageType = 'all',
  seed = '',
  excludeUrls?: Set<string>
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
        const apiUrl = `https://pixabay.com/api/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(q)}&image_type=${imgType}&per_page=12&safesearch=true`;
        const res = await fetch(apiUrl, { signal: AbortSignal.timeout(7000) });
        if (!res.ok) continue;
        const json = (await res.json()) as any;
        const hits: any[] = Array.isArray(json?.hits) ? json.hits : [];
        if (hits.length === 0) continue;

        const ranked = hits
          .map((h) => {
            const scored = scoreTags(
              h.tags || '',
              tokens,
              Number(h.likes || 0),
              Number(h.downloads || 0)
            );
            const candidates = buildPixabayImageUrlCandidates(h);
            const unused = candidates.filter((u) => !excludeUrls?.has(u));
            return {
              hit: h,
              bestUrl: unused[0] || candidates[0] || '',
              allCandidates: candidates,
              score: scored.score,
              tokenMatches: scored.tokenMatches,
              isDuplicate: Boolean(excludeUrls && candidates.some((u) => excludeUrls.has(u))),
            };
          })
          .filter((r) => Boolean(r.bestUrl) && (tokens.length === 0 || r.tokenMatches >= 1))
          .sort((a, b) => {
            if (a.isDuplicate !== b.isDuplicate) return a.isDuplicate ? 1 : -1;
            return b.score - a.score;
          });

        if (ranked.length === 0) continue;

        const freshPool = ranked.filter((r) => !r.isDuplicate);
        const pool = (freshPool.length > 0 ? freshPool : ranked).slice(
          0,
          Math.min(6, ranked.length)
        );
        const chosen = pool[seededOffset(seed || `${q}_${Date.now()}`, pool.length)] || ranked[0];
        if (!chosen?.bestUrl) continue;

        if (excludeUrls) {
          for (const c of chosen.allCandidates) excludeUrls.add(c);
          if (chosen.hit?.id) excludeUrls.add(`pxid:${chosen.hit.id}`);
        }

        const isPng = /\.png(\?|$)/i.test(chosen.bestUrl);
        return {
          url: chosen.bestUrl,
          previewUrl: chosen.hit.previewURL,
          pageUrl: chosen.hit.pageURL,
          query: q,
          imageType: imgType,
          tags: String(chosen.hit.tags || q),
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
 * Resolves a Pixabay visual and inlines assets (< 550 KB) into data URLs so Serverless browser
 * playback and Canvas MP4 export never hit 429 or CORS/expiry issues.
 */
export async function fetchPixabayInlineDataUrl(
  rawQuery: string,
  preferredType: PixabayImageType = 'all',
  seed = '',
  excludeUrls?: Set<string>
): Promise<{
  dataUrl: string;
  query: string;
  sourceName: string;
  imageType: PixabayImageType;
  resolvedUrl: string;
} | null> {
  const parsed = parseTypedMediaQuery(rawQuery, preferredType);
  const resolved = await resolvePixabayVisualAsset(parsed.query, parsed.imageType, seed, excludeUrls);
  if (!resolved) return null;

  const urls = [resolved.url];
  for (const url of urls) {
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
        resolvedUrl: resolved.url,
      };
    } catch {
      // ignore transient inline failure
    }
  }

  return {
    dataUrl: `/api/media-proxy?url=${encodeURIComponent(resolved.url)}`,
    query: resolved.query,
    sourceName: resolved.sourceName,
    imageType: resolved.imageType,
    resolvedUrl: resolved.url,
  };
}

/**
 * Searches Pixabay Video API (per_page >= 3), enforcing tag relevance and avoiding duplicate picks.
 */
export async function resolvePixabayVideoAsset(
  query: string,
  seed = '',
  maxBytes = 3_900_000,
  excludeUrls?: Set<string>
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
        const apiUrl = `https://pixabay.com/api/videos/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(q)}&per_page=10&safesearch=true`;
        const res = await fetch(apiUrl, { signal: AbortSignal.timeout(7000) });
        if (!res.ok) continue;
        const json = (await res.json()) as any;
        const hits: any[] = Array.isArray(json?.hits) ? json.hits : [];
        if (hits.length === 0) continue;

        const candidates: Array<{
          url: string;
          tags: string;
          size: number;
          score: number;
          tokenMatches: number;
          isDuplicate: boolean;
        }> = [];
        for (const hit of hits) {
          const scored = scoreTags(
            hit.tags || '',
            tokens,
            Number(hit.likes || 0),
            Number(hit.downloads || 0)
          );
          if (tokens.length > 0 && scored.tokenMatches === 0) continue;
          const variants = [hit.videos?.small, hit.videos?.tiny, hit.videos?.medium];
          for (const v of variants) {
            if (!v?.url) continue;
            const sz = Number(v.size || 0);
            if (sz > 0 && sz <= maxBytes) {
              candidates.push({
                url: v.url,
                tags: String(hit.tags || q),
                size: sz,
                score: scored.score + (v === hit.videos?.small ? 6 : 2),
                tokenMatches: scored.tokenMatches,
                isDuplicate: Boolean(excludeUrls?.has(v.url)),
              });
              break;
            }
          }
        }

        if (candidates.length > 0) {
          candidates.sort((a, b) => {
            if (a.isDuplicate !== b.isDuplicate) return a.isDuplicate ? 1 : -1;
            return b.score - a.score;
          });
          const fresh = candidates.filter((c) => !c.isDuplicate);
          const pool = (fresh.length > 0 ? fresh : candidates).slice(
            0,
            Math.min(5, candidates.length)
          );
          const chosen = pool[seededOffset(seed || `${q}_${Date.now()}`, pool.length)] || candidates[0];
          if (excludeUrls) excludeUrls.add(chosen.url);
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

  const osVid = await resolveOpenSourceVideoAsset(cleanQ || 'motion background', seed, maxBytes);
  if (!osVid) return null;
  if (excludeUrls) excludeUrls.add(osVid.url);
  return {
    url: osVid.url,
    query: cleanQ || 'motion background',
    tags: osVid.title,
    sourceName: osVid.sourceName,
    license: osVid.license,
  };
}
