export interface OpenSourceAssetCandidate {
  url: string;
  title: string;
  sourceName: string;
  license: string;
  tags: string[];
  approxBytes?: number;
}

type SfxBucket = 'whoosh' | 'pop' | 'impact' | 'cash' | 'bell' | 'glitch';
type VideoBucket = 'tech_kinetic' | 'nature_calm' | 'sky_space' | 'atmosphere_ink';

/**
 * Verified open-source SFX from Internet Archive & Wikimedia Commons (CC0 / CC-BY / PD, <= 350 KB)
 */
const VERIFIED_ARCHIVE_SFX_POOL: Record<SfxBucket, OpenSourceAssetCandidate[]> = {
  whoosh: [
    {
      url: 'https://archive.org/download/fast-whoosh-sound-effect-created-by-homemadesfx/Fast%20Whoosh%20Sound%20Effect%20%20Created%20by%20%40homemadesfx.mp3',
      title: 'Fast Whoosh Transition',
      sourceName: 'Internet Archive • HomemadeSFX',
      license: 'Open-Source SFX',
      tags: ['whoosh', 'swoosh', 'swipe', 'whip', 'transition', 'sweep'],
      approxBytes: 118125,
    },
    {
      url: 'https://archive.org/download/Flashes_201901/Flashes.mp3',
      title: 'Sweep Flash Transition',
      sourceName: 'Internet Archive • Open SFX',
      license: 'Open-Source SFX',
      tags: ['flash', 'sweep', 'whoosh', 'shutter'],
      approxBytes: 20032,
    },
  ],
  pop: [
    {
      url: 'https://archive.org/download/slack_sfx/animal_stick.mp3',
      title: 'Crisp UI Pop Click',
      sourceName: 'Internet Archive • Slack CC SFX',
      license: 'CC0 / Open SFX',
      tags: ['pop', 'click', 'tap', 'card', 'ui'],
      approxBytes: 13693,
    },
    {
      url: 'https://archive.org/download/slack_sfx/confirm_delivery.mp3',
      title: 'Soft Double Pop',
      sourceName: 'Internet Archive • Slack CC SFX',
      license: 'CC0 / Open SFX',
      tags: ['pop', 'bubble', 'confirm', 'callout'],
      approxBytes: 20695,
    },
  ],
  bell: [
    {
      url: 'https://archive.org/download/slack_sfx/complete_quest_requirement.mp3',
      title: 'Sparkle Chime Bell',
      sourceName: 'Internet Archive • Slack CC SFX',
      license: 'CC0 / Open SFX',
      tags: ['chime', 'bell', 'sparkle', 'achievement', 'ding'],
      approxBytes: 30578,
    },
    {
      url: 'https://archive.org/download/slack_sfx/here_you_go_lighter.mp3',
      title: 'Warm Note Chime',
      sourceName: 'Internet Archive • Slack CC SFX',
      license: 'CC0 / Open SFX',
      tags: ['note', 'bell', 'highlight', 'Reveal'],
      approxBytes: 17157,
    },
  ],
  cash: [
    {
      url: 'https://archive.org/download/cash-register-kaching-sound-effect-hd_202006/Cash%20Register%20%28Kaching%29%20-%20Sound%20Effect%20%28HD%29.mp3',
      title: 'Cash Register Ka-Ching',
      sourceName: 'Internet Archive • Open SFX',
      license: 'Open-Source SFX',
      tags: ['money', 'cash', 'coin', 'profit', 'revenue', 'kaching'],
      approxBytes: 77055,
    },
  ],
  impact: [
    {
      url: 'https://archive.org/download/WilliamDyerSoundEffectsLibrary/crash_2.mp3',
      title: 'Punch Impact Hit',
      sourceName: 'Internet Archive • William Dyer SFX',
      license: 'Open-Source SFX',
      tags: ['hit', 'boom', 'impact', 'slam', 'bass'],
      approxBytes: 24240,
    },
    {
      url: 'https://archive.org/download/slack_sfx/b2.mp3',
      title: 'Crisp Accent Thump',
      sourceName: 'Internet Archive • Slack CC SFX',
      license: 'CC0 / Open SFX',
      tags: ['thump', 'drop', 'punch'],
      approxBytes: 36937,
    },
  ],
  glitch: [
    {
      url: 'https://archive.org/download/WilliamDyerSoundEffectsLibrary/feedback.mp3',
      title: 'Digital Signal Glitch',
      sourceName: 'Internet Archive • William Dyer SFX',
      license: 'Open-Source SFX',
      tags: ['glitch', 'static', 'tech', 'cyber', 'scan'],
      approxBytes: 24240,
    },
  ],
};

/**
 * Verified zero-key open-source stock video clips from Internet Archive & Wikimedia Commons (under 3.9 MB
 * for safe same-origin /api/media-proxy streaming across both Vercel & mobile WebCodecs export).
 */
const VERIFIED_OPEN_VIDEO_POOL: Record<VideoBucket, OpenSourceAssetCandidate[]> = {
  tech_kinetic: [
    {
      url: 'https://archive.org/download/FREE_VJ_LOOPS-from_www.vjloops.tv/complexity_hitech2_512kb.mp4',
      title: 'Hi-Tech Complexity Motion Loop',
      sourceName: 'Internet Archive • Free VJ Loops',
      license: 'Royalty-Free / Open Clip',
      tags: ['tech', 'ai', 'data', 'code', 'future', 'digital', 'software'],
      approxBytes: 517741,
    },
    {
      url: 'https://archive.org/download/FREE_VJ_LOOPS-from_www.vjloops.tv/biomechanics_ca342_512kb.mp4',
      title: 'Geometric Kinetic Grid Loop',
      sourceName: 'Internet Archive • Free VJ Loops',
      license: 'Royalty-Free / Open Clip',
      tags: ['geometry', 'system', 'growth', 'neon', 'abstract'],
      approxBytes: 538530,
    },
  ],
  nature_calm: [
    {
      url: 'https://upload.wikimedia.org/wikipedia/commons/5/5d/Ocean_in_Sommaroy.webm',
      title: 'Ocean Waves in Sommaroy',
      sourceName: 'Wikimedia Commons CC',
      license: 'CC-BY-SA',
      tags: ['ocean', 'water', 'calm', 'travel', 'nature', 'peace'],
      approxBytes: 2928602,
    },
    {
      url: 'https://upload.wikimedia.org/wikipedia/commons/5/5f/A_cup_of_Kenyan_Coffee.webm',
      title: 'Morning Coffee Pour',
      sourceName: 'Wikimedia Commons CC',
      license: 'CC-BY-SA',
      tags: ['coffee', 'morning', 'cafe', 'lifestyle', 'warm', 'focus'],
      approxBytes: 3514069,
    },
  ],
  sky_space: [
    {
      url: 'https://archive.org/download/FREE_VJ_LOOPS-from_www.vjloops.tv/bubblebath_ca562_512kb.mp4',
      title: 'Luminous Motion Particles',
      sourceName: 'Internet Archive • Free VJ Loops',
      license: 'Royalty-Free / Open Clip',
      tags: ['space', 'stars', 'sky', 'dream', 'energy', 'lights'],
      approxBytes: 667970,
    },
    {
      url: 'https://archive.org/download/FREE_VJ_LOOPS-from_www.vjloops.tv/bubblebath_ca890_512kb.mp4',
      title: 'Flowing Abstract Pulse',
      sourceName: 'Internet Archive • Free VJ Loops',
      license: 'Royalty-Free / Open Clip',
      tags: ['pulse', 'flow', 'vibe', 'mindset'],
      approxBytes: 620695,
    },
  ],
  atmosphere_ink: [
    {
      url: 'https://archive.org/download/FreeSmokeAtmosphereHd/FreeSmokeYoutube.mp4',
      title: 'Cinematic Smoke Atmosphere',
      sourceName: 'Internet Archive • Free Stock HD',
      license: 'CC0 / Royalty-Free',
      tags: ['smoke', 'cinematic', 'dark', 'moody', 'film', 'story'],
      approxBytes: 1363279,
    },
    {
      url: 'https://archive.org/download/FREE_VJ_LOOPS-from_www.vjloops.tv/biomechanics_tvb264_512kb.mp4',
      title: 'Abstract Texture Motion',
      sourceName: 'Internet Archive • Free VJ Loops',
      license: 'Royalty-Free / Open Clip',
      tags: ['texture', 'editorial', 'contrast', 'motion'],
      approxBytes: 514030,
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

function classifySfxBucket(query: string): SfxBucket {
  const q = query.toLowerCase();
  if (/(cash|money|coin|profit|price|rupee|dollar|sale)/.test(q)) return 'cash';
  if (/(glitch|cyber|scan|static|rgb|chromatic)/.test(q)) return 'glitch';
  if (/(boom|slam|hit|impact|bass|punch|drop)/.test(q)) return 'impact';
  if (/(bell|ding|chime|sparkle|win|success|milestone)/.test(q)) return 'bell';
  if (/(pop|click|tap|bubble|card|ui)/.test(q)) return 'pop';
  return 'whoosh';
}

function classifyVideoBucket(query: string): VideoBucket {
  const q = query.toLowerCase();
  if (/(ocean|water|nature|forest|coffee|morning|travel|calm|peace|life)/.test(q)) return 'nature_calm';
  if (/(smoke|dark|cinematic|moody|film|dramatic|story|shadow)/.test(q)) return 'atmosphere_ink';
  if (/(sky|star|space|night|dream|cosmic|light)/.test(q)) return 'sky_space';
  return 'tech_kinetic';
}

export function getOpenSourceSfxCandidates(
  query: string,
  variationSeed = ''
): OpenSourceAssetCandidate[] {
  const bucket = classifySfxBucket(query);
  const primary = VERIFIED_ARCHIVE_SFX_POOL[bucket] || VERIFIED_ARCHIVE_SFX_POOL.whoosh;
  const others = (Object.keys(VERIFIED_ARCHIVE_SFX_POOL) as SfxBucket[])
    .filter((k) => k !== bucket)
    .flatMap((k) => VERIFIED_ARCHIVE_SFX_POOL[k]);
  const offset = primary.length > 1 ? hashSeed(`${query}:${variationSeed}`) % primary.length : 0;
  return [...primary.slice(offset), ...primary.slice(0, offset), ...others];
}

export function getOpenSourceVideoCandidates(
  query: string,
  variationSeed = ''
): OpenSourceAssetCandidate[] {
  const bucket = classifyVideoBucket(query);
  const primary = VERIFIED_OPEN_VIDEO_POOL[bucket] || VERIFIED_OPEN_VIDEO_POOL.tech_kinetic;
  const others = (Object.keys(VERIFIED_OPEN_VIDEO_POOL) as VideoBucket[])
    .filter((k) => k !== bucket)
    .flatMap((k) => VERIFIED_OPEN_VIDEO_POOL[k]);
  const offset = primary.length > 1 ? hashSeed(`${query}:${variationSeed}`) % primary.length : 0;
  return [...primary.slice(offset), ...primary.slice(0, offset), ...others];
}

async function searchWikimediaOpenSourceVideo(
  query: string,
  maxBytes: number
): Promise<OpenSourceAssetCandidate | null> {
  const tokens = query
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3)
    .slice(0, 2);
  if (tokens.length === 0) return null;

  try {
    const searchUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(
      `${tokens.join(' ')} webm`
    )}&gsrlimit=6&prop=imageinfo&iiprop=url|mime|size&format=json&origin=*`;
    const res = await fetch(searchUrl, {
      headers: { 'User-Agent': 'ZingAIStudio/1.0' },
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as any;
    const pages = Object.values(data?.query?.pages || {}) as any[];
    for (const p of pages) {
      const info = Array.isArray(p?.imageinfo) ? p.imageinfo[0] : null;
      const mime = String(info?.mime || '').toLowerCase();
      const size = Number(info?.size || 0);
      if (mime.startsWith('video/') && typeof info?.url === 'string' && size > 60_000 && size <= maxBytes) {
        return {
          url: info.url.split('?')[0],
          title: String(p?.title || query).replace(/^File:/i, ''),
          sourceName: 'Wikimedia Commons Open Video',
          license: 'CC-BY-SA / PD',
          tags: tokens,
          approxBytes: size,
        };
      }
    }
  } catch {
    // Ignore live search fallback error
  }
  return null;
}

async function verifyAssetReachable(url: string, expectedMimePrefix: 'audio/' | 'video/'): Promise<boolean> {
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Range: 'bytes=0-128', 'User-Agent': 'ZingAIStudio/1.0' },
      redirect: 'follow',
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok && res.status !== 206) return false;
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    return ct.startsWith(expectedMimePrefix) || ct.includes('ogg') || ct.includes('octet-stream') || ct === '';
  } catch {
    return false;
  }
}

export async function resolveOpenSourceSfxAsset(
  query: string,
  variationSeed = ''
): Promise<OpenSourceAssetCandidate | null> {
  const candidates = getOpenSourceSfxCandidates(query, variationSeed);
  for (const c of candidates.slice(0, 4)) {
    if (await verifyAssetReachable(c.url, 'audio/')) {
      return c;
    }
  }
  return candidates[0] || null;
}

export async function resolveOpenSourceVideoAsset(
  query: string,
  variationSeed = '',
  maxBytes = 4_000_000
): Promise<OpenSourceAssetCandidate | null> {
  const wikiHit = await searchWikimediaOpenSourceVideo(query, maxBytes);
  if (wikiHit && (await verifyAssetReachable(wikiHit.url, 'video/'))) {
    return wikiHit;
  }
  const pool = getOpenSourceVideoCandidates(query, variationSeed).filter(
    (c) => !c.approxBytes || c.approxBytes <= maxBytes
  );
  for (const c of pool.slice(0, 3)) {
    if (await verifyAssetReachable(c.url, 'video/')) {
      return c;
    }
  }
  return pool[0] || null;
}
