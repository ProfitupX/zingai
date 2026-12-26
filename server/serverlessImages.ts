export interface InlinePhotoAsset {
  dataUrl: string;
  query: string;
  mimeType: string;
}

export interface BatchPhotoQueryItem {
  key: string;
  query: string;
  spokenContext: string;
}

export interface BatchPhotoResult {
  primary?: InlinePhotoAsset | null;
}

interface ImageCandidate {
  url: string;
  title: string;
  sourceRank: number;
  score: number;
}

const HTTP_HEADERS = {
  'User-Agent': 'ZingAIStudio/1.0 (+https://zingaiedit.vercel.app; contact@zingai.app)',
  Accept: 'application/json, */*',
};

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
  'to',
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
]);

async function fetchJsonSafe(
  url: string,
  headers: Record<string, string> = {},
  timeoutMs = 5500
): Promise<any | null> {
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

async function downloadImageBuffer(
  url: string,
  minBytes = 3500,
  maxBytes = 350 * 1024
): Promise<{ base64: string; mimeType: string } | null> {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(6500),
      headers: {
        'User-Agent': HTTP_HEADERS['User-Agent'],
        Accept: 'image/jpeg,image/png,image/webp,image/*,*/*;q=0.8',
      },
      redirect: 'follow',
    });
    if (!res.ok) return null;

    const ct = (res.headers.get('content-type') || '').toLowerCase();
    const mimeType = ct.includes('png')
      ? 'image/png'
      : ct.includes('webp')
        ? 'image/webp'
        : ct.includes('jpeg') || ct.includes('jpg')
          ? 'image/jpeg'
          : '';
    if (!mimeType) return null;

    const lenHeader = Number(res.headers.get('content-length') || 0);
    if (lenHeader > maxBytes) return null;

    const arrBuf = await res.arrayBuffer();
    if (arrBuf.byteLength < minBytes || arrBuf.byteLength > maxBytes) return null;

    return {
      base64: Buffer.from(arrBuf).toString('base64'),
      mimeType,
    };
  } catch {
    return null;
  }
}

function extractTokens(query: string): string[] {
  return query
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !ENTITY_STOP_WORDS.has(w));
}

function scoreImageCandidate(
  query: string,
  title: string,
  url: string,
  sourceRank: number
): number {
  let decoded = url;
  try {
    decoded = decodeURIComponent(url);
  } catch {
    // keep raw
  }
  const hay = `${title} ${decoded}`.toLowerCase();
  const tokens = extractTokens(query);

  let score = sourceRank * 10;
  let hits = 0;
  for (const tok of tokens) {
    if (hay.includes(tok)) {
      score += 24;
      hits++;
    }
  }
  if (tokens.length > 0 && hits === 0) {
    score -= 18;
  }
  return score;
}

async function gatherImageCandidates(query: string, maxFetch = 4): Promise<ImageCandidate[]> {
  const cleanQ = query.trim().replace(/\s+/g, ' ');
  if (!cleanQ) return [];

  const badUrlRe =
    /(\.(svg|gif|tif|tiff|pdf)(\?|$)|coat_of_arms|location_map|flag_of|_signature\.|sprite|favicon|map_of|chart_diagram|mapillary)/i;
  const raw: ImageCandidate[] = [];

  const pushCand = (url: unknown, title: unknown, sourceRank: number) => {
    if (typeof url !== 'string' || !url.startsWith('http') || badUrlRe.test(url)) return;
    const t = typeof title === 'string' ? title : '';
    const isCameraJunkName = /^(img|dsc|pxl|vid)[_-]?\d+/i.test(t.trim());
    raw.push({
      url,
      title: t,
      sourceRank,
      score: scoreImageCandidate(cleanQ, t, url, sourceRank) - (isCameraJunkName ? 35 : 0),
    });
  };

  const gKey = process.env.GOOGLE_SEARCH_API_KEY;
  const gCx = process.env.GOOGLE_SEARCH_CX;
  const tokens = extractTokens(cleanQ).slice(0, 3);
  const shortWikimediaQ = tokens.slice(0, 2).join(' ');
  const looksLikeSpecificEntity =
    tokens.length <= 3 && (/\d/.test(cleanQ) || /^[A-Z]/.test(cleanQ));

  const [gData, wcData, wcShortData, flData, pData, pxData, wpData] = await Promise.all([
    gKey && gCx
      ? fetchJsonSafe(
          `https://www.googleapis.com/customsearch/v1?key=${encodeURIComponent(gKey)}&cx=${encodeURIComponent(gCx)}&q=${encodeURIComponent(cleanQ)}&searchType=image&num=6&imgSize=medium&safe=active`,
          {},
          5000
        )
      : Promise.resolve(null),
    // Wikimedia Commons clean photo search (NO broken filetype:bitmap operator!)
    fetchJsonSafe(
      `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(cleanQ)}&gsrlimit=6&prop=imageinfo&iiprop=url|mime|size&iiurlwidth=640&format=json`,
      {},
      5000
    ),
    shortWikimediaQ && shortWikimediaQ !== cleanQ.toLowerCase()
      ? fetchJsonSafe(
          `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(shortWikimediaQ)}&gsrlimit=5&prop=imageinfo&iiprop=url|mime|size&iiurlwidth=640&format=json`,
          {},
          5000
        )
      : Promise.resolve(null),
    // Flickr strict ALL-tag match avoids unrelated random lifestyle/landscape noise
    tokens.length > 0
      ? fetchJsonSafe(
          `https://www.flickr.com/services/feeds/photos_public.gne?format=json&nojsoncallback=1&tagmode=all&tags=${encodeURIComponent(tokens.join(','))}`,
          {},
          5000
        )
      : Promise.resolve(null),
    process.env.PEXELS_API_KEY
      ? fetchJsonSafe(
          `https://api.pexels.com/v1/search?query=${encodeURIComponent(cleanQ)}&per_page=5&orientation=portrait`,
          { Authorization: process.env.PEXELS_API_KEY },
          4500
        )
      : Promise.resolve(null),
    process.env.PIXABAY_API_KEY
      ? fetchJsonSafe(
          `https://pixabay.com/api/?key=${encodeURIComponent(process.env.PIXABAY_API_KEY)}&q=${encodeURIComponent(cleanQ)}&image_type=photo&per_page=5&safesearch=true`,
          {},
          4500
        )
      : Promise.resolve(null),
    // Use Wikipedia ONLY for concise named entities/brands/devices (avoids weird lifestyle matches)
    looksLikeSpecificEntity
      ? fetchJsonSafe(
          `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(cleanQ)}&gsrlimit=3&prop=pageimages&piprop=thumbnail&pithumbsize=540&format=json`,
          {},
          4500
        )
      : Promise.resolve(null),
  ]);

  if (Array.isArray(gData?.items)) {
    for (const item of gData.items) {
      pushCand(item?.link, `${item?.title || ''} ${item?.snippet || ''}`, 5.5);
    }
  }
  if (Array.isArray(pData?.photos)) {
    for (const ph of pData.photos) {
      pushCand(ph?.src?.large || ph?.src?.medium, ph?.alt || cleanQ, 4.8);
    }
  }
  if (Array.isArray(pxData?.hits)) {
    for (const hit of pxData.hits) {
      pushCand(hit?.webformatURL || hit?.largeImageURL, hit?.tags || cleanQ, 4.6);
    }
  }
  for (const wcRes of [wcData, wcShortData]) {
    if (wcRes?.query?.pages) {
      for (const page of Object.values(wcRes.query.pages) as any[]) {
        const info = Array.isArray(page?.imageinfo) ? page.imageinfo[0] : null;
        const mime = String(info?.mime || '').toLowerCase();
        if (mime.includes('jpeg') || mime.includes('png') || mime.includes('webp')) {
          pushCand(info?.thumburl || info?.url, page?.title || '', 4.1);
        }
      }
    }
  }
  if (Array.isArray(flData?.items)) {
    for (const item of flData.items.slice(0, 6)) {
      const mUrl = typeof item?.media?.m === 'string' ? item.media.m.replace('_m.', '_z.') : item?.media?.m;
      pushCand(mUrl, `${item?.title || ''} ${item?.tags || ''}`, 2.4);
    }
  }
  if (wpData?.query?.pages) {
    for (const page of Object.values(wpData.query.pages) as any[]) {
      const w = Number(page?.thumbnail?.width || 0);
      if (w === 0 || w >= 280) {
        pushCand(page?.thumbnail?.source, page?.title || '', 3.2);
      }
    }
  }

  const seen = new Set<string>();
  return raw
    .filter((c) => {
      if (seen.has(c.url)) return false;
      seen.add(c.url);
      return true;
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, maxFetch);
}

/**
 * Single batched Gemini Vision relevance gate across visual beats.
 * STRICT POLICY: If no candidate thumbnail genuinely depicts the exact spoken subject, returns -1
 * so pure animated AI vector motion graphics shine instead of off-topic photos.
 */
async function judgeBatchPhotosWithGeminiVision(
  slots: Array<{
    key: string;
    query: string;
    spokenContext: string;
    candidates: Array<{ base64: string; title: string; mimeType: string }>;
  }>
): Promise<Map<string, number>> {
  const result = new Map<string, number>();
  for (const s of slots) {
    result.set(s.key, -1);
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || slots.length === 0) return result;

  const parts: any[] = [];
  for (const s of slots) {
    parts.push({
      text: `=== SLOT "${s.key}" | Subject Wanted: "${s.query}" | Spoken context: "${s.spokenContext}" ===`,
    });
    s.candidates.forEach((c, idx) => {
      parts.push({ text: `[${s.key} #${idx}] title="${c.title.slice(0, 64)}"` });
      parts.push({ inlineData: { mimeType: c.mimeType, data: c.base64 } });
    });
  }

  parts.push({
    text: `Editorial Visual Relevance Judge:
For EACH slot above, inspect candidate photos [0..N-1] and pick "primaryIdx" (0..N-1):
1. Return the index (0..N-1) of the cleanest photo that clearly represents the requested subject or spoken context (e.g., actual product/phone hardware, workspace/laptop for coding, real sprout for growth, coffee cup for morning routine).
2. Return -1 ONLY if every candidate is clearly off-topic, broken, or unusable random junk.`,
  });

  const schema = {
    type: 'OBJECT',
    required: ['decisions'],
    properties: {
      decisions: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          required: ['key', 'primaryIdx'],
          properties: {
            key: { type: 'STRING' },
            primaryIdx: { type: 'INTEGER' },
          },
        },
      },
    },
  };

  for (const model of ['gemini-3.5-flash-lite', 'gemini-3-flash-preview', 'gemini-3.1-flash-lite']) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          signal: AbortSignal.timeout(9000),
          headers: { 'Content-Type': 'application/json', 'X-goog-api-key': apiKey },
          body: JSON.stringify({
            contents: [{ parts }],
            generationConfig: {
              temperature: 0.1,
              responseMimeType: 'application/json',
              responseSchema: schema,
            },
          }),
        }
      );
      if (!res.ok) continue;
      const json = await res.json();
      const raw = json?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.decisions)) {
        for (const d of parsed.decisions) {
          const slot = slots.find((s) => s.key === d.key);
          if (!slot) continue;
          const pIdx = Number(d.primaryIdx);
          result.set(
            slot.key,
            Number.isInteger(pIdx) && pIdx >= 0 && pIdx < slot.candidates.length ? pIdx : -1
          );
        }
        return result;
      }
    } catch {
      // Try next fallback model
    }
  }

  return result;
}

/**
 * Fetches & Gemini-Vision-verifies ONE exact high-relevance subject photo per beat (single batched call).
 * Strictly returns null when no candidate cleanly depicts the subject so AI draws pure animated vector motion instead.
 */
export async function fetchBatchPhotosWithVision(
  items: BatchPhotoQueryItem[]
): Promise<Map<string, BatchPhotoResult>> {
  const out = new Map<string, BatchPhotoResult>();
  if (items.length === 0) return out;

  const gathered = await Promise.all(
    items.map(async (item) => {
      const cands = await gatherImageCandidates(item.query, 4);
      const downloaded: Array<{ base64: string; title: string; mimeType: string }> = [];
      const dlResults = await Promise.all(
        cands.slice(0, 4).map(async (cand) => {
          const buf = await downloadImageBuffer(cand.url);
          return buf ? { ...buf, title: cand.title } : null;
        })
      );
      for (const r of dlResults) {
        if (r && downloaded.length < 3) downloaded.push(r);
      }
      return { item, downloaded };
    })
  );

  const nonEmptySlots = gathered
    .filter((g) => g.downloaded.length > 0)
    .map((g) => ({
      key: g.item.key,
      query: g.item.query,
      spokenContext: g.item.spokenContext,
      candidates: g.downloaded,
    }));

  const decisions = await judgeBatchPhotosWithGeminiVision(nonEmptySlots);

  for (const slot of nonEmptySlots) {
    const pIdx = decisions.get(slot.key) ?? -1;
    const picked = pIdx >= 0 ? slot.candidates[pIdx] : null;
    out.set(slot.key, {
      primary: picked
        ? {
            dataUrl: `data:${picked.mimeType};base64,${picked.base64}`,
            query: slot.query,
            mimeType: picked.mimeType,
          }
        : null,
    });
  }

  return out;
}

export async function fetchMotionGraphicPhotoInline(
  query: string,
  options: { useVisionJudge?: boolean; spokenContext?: string } = {}
): Promise<InlinePhotoAsset | null> {
  const map = await fetchBatchPhotosWithVision([
    {
      key: 'single',
      query,
      spokenContext: options.spokenContext || query,
    },
  ]);
  return map.get('single')?.primary || null;
}

/**
 * Optional HD Stock B-Roll helper kept for legacy backwards compatibility.
 */
export async function fetchBrollVideoUrl(query: string): Promise<string | null> {
  const cleanQ = query.trim().replace(/\s+/g, ' ');
  if (!cleanQ) return null;

  const pexelsKey = process.env.PEXELS_API_KEY;
  if (pexelsKey) {
    const pData = await fetchJsonSafe(
      `https://api.pexels.com/videos/search?query=${encodeURIComponent(cleanQ)}&per_page=4&orientation=portrait&size=small`,
      { Authorization: pexelsKey },
      5500
    );
    if (Array.isArray(pData?.videos) && pData.videos.length > 0) {
      for (const v of pData.videos) {
        const files: any[] = Array.isArray(v?.video_files) ? v.video_files : [];
        const picked =
          files.find(
            (f) => f.file_type === 'video/mp4' && (f.width || 9999) <= 1080 && (f.width || 0) >= 480
          ) || files.find((f) => f.file_type === 'video/mp4');
        if (picked?.link && typeof picked.link === 'string') {
          return `/api/media-proxy?url=${encodeURIComponent(picked.link)}`;
        }
      }
    }
  }

  return null;
}
