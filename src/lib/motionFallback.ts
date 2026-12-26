import {
  AiMotionScene,
  AiMotionVectorLayer,
  RuntimeMotionCode,
  StyleDNA,
  VisualTemplateId,
} from '../types/timeline.js';
import { WORLDWIDE_EDITING_PRESETS } from '../types/editingStyles.js';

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

export function pickDefaultTemplateForStyle(
  style: StyleDNA,
  seed = 0,
  hasPhoto = false,
  hasVideo = false,
  _hasDualPhoto = false,
  hasSpokenMetric = false
): VisualTemplateId {
  if (hasVideo) return 'broll_footage';
  if (hasPhoto) return 'photo_spotlight';
  if (hasSpokenMetric) return 'grid_stat_card';

  const preset = WORLDWIDE_EDITING_PRESETS.find((p) => p.id === style.id);
  const pool: VisualTemplateId[] =
    preset?.preferredTemplates?.filter(
      (t) =>
        t !== 'broll_footage' &&
        t !== 'photo_spotlight' &&
        t !== 'grid_stat_card' &&
        t !== 'split_comparison_vs'
    ) || ['progress_checklist', 'minimal_typographic_cut'];

  if (pool.length === 0) return 'minimal_typographic_cut';
  return pool[Math.abs(seed) % pool.length];
}

/**
 * Generates cross-device animated AiMotionScene data (renderable pixel-identically
 * in Remotion AND mobile/desktop WebCodecs Canvas 2D with optional matched single photo).
 */
export function buildStyledVectorFallback(params: {
  label: string;
  spokenText?: string;
  mode?: 'fullscreen' | 'split_pip' | 'overlay';
  style: StyleDNA;
  variantSeed?: number;
  photoDataUrl?: string | null;
  secondaryPhotoDataUrl?: string | null;
  videoBrollUrl?: string | null;
  templateId?: VisualTemplateId;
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
  const isRedMarker = style.id === 'sample_3_grid_redbox' || accent.toUpperCase() === '#D90429';
  const variant = Math.abs(variantSeed) % 3;

  let vectors: AiMotionVectorLayer[];
  if (photoDataUrl) {
    vectors = [
      {
        kind: 'spark_star',
        xPct: 0.85,
        yPct: 0.16,
        wPct: 0.1,
        hPct: 0.1,
        fillColor: neon,
        strokeColor: neon,
        anim: 'spin_slow',
        delayMs: 120,
      },
      {
        kind: 'arrow_pointer',
        xPct: 0.16,
        yPct: 0.2,
        wPct: 0.14,
        hPct: 0.14,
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
        xPct: 0.5,
        yPct: 0.36,
        wPct: 0.44,
        hPct: 0.44,
        fillColor: accent,
        strokeColor: neon,
        anim: 'spin_slow',
        delayMs: 60,
      },
      {
        kind: 'progress_ring',
        xPct: 0.5,
        yPct: 0.36,
        wPct: 0.34,
        hPct: 0.34,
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
        xPct: 0.5,
        yPct: 0.33,
        wPct: 0.32,
        hPct: 0.32,
        pathD: 'M52 8 L22 54 L48 54 L42 92 L78 44 L52 44 Z',
        fillColor: accent,
        strokeColor: neon,
        strokeWidth: 4,
        anim: 'draw_stroke',
        delayMs: 60,
      },
      {
        kind: 'orbit_ring',
        xPct: 0.5,
        yPct: 0.33,
        wPct: 0.48,
        hPct: 0.48,
        fillColor: accent,
        strokeColor: neon,
        anim: 'spin_slow',
        delayMs: 110,
      },
    ];
  } else if (variant === 2) {
    vectors = [
      {
        kind: 'trend_line',
        xPct: 0.5,
        yPct: 0.35,
        wPct: 0.62,
        hPct: 0.28,
        fillColor: accent,
        strokeColor: neon,
        anim: 'draw_stroke',
        delayMs: 80,
      },
      {
        kind: 'spark_star',
        xPct: 0.82,
        yPct: 0.22,
        wPct: 0.09,
        hPct: 0.09,
        strokeColor: neon,
        anim: 'pulse_scale',
        delayMs: 220,
      },
    ];
  } else {
    vectors = [
      {
        kind: 'chart_bars',
        xPct: 0.5,
        yPct: 0.36,
        wPct: 0.58,
        hPct: 0.32,
        fillColor: accent,
        strokeColor: neon,
        anim: 'grow_up',
        delayMs: 70,
        bars: [
          { label: 'Focus', pct: 46 },
          { label: 'Build', pct: 72 },
          { label: 'Impact', pct: 96 },
        ],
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
    aiScene,
  };
}
