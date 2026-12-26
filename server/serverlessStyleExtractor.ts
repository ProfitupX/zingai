import crypto from 'node:crypto';
import {
  DEFAULT_STYLE_DNA,
  StyleDNA,
  TransitionType,
  WordStyle,
} from '../src/types/timeline.js';
import { callGeminiWithRetry } from './serverlessDirector.js';

export const CLONE_ALLOWED_STYLES: WordStyle[] = [
  'regular',
  'bold',
  'highlight_box',
  'lime_sticker',
  'pink_glow',
  'serif_italic',
  'script',
  'underline',
  'circle_sketch',
  'outline_stroke',
  'gradient_text',
  'mono_badge',
  'marker_highlight',
  'shadow_3d',
];

export const STYLE_DNA_SCHEMA = {
  type: 'OBJECT',
  required: [
    'presetName',
    'referenceSummary',
    'layoutMode',
    'captionFontPair',
    'captionAnimation',
    'captionXPct',
    'captionYPct',
    'captionAlign',
    'wordsPerBeat',
    'captionCase',
    'captionFontSizePx',
    'captionTextColor',
    'primaryAccent',
    'highlightTextColor',
    'cardBgColor',
    'cardTextColor',
    'avgShotLengthSec',
    'zoomIntensity',
    'highlightFrequency',
    'preferredTransition',
    'bgmEnabled',
    'sfxEnabled',
    'allowedWordStyles',
    'strokeWidthPx',
    'strokeColor',
    'pillBorderRadiusPx',
    'fontWeight',
  ],
  properties: {
    presetName: { type: 'STRING' },
    referenceSummary: { type: 'STRING' },
    layoutMode: { type: 'STRING', enum: ['fullscreen_aroll', 'split_pip_bottom'] },
    captionFontPair: {
      type: 'STRING',
      enum: ['editorial_bold', 'luxury_serif', 'tech_grotesk', 'cinema_contrast'],
    },
    captionAnimation: {
      type: 'STRING',
      enum: [
        'spring_pop',
        'slide_up',
        'karaoke_glow',
        'bounce_drop',
        'blur_reveal',
        'type_snap',
        'wave_float',
        'rotate_tilt',
        'wipe_left',
        'slam_zoom',
      ],
    },
    captionXPct: { type: 'NUMBER' },
    captionYPct: { type: 'NUMBER' },
    captionAlign: { type: 'STRING', enum: ['left', 'center', 'right'] },
    wordsPerBeat: { type: 'NUMBER' },
    captionCase: { type: 'STRING', enum: ['natural', 'uppercase', 'lowercase'] },
    captionFontSizePx: { type: 'NUMBER' },
    captionTextColor: { type: 'STRING' },
    primaryAccent: { type: 'STRING' },
    highlightTextColor: { type: 'STRING' },
    cardBgColor: { type: 'STRING' },
    cardTextColor: { type: 'STRING' },
    avgShotLengthSec: { type: 'NUMBER' },
    zoomIntensity: { type: 'NUMBER' },
    highlightFrequency: { type: 'STRING', enum: ['none', 'balanced', 'high'] },
    preferredTransition: {
      type: 'STRING',
      enum: [
        'none',
        'light_sweep',
        'whip_zoom',
        'flash_cut',
        'accent_wipe',
        'slide_up_card',
        'zoom_burst',
        'glitch_cut',
      ],
    },
    bgmEnabled: { type: 'BOOLEAN' },
    sfxEnabled: { type: 'BOOLEAN' },
    allowedWordStyles: {
      type: 'ARRAY',
      items: { type: 'STRING', enum: CLONE_ALLOWED_STYLES },
    },
    strokeWidthPx: { type: 'NUMBER' },
    strokeColor: { type: 'STRING' },
    pillBorderRadiusPx: { type: 'NUMBER' },
    fontWeight: { type: 'NUMBER' },
  },
};

export function sanitizeHex(val: unknown, fallback: string): string {
  if (typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim())) {
    return val.trim();
  }
  return fallback;
}

export function buildStylePrompt(): string {
  return `You are an exact 1:1 Reels Editing Reverse-Engineer & Visual Analyst.
Inspect the reference video's EXACT visual captions, cuts, B-roll usage, and layout — NOT generic templates:

1. CAPTION EXACT CLONE TOKENS:
   - captionXPct (20 to 80, usually 50 for centered) & captionYPct (28 to 80): exact % coordinates where captions sit.
   - captionAlign: "left" | "center" | "right".
   - wordsPerBeat (1 to 4): exact number of words shown per cut/beat.
   - captionCase: "natural" | "uppercase" | "lowercase".
   - captionFontSizePx (44 to 76): exact relative display size.
   - fontWeight (600, 700, 800, or 900).
   - strokeWidthPx (0 to 5) & strokeColor (#000000 or #17143A).
   - pillBorderRadiusPx (4 to 24).
   - allowedWordStyles: STRICTLY list ONLY the 1 to 4 caption treatments actually seen in this reference video (from [${CLONE_ALLOWED_STYLES.join(', ')}]).
   - captionFontPair: ("editorial_bold" | "luxury_serif" | "tech_grotesk" | "cinema_contrast").
   - captionAnimation: ("spring_pop" | "slide_up" | "karaoke_glow" | "bounce_drop" | "blur_reveal" | "type_snap" | "wave_float" | "rotate_tilt" | "wipe_left" | "slam_zoom").

2. COLORS, CUTS & B-ROLL RHYTHM:
   - layoutMode: "split_pip_bottom" if speaker sits in bottom frame under top media/cards, else "fullscreen_aroll".
   - captionTextColor, primaryAccent, highlightTextColor, cardBgColor, cardTextColor (exact measured hex codes).
   - avgShotLengthSec (1.2 to 4.5), zoomIntensity (1.02 to 1.12).
   - highlightFrequency: "none" (pure A-roll captions), "balanced", or "high".
   - preferredTransition: ("light_sweep" | "whip_zoom" | "none").
   - bgmEnabled & sfxEnabled (booleans).
   - presetName (2-4 words) & referenceSummary (1 concise sentence).`;
}

export function parseExtractedStyleJson(parsed: any, mode: 'video' | 'keyframes'): StyleDNA {
  const clamp = (val: unknown, min: number, max: number, fallback: number) => {
    const n = Number(val);
    return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
  };

  const validAllowed: WordStyle[] = Array.isArray(parsed.allowedWordStyles)
    ? parsed.allowedWordStyles.filter((s: any) => CLONE_ALLOWED_STYLES.includes(s))
    : [];

  return {
    ...DEFAULT_STYLE_DNA,
    id: crypto.randomUUID(),
    presetName: parsed.presetName || 'Cloned Reference Style',
    referenceSummary:
      (parsed.referenceSummary || '1:1 Cloned Reference DNA.') +
      (mode === 'video' ? ' [Video+Audio DNA]' : ' [Sample Frame DNA]'),
    layoutMode:
      parsed.layoutMode === 'split_pip_bottom' ? 'split_pip_bottom' : 'fullscreen_aroll',
    captionFontPair: ['editorial_bold', 'luxury_serif', 'tech_grotesk', 'cinema_contrast'].includes(
      parsed.captionFontPair
    )
      ? parsed.captionFontPair
      : 'editorial_bold',
    captionAnimation: [
      'spring_pop',
      'slide_up',
      'karaoke_glow',
      'bounce_drop',
      'blur_reveal',
      'type_snap',
      'wave_float',
      'rotate_tilt',
      'wipe_left',
      'slam_zoom',
    ].includes(parsed.captionAnimation)
      ? parsed.captionAnimation
      : 'spring_pop',
    captionXPct: clamp(parsed.captionXPct, 20, 80, 50),
    captionYPct: clamp(parsed.captionYPct, 28, 80, 62),
    captionAlign: ['left', 'center', 'right'].includes(parsed.captionAlign)
      ? parsed.captionAlign
      : 'center',
    wordsPerBeat: Math.round(clamp(parsed.wordsPerBeat, 1, 4, 2)),
    captionCase: ['natural', 'uppercase', 'lowercase'].includes(parsed.captionCase)
      ? parsed.captionCase
      : 'natural',
    captionFontSizePx: Math.round(clamp(parsed.captionFontSizePx, 44, 76, 56)),
    captionTextColor: sanitizeHex(parsed.captionTextColor, '#FFFFFF'),
    primaryAccent: sanitizeHex(parsed.primaryAccent, DEFAULT_STYLE_DNA.primaryAccent),
    highlightTextColor: sanitizeHex(parsed.highlightTextColor, '#FFFFFF'),
    cardBgColor: sanitizeHex(parsed.cardBgColor, DEFAULT_STYLE_DNA.cardBgColor),
    cardTextColor: sanitizeHex(parsed.cardTextColor, '#121114'),
    avgShotLengthSec: clamp(parsed.avgShotLengthSec, 1.0, 5.0, 2.2),
    zoomIntensity: clamp(parsed.zoomIntensity, 1.01, 1.15, 1.06),
    highlightFrequency: ['none', 'balanced', 'high'].includes(parsed.highlightFrequency)
      ? parsed.highlightFrequency
      : 'balanced',
    preferredTransition: (['none', 'light_sweep', 'whip_zoom'].includes(parsed.preferredTransition)
      ? parsed.preferredTransition
      : 'light_sweep') as TransitionType,
    bgmEnabled: typeof parsed.bgmEnabled === 'boolean' ? parsed.bgmEnabled : true,
    sfxEnabled: typeof parsed.sfxEnabled === 'boolean' ? parsed.sfxEnabled : true,
    referenceClone: {
      enabled: true,
      allowedWordStyles:
        validAllowed.length > 0 ? validAllowed : ['bold', 'highlight_box', 'regular'],
      strokeWidthPx: clamp(parsed.strokeWidthPx, 0, 5, 1.5),
      strokeColor: sanitizeHex(parsed.strokeColor, '#000000'),
      pillBorderRadiusPx: Math.round(clamp(parsed.pillBorderRadiusPx, 4, 24, 12)),
      fontWeight: Math.round(clamp(parsed.fontWeight, 600, 900, 800)),
    },
  };
}

/**
 * Pure serverless StyleDNA extractor from 3-6 lightweight base64 JPEG keyframes.
 */
export async function extractStyleFromKeyframesBase64(
  framesBase64: string[]
): Promise<StyleDNA> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is missing in environment variables');
  }
  const cleanFrames = framesBase64
    .map((f) => f.replace(/^data:image\/[a-z+]+;base64,/i, '').trim())
    .filter(Boolean)
    .slice(0, 6);
  if (cleanFrames.length === 0) {
    throw new Error('At least 1 sample frame is required to analyze style');
  }

  const model = process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite';
  const imageParts = cleanFrames.map((b64) => ({
    inlineData: {
      mimeType: 'image/jpeg',
      data: b64,
    },
  }));

  const json = await callGeminiWithRetry(apiKey, model, {
    contents: [{ parts: [...imageParts, { text: buildStylePrompt() }] }],
    generationConfig: {
      temperature: 0.2,
      responseMimeType: 'application/json',
      responseSchema: STYLE_DNA_SCHEMA,
      thinkingConfig: { thinkingLevel: 'low' },
    },
  });

  const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error('Could not extract style from reference frames');
  }
  return parseExtractedStyleJson(JSON.parse(text), 'keyframes');
}
