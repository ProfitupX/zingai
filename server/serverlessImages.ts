export interface InlinePhotoAsset {
  dataUrl: string;
  query: string;
  mimeType: string;
}

interface ImageCandidate {
  url: string;
  title: string;
  sourceRank: number;
  score: number;
}

const HTTP_HEADERS = {
  'User-Agent': 'ZingAIStudio/1.0 (+https://zingai.app; hello@zingai.app)',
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

async function fetchJsonSafe(
  url: string,
  headers: Record<string, string> = {},
  timeoutMs = 8000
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
  maxBytes = 420 * 1024
): Promise<{ base64: string; mimeType: string } | null> {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(10000),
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

function extractEntityTokens(query: string): string[] {
  return query
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !ENTITY_STOP_WORDS.has(w));
}

function scoreImageCandidate(query: string, title: string, url: string, sourceRank: number): number {
  let decoded = url;
  try {
    decoded = decodeURIComponent(url);
  } catch {
    // keep raw
  }
  const hay = `${title} ${decoded}`.toLowerCase();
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
  if (entityTokens.length > 0 && entityHits === 0) {
    score -= 45;
  }
  return score;
}

async function selectBestImageWithGeminiVision(
  query: string,
  candidates: Array<{ base64: string; title: string; mimeType: string }>
): Promise<number> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || candidates.length === 0) return candidates.length > 0 ? 0 : -1;

  const parts: any[] = [];
  candidates.forEach((c, idx) => {
    parts.push({ text: `Candidate ${idx} (title: "${c.title}"):` });
    parts.push({
      inlineData: {
        mimeType: c.mimeType,
        data: c.base64,
      },
    });
  });

  parts.push({
    text: `Strict visual relevance judge:
Requested target subject: "${query}".
Inspect Candidates 0..${candidates.length - 1} above.
RULES:
1. Pick the single index (0..${candidates.length - 1}) of the sharpest, cleanest image that UNAMBIGUOUSLY and ACCURATELY depicts "${query}".
2. CRITICAL BRAND / PRODUCT CHECK: If "${query}" mentions a specific brand, model, or person, REJECT generic lookalikes that do not belong to that exact entity.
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
          signal: AbortSignal.timeout(10000),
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
        return idx;
      }
    } catch {
      // try fallback
    }
  }

  return 0;
}

/**
 * Pure in-memory exact entity photo fetcher + Gemini Vision validator.
 * Returns an inline base64 data URL so browser canvas MP4 exports stay 100% CORS-clean.
 */
export async function fetchMotionGraphicPhotoInline(
  query: string,
  options: { useVisionJudge?: boolean } = {}
): Promise<InlinePhotoAsset | null> {
  const cleanQ = query.trim().replace(/\s+/g, ' ');
  if (!cleanQ) return null;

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

  const gKey = process.env.GOOGLE_SEARCH_API_KEY;
  const gCx = process.env.GOOGLE_SEARCH_CX;
  if (gKey && gCx) {
    const gUrl = `https://www.googleapis.com/customsearch/v1?key=${encodeURIComponent(gKey)}&cx=${encodeURIComponent(gCx)}&q=${encodeURIComponent(cleanQ)}&searchType=image&num=5&imgSize=medium&safe=active`;
    const gData = await fetchJsonSafe(gUrl, {}, 5000);
    if (Array.isArray(gData?.items)) {
      for (const item of gData.items) {
        pushCand(item?.link, `${item?.title || ''} ${item?.snippet || ''}`, 5);
      }
    }
  }

  const [wpData, wcData] = await Promise.all([
    fetchJsonSafe(
      `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(cleanQ)}&gsrlimit=4&prop=pageimages&piprop=thumbnail&pithumbsize=540&format=json`,
      {},
      5000
    ),
    fetchJsonSafe(
      `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(`${cleanQ} filetype:bitmap`)}&gsrlimit=4&prop=imageinfo&iiprop=url|mime|size&iiurlwidth=540&format=json`,
      {},
      5000
    ),
  ]);

  if (wpData?.query?.pages) {
    for (const page of Object.values(wpData.query.pages) as any[]) {
      const w = Number(page?.thumbnail?.width || 0);
      if (w === 0 || w >= 300) {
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

  const entityTokens = extractEntityTokens(cleanQ);
  // Skip slow/ambiguous stock APIs when querying named entities unless no high-score Wiki/Google match appeared
  const bestSoFar = rawCandidates.reduce((m, c) => Math.max(m, c.score), -999);
  if (bestSoFar < 44) {
    const [ovData, pData, pxData] = await Promise.all([
      fetchJsonSafe(
        `https://api.openverse.org/v1/images/?q=${encodeURIComponent(cleanQ)}&page_size=5&mature=false`,
        {},
        5000
      ),
      process.env.PEXELS_API_KEY
        ? fetchJsonSafe(
            `https://api.pexels.com/v1/search?query=${encodeURIComponent(cleanQ)}&per_page=3&orientation=portrait`,
            { Authorization: process.env.PEXELS_API_KEY },
            5000
          )
        : Promise.resolve(null),
      process.env.PIXABAY_API_KEY
        ? fetchJsonSafe(
            `https://pixabay.com/api/?key=${encodeURIComponent(process.env.PIXABAY_API_KEY)}&q=${encodeURIComponent(cleanQ)}&image_type=photo&per_page=3&safesearch=true`,
            {},
            5000
          )
        : Promise.resolve(null),
    ]);

    if (Array.isArray(ovData?.results)) {
      for (const item of ovData.results) {
        const w = Number(item?.width || 0);
        const tags = Array.isArray(item?.tags) ? item.tags.map((t: any) => t?.name || '').join(' ') : '';
        if (w === 0 || w >= 400) {
          pushCand(item?.thumbnail || item?.url, `${item?.title || ''} ${tags}`, 2.5);
        }
      }
    }
    if (Array.isArray(pData?.photos)) {
      for (const ph of pData.photos) {
        pushCand(ph?.src?.large || ph?.src?.medium, ph?.alt || '', entityTokens.length > 0 ? 1.5 : 3.2);
      }
    }
    if (Array.isArray(pxData?.hits)) {
      for (const hit of pxData.hits) {
        pushCand(hit?.webformatURL || hit?.largeImageURL, hit?.tags || '', entityTokens.length > 0 ? 1.5 : 3.0);
      }
    }
  }

  const seenUrls = new Set<string>();
  const ranked = rawCandidates
    .filter((c) => {
      if (seenUrls.has(c.url)) return false;
      seenUrls.add(c.url);
      // Require strong deterministic score during zero-extra-quota auto runs so off-topic photos are skipped cleanly
      if (!options.useVisionJudge && c.score < 42) return false;
      return true;
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, options.useVisionJudge ? 4 : 2);

  const downloaded: Array<{ base64: string; title: string; mimeType: string }> = [];
  for (let i = 0; i < ranked.length && downloaded.length < (options.useVisionJudge ? 3 : 1); i++) {
    const img = await downloadImageBuffer(ranked[i].url);
    if (img) {
      downloaded.push({ base64: img.base64, title: ranked[i].title, mimeType: img.mimeType });
    }
  }

  if (downloaded.length === 0) return null;

  const pickedIdx = options.useVisionJudge
    ? await selectBestImageWithGeminiVision(cleanQ, downloaded)
    : 0;
  if (pickedIdx < 0 || !downloaded[pickedIdx]) return null;

  const chosen = downloaded[pickedIdx];
  return {
    dataUrl: `data:${chosen.mimeType};base64,${chosen.base64}`,
    query: cleanQ,
    mimeType: chosen.mimeType,
  };
}

/**
 * Searches real open/stock HD B-Roll MP4 clips (Pexels Videos, Pixabay Videos, Wikimedia Commons)
 * and wraps external URLs with CORS-safe /api/media-proxy so mobile & desktop canvas export never taints.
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
          files.find((f) => f.file_type === 'video/mp4' && (f.width || 9999) <= 1080 && (f.width || 0) >= 480) ||
          files.find((f) => f.file_type === 'video/mp4');
        if (picked?.link && typeof picked.link === 'string') {
          return `/api/media-proxy?url=${encodeURIComponent(picked.link)}`;
        }
      }
    }
  }

  const pixabayKey = process.env.PIXABAY_API_KEY;
  if (pixabayKey) {
    const pxData = await fetchJsonSafe(
      `https://pixabay.com/api/videos/?key=${encodeURIComponent(pixabayKey)}&q=${encodeURIComponent(cleanQ)}&per_page=4&safesearch=true`,
      {},
      5500
    );
    if (Array.isArray(pxData?.hits) && pxData.hits.length > 0) {
      for (const hit of pxData.hits) {
        const vidUrl = hit?.videos?.small?.url || hit?.videos?.medium?.url || hit?.videos?.tiny?.url;
        if (typeof vidUrl === 'string' && vidUrl.startsWith('http')) {
          return `/api/media-proxy?url=${encodeURIComponent(vidUrl)}`;
        }
      }
    }
  }

  return null;
}
