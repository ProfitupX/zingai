import { RuntimeMotionCode, StyleDNA, VisualTemplateId } from '../types/timeline.js';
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
  hasDualPhoto = false,
  hasSpokenMetric = false
): VisualTemplateId {
  if (hasVideo) return 'broll_footage';
  if (hasDualPhoto) return seed % 2 === 0 ? 'split_comparison_vs' : 'collage_triptych';
  if (hasPhoto) {
    if (style.id === 'sample_3_grid_redbox') return seed % 2 === 0 ? 'photo_spotlight' : 'red_marker_statement';
    if (style.id === 'sample_4_cinema_broll') return seed % 2 === 0 ? 'photo_spotlight' : 'collage_triptych';
    return seed % 3 === 2 ? 'collage_triptych' : 'photo_spotlight';
  }
  if (hasSpokenMetric) return 'grid_stat_card';

  const preset = WORLDWIDE_EDITING_PRESETS.find((p) => p.id === style.id);
  const pool: VisualTemplateId[] =
    preset?.preferredTemplates?.filter(
      (t) =>
        t !== 'broll_footage' &&
        t !== 'photo_spotlight' &&
        t !== 'grid_stat_card' &&
        t !== 'split_comparison_vs'
    ) || ['red_marker_statement', 'minimal_typographic_cut', 'progress_checklist'];

  if (pool.length === 0) return 'red_marker_statement';
  return pool[Math.abs(seed) % pool.length];
}

/**
 * Generates crisp structured visual template scenes usable identically on
 * Remotion preview AND native Canvas 2D MP4 export across all mobile & desktop devices.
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
    secondaryPhotoDataUrl,
    videoBrollUrl,
    templateId,
    metricValue,
    badgeText,
  } = params;

  const cleanTitle = (label || 'Key Highlight').trim().slice(0, 44);
  const cleanSub = (spokenText || '').trim().replace(/\s+/g, ' ').slice(0, 56);
  const spokenMetric =
    (metricValue && metricValue.trim()) ||
    extractSpokenMetricToken(`${cleanTitle} ${cleanSub}`);

  const resolvedTemplate =
    templateId ||
    pickDefaultTemplateForStyle(
      style,
      variantSeed,
      Boolean(photoDataUrl),
      Boolean(videoBrollUrl),
      Boolean(photoDataUrl && secondaryPhotoDataUrl),
      Boolean(spokenMetric)
    );

  const cardBg =
    resolvedTemplate === 'collage_triptych' || resolvedTemplate === 'broll_footage'
      ? '#0D0D10'
      : resolvedTemplate === 'red_marker_statement'
      ? '#F3F2EE'
      : style.cardBgColor || '#17143A';

  return {
    mode,
    label: cleanTitle,
    bgColor: cardBg,
    templateId: resolvedTemplate,
    headline: cleanTitle,
    subline: cleanSub || undefined,
    metricValue: spokenMetric,
    badgeText: badgeText || undefined,
    imageUrl: photoDataUrl || undefined,
    secondaryImageUrl: secondaryPhotoDataUrl || undefined,
    videoBrollUrl: videoBrollUrl || undefined,
  };
}
