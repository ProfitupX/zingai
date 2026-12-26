export interface OpenSourceBgmCandidate {
  url: string;
  title: string;
  sourceName: string;
  license: string;
  moodTags: string[];
  approxBytes?: number;
}

type MoodBucket = 'chill_lofi' | 'upbeat_tech' | 'energetic_pulse' | 'cinematic_editorial';

/**
 * Curated Creative Commons / Royalty-Free MP3 tracks hosted on Internet Archive (cors=*, <= 3.9 MB
 * so both direct streaming and serverless /api/media-proxy work cleanly without payload limits).
 */
const VERIFIED_ARCHIVE_BGM_POOL: Record<MoodBucket, OpenSourceBgmCandidate[]> = {
  chill_lofi: [
    {
      url: 'https://archive.org/download/FREE_background_music_dhalius/Hangout.mp3',
      title: 'Hangout (Chill Beat)',
      sourceName: 'Internet Archive CC-BY-NC-SA • Dhalius',
      license: 'CC-BY-NC-SA 3.0',
      moodTags: ['chill', 'lofi', 'calm', 'story', 'aesthetic', 'casual'],
      approxBytes: 2184010,
    },
    {
      url: 'https://archive.org/download/FREE_background_music_dhalius/WaveBackTheEvening.mp3',
      title: 'Wave Back The Evening',
      sourceName: 'Internet Archive CC-BY-NC-SA • Dhalius',
      license: 'CC-BY-NC-SA 3.0',
      moodTags: ['chill', 'evening', 'reflective', 'spiritual', 'warm'],
      approxBytes: 3866595,
    },
    {
      url: 'https://archive.org/download/FREE_background_music_dhalius/Lotus.mp3',
      title: 'Lotus Ambient Beat',
      sourceName: 'Internet Archive CC-BY-NC-SA • Dhalius',
      license: 'CC-BY-NC-SA 3.0',
      moodTags: ['calm', 'spiritual', 'mindful', 'reflection', 'lofi'],
      approxBytes: 3299126,
    },
    {
      url: 'https://archive.org/download/FREE_background_music_dhalius/google%20maps.mp3',
      title: 'Minimal Cruise Groove',
      sourceName: 'Internet Archive CC-BY-NC-SA • Dhalius',
      license: 'CC-BY-NC-SA 3.0',
      moodTags: ['minimal', 'clean', 'travel', 'lifestyle', 'lofi'],
      approxBytes: 1922786,
    },
  ],
  upbeat_tech: [
    {
      url: 'https://archive.org/download/FREE_background_music_dhalius/WonderfulLights.mp3',
      title: 'Wonderful Lights',
      sourceName: 'Internet Archive CC-BY-NC-SA • Dhalius',
      license: 'CC-BY-NC-SA 3.0',
      moodTags: ['upbeat', 'modern', 'tech', 'creator', 'inspiring'],
      approxBytes: 2918776,
    },
    {
      url: 'https://archive.org/download/FREE_background_music_dhalius/BackgroundMusica2.mp3',
      title: 'Clean Studio Groove',
      sourceName: 'Internet Archive CC-BY-NC-SA • Dhalius',
      license: 'CC-BY-NC-SA 3.0',
      moodTags: ['corporate', 'tutorial', 'product', 'modern', 'upbeat'],
      approxBytes: 1388426,
    },
    {
      url: 'https://archive.org/download/FREE_background_music_dhalius/FormulaFantasy.mp3',
      title: 'Formula Fantasy',
      sourceName: 'Internet Archive CC-BY-NC-SA • Dhalius',
      license: 'CC-BY-NC-SA 3.0',
      moodTags: ['tech', 'electronic', 'future', 'business', 'growth'],
      approxBytes: 3899950,
    },
  ],
  energetic_pulse: [
    {
      url: 'https://archive.org/download/FREE_background_music_dhalius/FaceBangSonic.mp3',
      title: 'Face Bang Sonic',
      sourceName: 'Internet Archive CC-BY-NC-SA • Dhalius',
      license: 'CC-BY-NC-SA 3.0',
      moodTags: ['energetic', 'viral', 'hype', 'fitness', 'fast', 'trap'],
      approxBytes: 3160232,
    },
    {
      url: 'https://archive.org/download/Incompetech/mp3-royaltyfree/A%20Mission.mp3',
      title: 'A Mission (Kevin MacLeod)',
      sourceName: 'Internet Archive CC-BY • Incompetech',
      license: 'CC-BY 3.0',
      moodTags: ['action', 'fast', 'driving', 'tension', 'energetic'],
      approxBytes: 1624546,
    },
  ],
  cinematic_editorial: [
    {
      url: 'https://archive.org/download/Incompetech/mp3-royaltyfree/A%20Singular%20Perversion.mp3',
      title: 'A Singular Perversion (Kevin MacLeod)',
      sourceName: 'Internet Archive CC-BY • Incompetech',
      license: 'CC-BY 3.0',
      moodTags: ['cinematic', 'editorial', 'documentary', 'luxury', 'story'],
      approxBytes: 2253762,
    },
    {
      url: 'https://archive.org/download/FREE_background_music_dhalius/Lotus.mp3',
      title: 'Lotus Cinematic Pad',
      sourceName: 'Internet Archive CC-BY-NC-SA • Dhalius',
      license: 'CC-BY-NC-SA 3.0',
      moodTags: ['cinematic', 'reflective', 'deep', 'emotional'],
      approxBytes: 3299126,
    },
  ],
};

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function classifyBgmMood(moodQuery: string): MoodBucket {
  const q = moodQuery.toLowerCase();
  if (/(hype|trap|energetic|workout|fitness|intense|viral|pump|bass|fast)/.test(q)) {
    return 'energetic_pulse';
  }
  if (/(cinematic|dramatic|luxury|documentary|emotional|deep|story|dark|film)/.test(q)) {
    return 'cinematic_editorial';
  }
  if (/(tech|upbeat|modern|business|product|startup|growth|happy|electronic|pop)/.test(q)) {
    return 'upbeat_tech';
  }
  return 'chill_lofi';
}

export function getOpenSourceBgmCandidates(
  moodQuery: string,
  variationSeed = ''
): OpenSourceBgmCandidate[] {
  const bucket = classifyBgmMood(moodQuery);
  const primary = VERIFIED_ARCHIVE_BGM_POOL[bucket] || VERIFIED_ARCHIVE_BGM_POOL.chill_lofi;
  const allOthers = (Object.keys(VERIFIED_ARCHIVE_BGM_POOL) as MoodBucket[])
    .filter((k) => k !== bucket)
    .flatMap((k) => VERIFIED_ARCHIVE_BGM_POOL[k]);

  const combined = [...primary, ...allOthers];
  const primaryLen = primary.length;
  const seed = `${moodQuery}:${variationSeed || 'default'}`;
  const offset = primaryLen > 1 ? hashSeed(seed) % primaryLen : 0;

  return [
    ...primary.slice(offset),
    ...primary.slice(0, offset),
    ...combined.slice(primaryLen),
  ];
}

/**
 * Optionally discovers fresh royalty-free Incompetech tracks from Internet Archive metadata
 * under maxBytes so every project can stay under serverless proxy size limits.
 */
async function discoverIncompetechTrack(
  moodQuery: string,
  variationSeed: string,
  maxBytes: number
): Promise<OpenSourceBgmCandidate | null> {
  try {
    const res = await fetch('https://archive.org/metadata/Incompetech/files', {
      signal: AbortSignal.timeout(4500),
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      result?: Array<{ name?: string; size?: string; length?: string }>;
    };
    const eligible = (data.result || []).filter((f) => {
      if (!f.name || !/^mp3-royaltyfree\/.+\.mp3$/i.test(f.name)) return false;
      const bytes = Number(f.size || 0);
      const len = Number(f.length || 0);
      return bytes > 350_000 && bytes <= maxBytes && (len === 0 || (len >= 32 && len <= 220));
    });
    if (eligible.length === 0) return null;

    const bucket = classifyBgmMood(moodQuery);
    const chosen = eligible[hashSeed(`${bucket}:${variationSeed}`) % eligible.length];
    const encodedPath = chosen
      .name!.split('/')
      .map((seg) => encodeURIComponent(seg))
      .join('/');
    const baseTitle = chosen.name!.split('/').pop()?.replace(/\.mp3$/i, '') || 'Royalty-Free Track';

    return {
      url: `https://archive.org/download/Incompetech/${encodedPath}`,
      title: `${baseTitle} (Kevin MacLeod)`,
      sourceName: 'Internet Archive CC-BY • Incompetech',
      license: 'CC-BY 3.0',
      moodTags: [bucket],
      approxBytes: Number(chosen.size || 0) || undefined,
    };
  } catch {
    return null;
  }
}

async function verifyTrackReachable(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Range: 'bytes=0-128',
        'User-Agent': 'ZingAIStudio/1.0',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok && res.status !== 206) return false;
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    return ct.startsWith('audio/') || ct.includes('octet-stream') || ct === '';
  } catch {
    return false;
  }
}

/**
 * Resolves a verified, reachable open-source CC audio stream matching the requested mood.
 */
export async function resolveOpenSourceBgmTrack(
  moodQuery: string,
  variationSeed = '',
  maxBytes = 4_000_000
): Promise<OpenSourceBgmCandidate | null> {
  const candidates = getOpenSourceBgmCandidates(moodQuery, variationSeed).filter(
    (c) => !c.approxBytes || c.approxBytes <= maxBytes
  );

  // Occasionally rotate in live-discovered Incompetech CC-BY tracks when hash picks even variation
  if (variationSeed && hashSeed(variationSeed) % 3 === 0) {
    const dynamicTrack = await discoverIncompetechTrack(moodQuery, variationSeed, maxBytes);
    if (dynamicTrack && (await verifyTrackReachable(dynamicTrack.url))) {
      return dynamicTrack;
    }
  }

  for (const cand of candidates.slice(0, 4)) {
    if (await verifyTrackReachable(cand.url)) {
      return cand;
    }
  }

  return null;
}
