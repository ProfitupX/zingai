export interface InlinePhotoAsset {
  dataUrl: string;
  query: string;
  mimeType: string;
}

export interface BatchPhotoQueryItem {
  key: string;
  query: string;
  spokenContext: string;
  wantDual?: boolean;
  secondaryQuery?: string;
}

export interface BatchPhotoResult {
  primary?: InlinePhotoAsset | null;
  secondary?: InlinePhotoAsset | null;
}

interface ImageCandidate {
  url: string;
  title: string;
  sourceRank: number;
  score: number;
}

const HTTP_HEADERS = {
  'User-Agent': 'ZingAIStudio/1.0 (+https://zingaiedit.vercel.app; hello@zingai.app)',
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
  minBytes = 3000,
  maxBytes = 320 * 1024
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
    score -= 14;
  }
  return score;
}

async function gatherImageCandidates(query: string, maxFetch = 4): Promise<ImageCandidate[]> {
  const cleanQ = query.trim().replace(/\s+/g, ' ');
  if (!cleanQ) return [];

  const badUrlRe = /(\.(svg|gif)(\?|$)|coat_of_arms|location_map|flag_of|_signature\.|sprite|favicon)/i;
  const raw: ImageCandidate[] = [];

  const pushCand = (url: unknown, title: unknown, sourceRank: number) => {
    if (typeof url !== 'string' || !url.startsWith('http') || badUrlRe.test(url)) return;
    const t = typeof title === 'string' ? title : '';
    raw.push({
      url,
      title: t,
      sourceRank,
      score: scoreImageCandidate(cleanQ, t, url, sourceRank),
    });
  };

  const gKey = process.env.GOOGLE_SEARCH_API_KEY;
  const gCx = process.env.GOOGLE_SEARCH_CX;
  const tokens = extractTokens(cleanQ).slice(0, 4);

  const [gData, wpData, wcData, ovData, flData, pData, pxData] = await Promise.all([
    gKey && gCx
      ? fetchJsonSafe(
          `https://www.googleapis.com/customsearch/v1?key=${encodeURIComponent(gKey)}&cx=${encodeURIComponent(gCx)}&q=${encodeURIComponent(cleanQ)}&searchType=image&num=6&imgSize=medium&safe=active`,
          {},
          5000
        )
      : Promise.resolve(null),
    fetchJsonSafe(
      `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(cleanQ)}&gsrlimit=4&prop=pageimages&piprop=thumbnail&pithumbsize=540&format=json`,
      {},
      4500
    ),
    fetchJsonSafe(
      `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(`${cleanQ} filetype:bitmap`)}&gsrlimit=4&prop=imageinfo&iiprop=url|mime|size&iiurlwidth=540&format=json`,
      {},
      4500
    ),
    fetchJsonSafe(
      `https://api.openverse.org/v1/images/?q=${encodeURIComponent(cleanQ)}&page_size=6&mature=false`,
      {},
      5000
    ),
    tokens.length > 0
      ? fetchJsonSafe(
          `https://www.flickr.com/services/feeds/photos_public.gne?format=json&nojsoncallback=1&tags=${encodeURIComponent(tokens.join(','))}`,
          {},
          4500
        )
      : Promise.resolve(null),
    process.env.PEXELS_API_KEY
      ? fetchJsonSafe(
          `https://api.pexels.com/v1/search?query=${encodeURIComponent(cleanQ)}&per_page=4&orientation=portrait`,
          { Authorization: process.env.PEXELS_API_KEY },
          4500
        )
      : Promise.resolve(null),
    process.env.PIXABAY_API_KEY
      ? fetchJsonSafe(
          `https://pixabay.com/api/?key=${encodeURIComponent(process.env.PIXABAY_API_KEY)}&q=${encodeURIComponent(cleanQ)}&image_type=photo&per_page=4&safesearch=true`,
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
  if (wpData?.query?.pages) {
    for (const page of Object.values(wpData.query.pages) as any[]) {
      const w = Number(page?.thumbnail?.width || 0);
      if (w === 0 || w >= 280) {
        pushCand(page?.thumbnail?.source, page?.title || '', 4.2);
      }
    }
  }
  if (wcData?.query?.pages) {
    for (const page of Object.values(wcData.query.pages) as any[]) {
      const info = Array.isArray(page?.imageinfo) ? page.imageinfo[0] : null;
      const mime = String(info?.mime || '').toLowerCase();
      if (mime.includes('jpeg') || mime.includes('png') || mime.includes('webp')) {
        pushCand(info?.thumburl || info?.url, page?.title || '', 4.0);
      }
    }
  }
  if (Array.isArray(pData?.photos)) {
    for (const ph of pData.photos) {
      pushCand(ph?.src?.large || ph?.src?.medium, ph?.alt || cleanQ, 3.8);
    }
  }
  if (Array.isArray(pxData?.hits)) {
    for (const hit of pxData.hits) {
      pushCand(hit?.webformatURL || hit?.largeImageURL, hit?.tags || cleanQ, 3.6);
    }
  }
  if (Array.isArray(ovData?.results)) {
    for (const item of ovData.results) {
      const w = Number(item?.width || 0);
      const tags = Array.isArray(item?.tags) ? item.tags.map((t: any) => t?.name || '').join(' ') : '';
      if (w === 0 || w >= 350) {
        pushCand(item?.thumbnail || item?.url, `${item?.title || ''} ${tags}`, 3.2);
      }
    }
  }
  if (Array.isArray(flData?.items)) {
    for (const item of flData.items.slice(0, 6)) {
      pushCand(item?.media?.m, `${item?.title || ''} ${item?.tags || ''}`, 2.6);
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
 * Single batched Gemini Vision relevance filter across all visual beats at once (only 1 API call total!).
 * Rejects irrelevant stock junk (wrong products, graves, blurry logos) and picks crisp content-matched photos.
 */
async function judgeBatchPhotosWithGeminiVision(
  slots: Array<{
    key: string;
    query: string;
    spokenContext: string;
    wantDual: boolean;
    candidates: Array<{ base64: string; title: string; mimeType: string }>;
  }>
): Promise<Map<string, { primaryIdx: number; secondaryIdx: number }>> {
  const result = new Map<string, { primaryIdx: number; secondaryIdx: number }>();
  for (const s of slots) {
    result.set(s.key, {
      primaryIdx: s.candidates.length > 0 ? 0 : -1,
      secondaryIdx: s.wantDual && s.candidates.length > 1 ? 1 : -1,
    });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || slots.length === 0) return result;

  const parts: any[] = [];
  for (const s of slots) {
    parts.push({
      text: `=== SLOT "${s.key}" | Topic: "${s.query}" | Spoken context: "${s.spokenContext}" | Need dual image: ${s.wantDual} ===`,
    });
    s.candidates.forEach((c, idx) => {
      parts.push({ text: `[${s.key} #${idx}] title="${c.title.slice(0, 60)}"` });
      parts.push({ inlineData: { mimeType: c.mimeType, data: c.base64 } });
    });
  }

  parts.push({
    text: `Strict Content-Matched Visual Judge:
For EACH slot above, inspect its candidate thumbnails [0..N-1] and match them against WHAT the speaker actually means in "Spoken context":
1. Pick "primaryIdx" (0..N-1): the sharpest, cleanest, non-watermarked photo that genuinely fits that exact spoken topic (e.g. if growing a business/money -> upward chart/office growth; if plant -> green sprout; if OnePlus -> actual OnePlus phone).
2. If NONE of a slot's candidates fit the spoken context well, return primaryIdx: -1 (do NOT allow awkward unrelated images!).
3. If "Need dual image" is true and >=2 candidates fit cleanly, also pick a DIFFERENT "secondaryIdx" (else -1).`,
  });

  const schema = {
    type: 'OBJECT',
    required: ['decisions'],
    properties: {
      decisions: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          required: ['key', 'primaryIdx', 'secondaryIdx'],
          properties: {
            key: { type: 'STRING' },
            primaryIdx: { type: 'INTEGER' },
            secondaryIdx: { type: 'INTEGER' },
          },
        },
      },
    },
  };

  for (const model of ['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite']) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          signal: AbortSignal.timeout(14000),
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
          const sIdx = Number(d.secondaryIdx);
          result.set(slot.key, {
            primaryIdx:
              Number.isInteger(pIdx) && pIdx >= -1 && pIdx < slot.candidates.length ? pIdx : -1,
            secondaryIdx:
              Number.isInteger(sIdx) && sIdx >= -1 && sIdx < slot.candidates.length ? sIdx : -1,
          });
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
 * Fetches rich, content-accurate Google/Wiki/Openverse/Flickr photos across ALL visual beats at once
 * using just 1 batched Gemini Vision verification call. Supports both primary & secondary dual images!
 */
export async function fetchBatchPhotosWithVision(
  items: BatchPhotoQueryItem[]
): Promise<Map<string, BatchPhotoResult>> {
  const out = new Map<string, BatchPhotoResult>();
  if (items.length === 0) return out;

  const gathered = await Promise.all(
    items.map(async (item) => {
      const [cands1, cands2] = await Promise.all([
        gatherImageCandidates(item.query, item.wantDual ? 4 : 3),
        item.wantDual && item.secondaryQuery
          ? gatherImageCandidates(item.secondaryQuery, 3)
          : Promise.resolve([]),
      ]);

      const combinedRaw = [...cands1];
      for (const c2 of cands2) {
        if (!combinedRaw.some((x) => x.url === c2.url)) combinedRaw.push(c2);
      }

      const downloaded: Array<{ base64: string; title: string; mimeType: string; url: string }> =
        [];
      const dlTarget = item.wantDual ? 4 : 3;
      const dlResults = await Promise.all(
        combinedRaw.slice(0, dlTarget + 1).map(async (cand) => {
          const buf = await downloadImageBuffer(cand.url);
          return buf ? { ...buf, title: cand.title, url: cand.url } : null;
        })
      );
      for (const r of dlResults) {
        if (r && downloaded.length < dlTarget) downloaded.push(r);
      }

      return { item, downloaded };
    })
  );

  const nonEmptySlots = gathered
    .filter((g) => g.downloaded.length > 0)
    .map((g) => ({
      key: g.item.key,
      query: g.item.secondaryQuery ? `${g.item.query} vs ${g.item.secondaryQuery}` : g.item.query,
      spokenContext: g.item.spokenContext,
      wantDual: Boolean(g.item.wantDual),
      candidates: g.downloaded.map((d) => ({
        base64: d.base64,
        title: d.title,
        mimeType: d.mimeType,
      })),
      downloaded: g.downloaded,
    }));

  const decisions = await judgeBatchPhotosWithGeminiVision(
    nonEmptySlots.map(({ downloaded: _dl, ...rest }) => rest)
  );

  for (const slot of nonEmptySlots) {
    const dec = decisions.get(slot.key);
    const pIdx = dec ? dec.primaryIdx : 0;
    const sIdx = dec ? dec.secondaryIdx : -1;

    const pCand = pIdx >= 0 ? slot.downloaded[pIdx] : null;
    const sCand =
      sIdx >= 0 && sIdx !== pIdx
        ? slot.downloaded[sIdx]
        : slot.wantDual && slot.downloaded.length > 1 && pIdx >= 0
          ? slot.downloaded.find((_x, idx) => idx !== pIdx) || null
          : null;

    out.set(slot.key, {
      primary: pCand
        ? {
            dataUrl: `data:${pCand.mimeType};base64,${pCand.base64}`,
            query: slot.query,
            mimeType: pCand.mimeType,
          }
        : null,
      secondary: sCand
        ? {
            dataUrl: `data:${sCand.mimeType};base64,${sCand.base64}`,
            query: slot.query,
            mimeType: sCand.mimeType,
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
      wantDual: false,
    },
  ]);
  return map.get('single')?.primary || null;
}

/**
 * Searches real open/stock HD B-Roll MP4 clips (Pexels Videos, Pixabay Videos)
 * wrapped with CORS-safe /api/media-proxy so mobile & desktop canvas export never taints.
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

  const pixabayKey = process.env.PIXABAY_API_KEY;
  if (pixabayKey) {
    const pxData = await fetchJsonSafe(
      `https://pixabay.com/api/videos/?key=${encodeURIComponent(pixabayKey)}&q=${encodeURIComponent(cleanQ)}&per_page=4&safesearch=true`,
      {},
      5500
    );
    if (Array.isArray(pxData?.hits) && pxData.hits.length > 0) {
      for (const hit of pxData.hits) {
        const vidUrl =
          hit?.videos?.small?.url || hit?.videos?.medium?.url || hit?.videos?.tiny?.url;
        if (typeof vidUrl === 'string' && vidUrl.startsWith('http')) {
          return `/api/media-proxy?url=${encodeURIComponent(vidUrl)}`;
        }
      }
    }
  }

  return null;
}
