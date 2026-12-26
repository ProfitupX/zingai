import {
  CaptionAnimationStyle,
  CaptionFontPair,
  CaptionWord,
  StyleDNA,
  WordStyle,
} from './timeline.js';

export interface CaptionPreviewWord {
  text: string;
  style: WordStyle;
}

export interface CaptionTemplate {
  id: string;
  name: string;
  tag: string;
  description: string;
  previewWords: CaptionPreviewWord[];
  /** Curated 6-14 style mix recipe applied across words when selected */
  mixStyles: WordStyle[];
  accentWordStyle: WordStyle;
  secondaryWordStyle: WordStyle;
  patch: Partial<StyleDNA> & {
    captionFontPair: CaptionFontPair;
    captionAnimation: CaptionAnimationStyle;
  };
}

const BOX_OR_HEAVY_STYLES = new Set<WordStyle>([
  'highlight_box',
  'lime_sticker',
  'mono_badge',
  'marker_highlight',
  'shadow_3d',
  'circle_sketch',
]);

const CONNECTOR_WORDS = new Set([
  'a',
  'an',
  'the',
  'is',
  'are',
  'was',
  'to',
  'of',
  'in',
  'on',
  'at',
  'for',
  'and',
  'or',
  'but',
  'so',
  'if',
  'it',
  'this',
  'that',
  'my',
  'you',
  'your',
  'we',
  'na',
  'nu',
  'la',
  'ku',
  'da',
  'ta',
  'ha',
  'ka',
  'ki',
  'ke',
  'se',
  'me',
]);

export const CAPTION_TEMPLATES: CaptionTemplate[] = [
  {
    id: 'afterglow_editorial',
    name: 'Afterglow Editorial Mix',
    tag: 'Signature',
    description: 'Montserrat Black + Violet pills, acid lime, serif italic & script mix.',
    previewWords: [
      { text: 'WEAR', style: 'bold' },
      { text: 'WHAT', style: 'highlight_box' },
      { text: 'feels', style: 'serif_italic' },
      { text: 'RIGHT.', style: 'lime_sticker' },
    ],
    mixStyles: [
      'bold',
      'highlight_box',
      'serif_italic',
      'lime_sticker',
      'underline',
      'script',
      'circle_sketch',
      'pink_glow',
      'regular',
    ],
    accentWordStyle: 'highlight_box',
    secondaryWordStyle: 'serif_italic',
    patch: {
      captionFontPair: 'editorial_bold',
      captionAnimation: 'spring_pop',
      captionCase: 'natural',
      wordsPerBeat: 3,
      captionTextColor: '#FFFFFF',
      primaryAccent: '#6B2CF5',
      secondaryAccent: '#FA4CA5',
      highlightTextColor: '#FFFFFF',
      captionFontSizePx: 58,
    },
  },
  {
    id: 'viral_mix_master',
    name: '14-Style Viral Mix',
    tag: 'Max Mix',
    description: 'Rotates all 14 kinetic styles: boxes, 3D, sketch, script, glow & stroke.',
    previewWords: [
      { text: '100%', style: 'lime_sticker' },
      { text: 'REAL', style: 'outline_stroke' },
      { text: 'viral', style: 'script' },
      { text: 'GROWTH', style: 'shadow_3d' },
    ],
    mixStyles: [
      'highlight_box',
      'serif_italic',
      'lime_sticker',
      'outline_stroke',
      'script',
      'shadow_3d',
      'underline',
      'pink_glow',
      'circle_sketch',
      'gradient_text',
      'marker_highlight',
      'mono_badge',
      'bold',
    ],
    accentWordStyle: 'lime_sticker',
    secondaryWordStyle: 'shadow_3d',
    patch: {
      captionFontPair: 'editorial_bold',
      captionAnimation: 'spring_pop',
      captionCase: 'natural',
      wordsPerBeat: 3,
      captionTextColor: '#FFFFFF',
      primaryAccent: '#6B2CF5',
      secondaryAccent: '#FA4CA5',
      highlightTextColor: '#FFFFFF',
      captionFontSizePx: 60,
    },
  },
  {
    id: 'crimson_agency',
    name: 'Crimson Agency Mix',
    tag: 'High Retention',
    description: 'Red pill box, brush underline, 3D punch & sketch circle highlights.',
    previewWords: [
      { text: 'STOP', style: 'highlight_box' },
      { text: 'guessing', style: 'serif_italic' },
      { text: 'START', style: 'underline' },
      { text: '10X', style: 'shadow_3d' },
    ],
    mixStyles: [
      'highlight_box',
      'bold',
      'underline',
      'serif_italic',
      'shadow_3d',
      'circle_sketch',
      'outline_stroke',
      'marker_highlight',
      'regular',
    ],
    accentWordStyle: 'highlight_box',
    secondaryWordStyle: 'underline',
    patch: {
      captionFontPair: 'editorial_bold',
      captionAnimation: 'spring_pop',
      captionCase: 'natural',
      wordsPerBeat: 3,
      captionTextColor: '#FFFFFF',
      primaryAccent: '#D91414',
      secondaryAccent: '#E11D25',
      highlightTextColor: '#FFFFFF',
      captionFontSizePx: 58,
    },
  },
  {
    id: 'hormozi_slam',
    name: 'Hormozi Power Slam',
    tag: 'Viral',
    description: 'All-caps slam zoom with acid lime stickers, 3D shadows & outline strokes.',
    previewWords: [
      { text: 'ZERO', style: 'lime_sticker' },
      { text: 'LIMITS', style: 'shadow_3d' },
      { text: 'PURE', style: 'outline_stroke' },
      { text: 'WIN', style: 'highlight_box' },
    ],
    mixStyles: [
      'lime_sticker',
      'shadow_3d',
      'bold',
      'highlight_box',
      'outline_stroke',
      'marker_highlight',
      'underline',
      'circle_sketch',
    ],
    accentWordStyle: 'lime_sticker',
    secondaryWordStyle: 'shadow_3d',
    patch: {
      captionFontPair: 'editorial_bold',
      captionAnimation: 'slam_zoom',
      captionCase: 'uppercase',
      wordsPerBeat: 2,
      captionTextColor: '#FFFFFF',
      primaryAccent: '#D4F458',
      secondaryAccent: '#FA4CA5',
      highlightTextColor: '#121114',
      captionFontSizePx: 64,
    },
  },
  {
    id: 'luxury_serif',
    name: 'Luxury Serif Collage',
    tag: 'Editorial',
    description: 'Playfair italic + Caveat script + fine underlines & soft highlight pills.',
    previewWords: [
      { text: 'pure', style: 'serif_italic' },
      { text: 'CRAFT', style: 'bold' },
      { text: 'always', style: 'script' },
      { text: 'wins.', style: 'underline' },
    ],
    mixStyles: [
      'serif_italic',
      'bold',
      'script',
      'underline',
      'circle_sketch',
      'highlight_box',
      'pink_glow',
      'regular',
    ],
    accentWordStyle: 'serif_italic',
    secondaryWordStyle: 'script',
    patch: {
      captionFontPair: 'luxury_serif',
      captionAnimation: 'blur_reveal',
      captionCase: 'natural',
      wordsPerBeat: 3,
      captionTextColor: '#FFFFFF',
      primaryAccent: '#6B2CF5',
      secondaryAccent: '#E6D8FF',
      highlightTextColor: '#FFFFFF',
      captionFontSizePx: 56,
    },
  },
  {
    id: 'karaoke_neon',
    name: 'Karaoke Neon Flow',
    tag: 'Flow',
    description: 'Full beat visible; active words glow pink, gradient, underline & pill.',
    previewWords: [
      { text: 'WATCH', style: 'pink_glow' },
      { text: 'THIS', style: 'gradient_text' },
      { text: 'NEXT', style: 'highlight_box' },
      { text: 'CLIP', style: 'outline_stroke' },
    ],
    mixStyles: [
      'pink_glow',
      'gradient_text',
      'bold',
      'highlight_box',
      'outline_stroke',
      'underline',
      'mono_badge',
      'regular',
    ],
    accentWordStyle: 'pink_glow',
    secondaryWordStyle: 'gradient_text',
    patch: {
      captionFontPair: 'tech_grotesk',
      captionAnimation: 'karaoke_glow',
      captionCase: 'natural',
      wordsPerBeat: 3,
      captionTextColor: '#FFFFFF',
      primaryAccent: '#FA4CA5',
      secondaryAccent: '#6B2CF5',
      highlightTextColor: '#FFFFFF',
      captionFontSizePx: 56,
    },
  },
  {
    id: 'cyber_outline',
    name: 'Cyber Outline Stroke',
    tag: 'Bold',
    description: 'Hollow stroke + gradient fill + mono code pills + neon pink glow.',
    previewWords: [
      { text: 'NEXT', style: 'outline_stroke' },
      { text: 'LEVEL', style: 'gradient_text' },
      { text: 'AI()', style: 'mono_badge' },
      { text: 'DROP', style: 'pink_glow' },
    ],
    mixStyles: [
      'outline_stroke',
      'gradient_text',
      'mono_badge',
      'pink_glow',
      'shadow_3d',
      'highlight_box',
      'bold',
    ],
    accentWordStyle: 'outline_stroke',
    secondaryWordStyle: 'gradient_text',
    patch: {
      captionFontPair: 'cinema_contrast',
      captionAnimation: 'type_snap',
      captionCase: 'uppercase',
      wordsPerBeat: 2,
      captionTextColor: '#FFFFFF',
      primaryAccent: '#6B2CF5',
      secondaryAccent: '#FA4CA5',
      highlightTextColor: '#FFFFFF',
      captionFontSizePx: 64,
    },
  },
  {
    id: 'impact_3d_drop',
    name: '3D Impact Bounce',
    tag: '3D',
    description: 'Stacked 3D extruded letters, red pills, lime stickers & marker swipes.',
    previewWords: [
      { text: 'GROW', style: 'shadow_3d' },
      { text: '10X', style: 'lime_sticker' },
      { text: 'FASTER', style: 'highlight_box' },
      { text: 'NOW', style: 'outline_stroke' },
    ],
    mixStyles: [
      'shadow_3d',
      'highlight_box',
      'lime_sticker',
      'bold',
      'outline_stroke',
      'marker_highlight',
      'circle_sketch',
    ],
    accentWordStyle: 'shadow_3d',
    secondaryWordStyle: 'highlight_box',
    patch: {
      captionFontPair: 'editorial_bold',
      captionAnimation: 'bounce_drop',
      captionCase: 'uppercase',
      wordsPerBeat: 2,
      captionTextColor: '#FFFFFF',
      primaryAccent: '#E11D25',
      secondaryAccent: '#D4F458',
      highlightTextColor: '#FFFFFF',
      captionFontSizePx: 64,
    },
  },
  {
    id: 'sketchbook_creator',
    name: 'Sketchbook Creator',
    tag: 'Organic',
    description: 'Hand-drawn circle sketch + Caveat script + marker swipe + serif italic.',
    previewWords: [
      { text: 'real', style: 'script' },
      { text: 'secret', style: 'circle_sketch' },
      { text: 'nobody', style: 'marker_highlight' },
      { text: 'tells', style: 'serif_italic' },
    ],
    mixStyles: [
      'circle_sketch',
      'script',
      'marker_highlight',
      'serif_italic',
      'underline',
      'lime_sticker',
      'bold',
      'regular',
    ],
    accentWordStyle: 'circle_sketch',
    secondaryWordStyle: 'script',
    patch: {
      captionFontPair: 'editorial_bold',
      captionAnimation: 'wave_float',
      captionCase: 'natural',
      wordsPerBeat: 3,
      captionTextColor: '#FFFFFF',
      primaryAccent: '#D4F458',
      secondaryAccent: '#FA4CA5',
      highlightTextColor: '#121114',
      captionFontSizePx: 58,
    },
  },
  {
    id: 'terminal_dev',
    name: 'Tech Terminal Mono',
    tag: 'Tech',
    description: 'JetBrains Mono badges, lime pills, outlines & gradient highlights.',
    previewWords: [
      { text: 'ship()', style: 'mono_badge' },
      { text: 'CLEAN', style: 'lime_sticker' },
      { text: 'code', style: 'underline' },
      { text: 'FAST', style: 'gradient_text' },
    ],
    mixStyles: [
      'mono_badge',
      'bold',
      'lime_sticker',
      'underline',
      'outline_stroke',
      'gradient_text',
      'highlight_box',
      'regular',
    ],
    accentWordStyle: 'mono_badge',
    secondaryWordStyle: 'lime_sticker',
    patch: {
      captionFontPair: 'tech_grotesk',
      captionAnimation: 'wipe_left',
      captionCase: 'natural',
      wordsPerBeat: 3,
      captionTextColor: '#FFFFFF',
      primaryAccent: '#6B2CF5',
      secondaryAccent: '#D4F458',
      highlightTextColor: '#D4F458',
      captionFontSizePx: 54,
    },
  },
  {
    id: 'journal_marker',
    name: 'Journal Marker Collage',
    tag: 'Story',
    description: 'Slanted marker swipes, serif italics, script notes & sketch circles.',
    previewWords: [
      { text: 'simply', style: 'serif_italic' },
      { text: 'WORKS', style: 'marker_highlight' },
      { text: 'every', style: 'script' },
      { text: 'time', style: 'circle_sketch' },
    ],
    mixStyles: [
      'marker_highlight',
      'serif_italic',
      'script',
      'underline',
      'circle_sketch',
      'highlight_box',
      'bold',
      'regular',
    ],
    accentWordStyle: 'marker_highlight',
    secondaryWordStyle: 'serif_italic',
    patch: {
      captionFontPair: 'luxury_serif',
      captionAnimation: 'slide_up',
      captionCase: 'natural',
      wordsPerBeat: 3,
      captionTextColor: '#FFFFFF',
      primaryAccent: '#D4F458',
      secondaryAccent: '#6B2CF5',
      highlightTextColor: '#121114',
      captionFontSizePx: 56,
    },
  },
  {
    id: 'street_poster',
    name: 'Street Poster Collage',
    tag: 'Afterglow',
    description: 'High-contrast magazine cuts: black/violet boxes, italic serif & 3D pop.',
    previewWords: [
      { text: 'BREAK', style: 'highlight_box' },
      { text: 'the', style: 'serif_italic' },
      { text: 'RULES', style: 'shadow_3d' },
      { text: 'today', style: 'marker_highlight' },
    ],
    mixStyles: [
      'highlight_box',
      'serif_italic',
      'shadow_3d',
      'marker_highlight',
      'outline_stroke',
      'script',
      'lime_sticker',
      'underline',
    ],
    accentWordStyle: 'highlight_box',
    secondaryWordStyle: 'shadow_3d',
    patch: {
      captionFontPair: 'cinema_contrast',
      captionAnimation: 'rotate_tilt',
      captionCase: 'natural',
      wordsPerBeat: 3,
      captionTextColor: '#FFFFFF',
      primaryAccent: '#6B2CF5',
      secondaryAccent: '#D4F458',
      highlightTextColor: '#FFFFFF',
      captionFontSizePx: 60,
    },
  },
  {
    id: 'cinema_whisper',
    name: 'Cinema Lower Contrast',
    tag: 'Movie',
    description: 'Lower-third lowercase subtitles mixing serif italic, glow, underline & script.',
    previewWords: [
      { text: 'nothing', style: 'serif_italic' },
      { text: 'stays', style: 'underline' },
      { text: 'quiet', style: 'pink_glow' },
      { text: 'forever.', style: 'script' },
    ],
    mixStyles: [
      'serif_italic',
      'regular',
      'underline',
      'pink_glow',
      'script',
      'outline_stroke',
      'bold',
    ],
    accentWordStyle: 'serif_italic',
    secondaryWordStyle: 'pink_glow',
    patch: {
      captionFontPair: 'cinema_contrast',
      captionAnimation: 'rotate_tilt',
      captionCase: 'lowercase',
      wordsPerBeat: 3,
      captionYPct: 73,
      captionTextColor: '#FFFFFF',
      primaryAccent: '#FFFFFF',
      secondaryAccent: '#FA4CA5',
      highlightTextColor: '#121114',
      captionFontSizePx: 52,
    },
  },
  {
    id: 'one_word_punch',
    name: '1-Word Viral Punch',
    tag: 'Fast',
    description: 'Giant 1-word-per-frame rotating gradient, lime sticker, 3D & outline slam.',
    previewWords: [
      { text: 'BOOM', style: 'gradient_text' },
      { text: '100%', style: 'lime_sticker' },
      { text: 'PURE', style: 'shadow_3d' },
      { text: 'NOW', style: 'highlight_box' },
    ],
    mixStyles: [
      'gradient_text',
      'lime_sticker',
      'shadow_3d',
      'highlight_box',
      'outline_stroke',
      'pink_glow',
      'circle_sketch',
    ],
    accentWordStyle: 'gradient_text',
    secondaryWordStyle: 'lime_sticker',
    patch: {
      captionFontPair: 'editorial_bold',
      captionAnimation: 'slam_zoom',
      captionCase: 'uppercase',
      wordsPerBeat: 1,
      captionYPct: 56,
      captionTextColor: '#FFFFFF',
      primaryAccent: '#6B2CF5',
      secondaryAccent: '#FA4CA5',
      highlightTextColor: '#FFFFFF',
      captionFontSizePx: 76,
    },
  },
];

function isHeroPunchWord(text: string): boolean {
  const clean = text.trim();
  return /\d|%|\$|₹|[!?]$/.test(clean) || (clean.length >= 6 && !CONNECTOR_WORDS.has(clean.toLowerCase()));
}

/**
 * Deterministically assigns rich mixed typography styles across words using a template's
 * mixStyles palette. Guarantees >= 75% stylized words (so 10-16 word segments always carry
 * 8-13 styled words with varied fonts/accents, never 2-3 styled + 12 plain regular),
 * while avoiding consecutive box/sticker collisions.
 */
export function applyMixStylesToWords(
  words: CaptionWord[],
  template: CaptionTemplate
): CaptionWord[] {
  if (words.length === 0) return words;

  const nonRegularPool = template.mixStyles.filter((s) => s !== 'regular');
  const heroPool = nonRegularPool.filter((s) => BOX_OR_HEAVY_STYLES.has(s));
  const textAccentPool = nonRegularPool.filter((s) => !BOX_OR_HEAVY_STYLES.has(s) && s !== 'bold');
  const allowRegular = template.mixStyles.includes('regular');
  const maxRegularCount = allowRegular ? Math.max(0, Math.floor(words.length * 0.18)) : 0;

  let regularUsed = 0;
  let mixCursor = 0;
  let heroCursor = 0;
  let accentCursor = 0;
  let prevStyle: WordStyle | null = null;

  return words.map((word, idx) => {
    const clean = word.text.replace(/[^\p{L}\p{N}%$₹!?]/gu, '').toLowerCase();
    const isConnector = CONNECTOR_WORDS.has(clean) || clean.length <= 2;
    const isPunch = isHeroPunchWord(word.text);

    let chosen: WordStyle | null = null;

    if (isPunch && heroPool.length > 0 && idx % 2 === 0) {
      chosen = heroPool[heroCursor % heroPool.length];
      heroCursor++;
    } else if (isConnector) {
      if (allowRegular && regularUsed < maxRegularCount && idx % 3 === 1) {
        chosen = 'regular';
        regularUsed++;
      } else if (textAccentPool.length > 0) {
        chosen = textAccentPool[accentCursor % textAccentPool.length];
        accentCursor++;
      }
    }

    if (!chosen) {
      const pool = nonRegularPool.length > 0 ? nonRegularPool : (['bold'] as WordStyle[]);
      chosen = pool[mixCursor % pool.length];
      mixCursor++;
    }

    // Avoid consecutive heavy box/sticker styles or repeating identical style back-to-back
    if (
      nonRegularPool.length > 1 &&
      (chosen === prevStyle ||
        (prevStyle !== null && BOX_OR_HEAVY_STYLES.has(chosen) && BOX_OR_HEAVY_STYLES.has(prevStyle)))
    ) {
      const altPool =
        textAccentPool.length > 0
          ? textAccentPool
          : nonRegularPool.filter((s) => s !== chosen && s !== prevStyle);
      if (altPool.length > 0) {
        chosen = altPool[(idx + accentCursor) % altPool.length];
      }
    }

    prevStyle = chosen;
    return { ...word, style: chosen };
  });
}

/**
 * Ensures AI-generated or split segments always have rich mixed typography (>= 75% stylized words,
 * and at least 8 styled words across >= 4 distinct styles in 10-16 word segments).
 */
export function ensureMixedTypography(
  words: CaptionWord[],
  primaryTemplateId = 'afterglow_editorial'
): CaptionWord[] {
  if (words.length === 0) return words;

  const tpl =
    CAPTION_TEMPLATES.find((t) => t.id === primaryTemplateId) || CAPTION_TEMPLATES[0];

  const styledWords = words.filter((w) => w.style !== 'regular');
  const distinctStyles = new Set(styledWords.map((w) => w.style));
  const minStyledNeeded =
    words.length >= 10
      ? Math.max(8, Math.ceil(words.length * 0.72))
      : Math.ceil(words.length * 0.7);
  const minDistinctNeeded = Math.min(5, Math.max(2, Math.floor(words.length / 2)));

  // Already richly mixed — keep Gemini's bespoke choices intact!
  if (styledWords.length >= minStyledNeeded && distinctStyles.size >= minDistinctNeeded) {
    return words;
  }

  // Re-mix using our curated editorial mix while keeping any unique hero accents
  const remixed = applyMixStylesToWords(words, tpl);
  return remixed.map((rw, idx) => {
    const orig = words[idx];
    if (orig.style !== 'regular' && orig.style !== 'bold') {
      return orig;
    }
    return rw;
  });
}
