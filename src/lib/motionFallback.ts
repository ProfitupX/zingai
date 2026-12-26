import { RuntimeMotionCode, StyleDNA, VisualTemplateId } from '../types/timeline.js';
import { WORLDWIDE_EDITING_PRESETS } from '../types/editingStyles.js';

export function pickDefaultTemplateForStyle(
  style: StyleDNA,
  seed = 0,
  hasPhoto = false,
  hasVideo = false
): VisualTemplateId {
  if (hasVideo) return 'broll_footage';
  if (hasPhoto) return seed % 3 === 2 ? 'collage_triptych' : 'photo_spotlight';

  const preset = WORLDWIDE_EDITING_PRESETS.find((p) => p.id === style.id);
  const pool: VisualTemplateId[] =
    preset?.preferredTemplates?.filter((t) => t !== 'broll_footage' && t !== 'photo_spotlight') || [
      'grid_stat_card',
      'red_marker_statement',
      'progress_checklist',
      'minimal_typographic_cut',
    ];
  if (pool.length === 0) return 'grid_stat_card';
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
    videoBrollUrl,
    templateId,
    metricValue,
    badgeText,
  } = params;

  const cleanTitle = (label || 'Key Highlight').trim().slice(0, 44);
  const cleanSub = (spokenText || '').trim().replace(/\s+/g, ' ').slice(0, 56);
  const resolvedTemplate =
    templateId ||
    pickDefaultTemplateForStyle(style, variantSeed, Boolean(photoDataUrl), Boolean(videoBrollUrl));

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
    metricValue: metricValue || (variantSeed % 2 === 0 ? '10X' : '100%'),
    badgeText: badgeText || (videoBrollUrl ? 'LIVE CLIP' : photoDataUrl ? 'SPOTLIGHT' : undefined),
    imageUrl: photoDataUrl || undefined,
    videoBrollUrl: videoBrollUrl || undefined,
  };
}
