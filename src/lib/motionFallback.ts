import {
  AiMotionScene,
  AiMotionVectorLayer,
  RuntimeMotionCode,
  StyleDNA,
} from '../types/timeline.js';

/**
 * Extracts a genuine numeric stat ONLY if actually spoken in the words (never invents fake 10X/100%).
 */
export function extractSpokenMetricToken(text: string): string | undefined {
  if (!text) return undefined;
  const match = /\b(?:[$₹€]\s*)?\d+(?:[.,]\d+)?\s*(?:%|k|m|b|x|°|hrs?|mins?|days?|yrs?)?\b/i.exec(
    text
  );
  if (!match) return undefined;
  const token = match[0].replace(/\s+/g, '').trim();
  return token.length <= 12 ? token : undefined;
}

/**
 * Builds clean cross-device AiMotionScene data strictly honoring the active Reference DNA
 * (only used as an emergency render guard if Stage 2 AI motion has not finished yet).
 */
export function buildStyledVectorFallback(params: {
  label: string;
  spokenText?: string;
  mode?: 'fullscreen' | 'split_pip' | 'overlay';
  style: StyleDNA;
  variantSeed?: number;
  photoDataUrl?: string | null;
  videoBrollUrl?: string | null;
  metricValue?: string;
  badgeText?: string;
}): RuntimeMotionCode {
  const {
    label,
    spokenText,
    mode = 'split_pip',
    style,
    variantSeed = 0,
    photoDataUrl,
    videoBrollUrl,
    metricValue,
    badgeText,
  } = params;

  const cleanTitle = (label || 'Key Insight').trim().slice(0, 42);
  const cleanSub = (spokenText || '').trim().replace(/\s+/g, ' ').slice(0, 52);
  const spokenMetric =
    (metricValue && metricValue.trim()) ||
    extractSpokenMetricToken(`${cleanTitle} ${cleanSub}`);

  const cardBg = style.cardBgColor || '#17143A';
  const accent = style.primaryAccent || '#5546FF';
  const neon = style.secondaryAccent || '#BFFF0A';
  const isRedMarker = accent.toUpperCase() === '#D90429';
  const variant = Math.abs(variantSeed) % 3;

  let vectors: AiMotionVectorLayer[];
  if (photoDataUrl || videoBrollUrl) {
    vectors = [
      {
        kind: 'orbit_ring',
        slot: 'top_right_accent',
        fillColor: accent,
        strokeColor: neon,
        anim: 'spin_slow',
        delayMs: 120,
      },
      {
        kind: 'arrow_pointer',
        slot: 'top_left_accent',
        pathD: 'M14 78 Q42 22 86 24 M68 12 L88 24 L72 40',
        strokeColor: accent,
        strokeWidth: 5,
        anim: 'draw_stroke',
        delayMs: 160,
      },
    ];
  } else if (spokenMetric) {
    vectors = [
      {
        kind: 'orbit_ring',
        slot: 'center_hero',
        fillColor: accent,
        strokeColor: neon,
        anim: 'spin_slow',
        delayMs: 60,
      },
      {
        kind: 'progress_ring',
        slot: 'center_hero',
        ringPct: 84,
        centerLabel: spokenMetric,
        fillColor: accent,
        strokeColor: neon,
        anim: 'pop_in',
        delayMs: 100,
      },
    ];
  } else if (variant === 1) {
    vectors = [
      {
        kind: 'svg_path',
        slot: 'center_hero',
        pathD: 'M52 8 L22 54 L48 54 L42 92 L78 44 L52 44 Z',
        fillColor: accent,
        strokeColor: neon,
        strokeWidth: 4,
        anim: 'draw_stroke',
        delayMs: 60,
      },
      {
        kind: 'orbit_ring',
        slot: 'top_right_accent',
        fillColor: accent,
        strokeColor: neon,
        anim: 'spin_slow',
        delayMs: 110,
      },
    ];
  } else {
    vectors = [
      {
        kind: 'trend_line',
        slot: 'center_hero',
        fillColor: accent,
        strokeColor: neon,
        anim: 'draw_stroke',
        delayMs: 80,
      },
      {
        kind: 'arrow_pointer',
        slot: 'top_right_accent',
        pathD: 'M18 74 L48 44 L64 56 L86 22 M70 22 L86 22 L86 38',
        strokeColor: neon,
        anim: 'draw_stroke',
        delayMs: 180,
      },
    ];
  }

  const aiScene: AiMotionScene = {
    bgStyle: isRedMarker ? 'editorial_grid' : variant === 2 ? 'gradient_mesh' : 'radial_glow',
    bgColor: cardBg,
    accentColor: accent,
    secondaryAccent: neon,
    entrance: 'pop_spring',
    headline: cleanTitle,
    headlineStyle: isRedMarker
      ? 'red_marker'
      : style.captionFontPair === 'luxury_serif'
        ? 'serif_italic'
        : 'sans_bold',
    subline: cleanSub || undefined,
    kickerBadge: spokenMetric || badgeText || undefined,
    photoLayout: photoDataUrl ? 'floating_card' : 'none',
    vectors,
  };

  return {
    mode,
    label: cleanTitle,
    bgColor: cardBg,
    headline: cleanTitle,
    subline: cleanSub || undefined,
    metricValue: spokenMetric,
    badgeText: badgeText || undefined,
    imageUrl: photoDataUrl || undefined,
    videoBrollUrl: videoBrollUrl || undefined,
    aiScene,
  };
}
