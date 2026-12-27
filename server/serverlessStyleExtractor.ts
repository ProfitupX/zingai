import crypto from 'node:crypto';
import {
  ColorGradeProfile,
  DEFAULT_STYLE_DNA,
  RuntimeTransitionSpec,
  RuntimeVisualEffectSpec,
  StyleDNA,
  TransitionType,
  WordStyle,
} from '../src/types/timeline.js';
import { callGeminiWithFallback, parseGeminiJson } from './geminiConfig.js';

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

const VALID_TRANSITION_TYPES: TransitionType[] = [
  'none',
  'light_sweep',
  'whip_zoom',
  'flash_cut',
  'accent_wipe',
  'slide_up_card',
  'zoom_burst',
  'glitch_cut',
  'whip_pan_blur',
  'iris_wipe',
  'film_burn_sweep',
  'chromatic_shift',
  'shutter_blink',
];

const VALID_COLOR_GRADES: ColorGradeProfile[] = [
  'neutral',
  'warm_film',
  'teal_orange',
  'high_contrast',
  'moody_dark',
  'vibrant_pop',
  'neon_cyber',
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
    'secondaryAccent',
    'highlightTextColor',
    'cardBgColor',
    'cardTextColor',
    'avgShotLengthSec',
    'zoomIntensity',
    'cameraAnglesProfile',
    'highlightFrequency',
    'referenceVisualMix',
    'runtimeTransitionRecipe',
    'runtimeEffectRecipe',
    'bgmEnabled',
    'bgmMoodHint',
    'sfxEnabled',
    'sfxMoodHint',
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
    secondaryAccent: { type: 'STRING' },
    highlightTextColor: { type: 'STRING' },
    cardBgColor: { type: 'STRING' },
    cardTextColor: { type: 'STRING' },
    avgShotLengthSec: { type: 'NUMBER' },
    zoomIntensity: { type: 'NUMBER' },
    cameraAnglesProfile: {
      type: 'ARRAY',
      items: {
        type: 'STRING',
        enum: [
          'punch_center',
          'pull_wide',
          'pan_left_drift',
          'pan_right_drift',
          'dutch_tilt_left',
          'dutch_tilt_right',
          'tight_closeup',
        ],
      },
    },
    highlightFrequency: { type: 'STRING', enum: ['none', 'balanced', 'high'] },
    referenceVisualMix: {
      type: 'STRING',
      enum: ['motion_heavy', 'image_heavy', 'video_heavy', 'balanced_mix'],
    },
    runtimeTransitionRecipe: {
      type: 'OBJECT',
      required: ['kind', 'durationFrames', 'direction', 'primaryColor', 'secondaryColor', 'intensity'],
      properties: {
        kind: { type: 'STRING', enum: VALID_TRANSITION_TYPES },
        durationFrames: { type: 'INTEGER' },
        direction: { type: 'STRING', enum: ['left', 'right', 'up', 'down', 'in', 'out'] },
        primaryColor: { type: 'STRING' },
        secondaryColor: { type: 'STRING' },
        intensity: { type: 'NUMBER' },
        blurPx: { type: 'NUMBER' },
        chromaticOffsetPx: { type: 'NUMBER' },
      },
    },
    runtimeEffectRecipe: {
      type: 'OBJECT',
      required: ['colorGrade', 'vignetteStrength', 'contrastBoost', 'saturationBoost'],
      properties: {
        colorGrade: { type: 'STRING', enum: VALID_COLOR_GRADES },
        vignetteStrength: { type: 'NUMBER' },
        contrastBoost: { type: 'NUMBER' },
        saturationBoost: { type: 'NUMBER' },
        edgeGlowColor: { type: 'STRING' },
      },
    },
    bgmEnabled: { type: 'BOOLEAN' },
    bgmMoodHint: { type: 'STRING' },
    sfxEnabled: { type: 'BOOLEAN' },
    sfxMoodHint: { type: 'STRING' },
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

function sanitizeHex(hex: unknown, fallback: string): string {
  if (typeof hex !== 'string') return fallback;
  const trimmed = hex.trim();
  return /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(trimmed) ? trimmed : fallback;
}

export function buildStylePrompt(): string {
  return `You are a Forensic Video Editor & Motion-Design Style Reverse Engineer.
Analyze this reference short/reel carefully (captions placement, typography, mixed word treatments, colors, cut pacing, camera angles, transitions, lighting/color effects, B-roll visuals, and audio mood) so another creator's video can be edited with the EXACT SAME editing style!

Return strictly JSON matching the schema:
1. CAPTION PLACEMENT, TYPOGRAPHY & COLORS:
   - captionXPct (20..80, 50 for centered) & captionYPct (28..80, measure exact vertical % where subtitles sit).
   - captionAlign ("left" | "center" | "right"), wordsPerBeat (1..4), captionCase ("natural" | "uppercase" | "lowercase").
   - captionFontSizePx (44..76), fontWeight (600..900), strokeWidthPx (0..5), strokeColor, pillBorderRadiusPx (4..24).
   - allowedWordStyles: STRICTLY list the 2 to 6 caption word treatments observed in the reference video (from [${CLONE_ALLOWED_STYLES.join(', ')}]).
   - captionFontPair ("editorial_bold" | "luxury_serif" | "tech_grotesk" | "cinema_contrast").
   - captionAnimation ("spring_pop" | "slide_up" | "karaoke_glow" | "bounce_drop" | "blur_reveal" | "type_snap" | "wave_float" | "rotate_tilt" | "wipe_left" | "slam_zoom").

2. CUT PACING, CAMERA ANGLES & VISUAL MIX:
   - layoutMode: "split_pip_bottom" if speaker sits below top media/cards, else "fullscreen_aroll".
   - avgShotLengthSec (1.1..4.2) & zoomIntensity (1.03..1.16).
   - cameraAnglesProfile: pick 2 to 5 cut camera behaviors seen in the reference video ("punch_center", "pull_wide", "pan_left_drift", "pan_right_drift", "dutch_tilt_left", "dutch_tilt_right", "tight_closeup").
   - highlightFrequency: "high" (frequent cutaways/overlays), "balanced", or "none" (pure speaker cuts).
   - referenceVisualMix: what visual inserts dominate the reference reel? ("motion_heavy" = animated vector cards/typography, "image_heavy" = stylized illustrated/AI photo cutaways, "video_heavy" = scenic/stock B-roll cutaways, "balanced_mix" = mix of AI motion, generated imagery & B-roll video).

3. RUNTIME TRANSITION, COLOR GRADE & AUDIO SIGNATURE:
   - runtimeTransitionRecipe: inspect how cuts & highlight beats enter in the reference reel (kind from [${VALID_TRANSITION_TYPES.join(', ')}], durationFrames 4..12, direction, primaryColor, secondaryColor, intensity 0.3..0.95, blurPx 0..20, chromaticOffsetPx 0..16).
   - runtimeEffectRecipe: measure the color mood & vignette (colorGrade from [${VALID_COLOR_GRADES.join(', ')}], vignetteStrength 0..0.5, contrastBoost 0.95..1.25, saturationBoost 0.85..1.35, edgeGlowColor optional hex).
   - bgmEnabled & bgmMoodHint (2-4 English mood words for open-source music matching, e.g. "lofi chill warm", "energetic phonk beat", "cinematic ambient synth").
   - sfxEnabled & sfxMoodHint (2-4 words for open-source SFX matching transitions/pops, e.g. "whoosh swoosh whip", "crisp ui pop chime").
   - presetName (2-4 words naming this reference vibe) & referenceSummary (1 concise sentence).`;
}

export function parseExtractedStyleJson(parsed: any, mode: 'video' | 'keyframes'): StyleDNA {
  const clamp = (val: unknown, min: number, max: number, fallback: number) => {
    const n = Number(val);
    return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
  };

  const validAllowed: WordStyle[] = Array.isArray(parsed.allowedWordStyles)
    ? parsed.allowedWordStyles.filter((s: any) => CLONE_ALLOWED_STYLES.includes(s))
    : [];

  const primaryAccent = sanitizeHex(parsed.primaryAccent, DEFAULT_STYLE_DNA.primaryAccent);
  const secondaryAccent = sanitizeHex(
    parsed.secondaryAccent,
    DEFAULT_STYLE_DNA.secondaryAccent || '#BFFF0A'
  );

  const rawTrans = parsed.runtimeTransitionRecipe || {};
  const transKind: TransitionType = VALID_TRANSITION_TYPES.includes(rawTrans.kind)
    ? rawTrans.kind
    : 'whip_pan_blur';

  const runtimeTransitionRecipe: RuntimeTransitionSpec = {
    kind: transKind,
    durationFrames: Math.round(clamp(rawTrans.durationFrames, 4, 14, 7)),
    direction: ['left', 'right', 'up', 'down', 'in', 'out'].includes(rawTrans.direction)
      ? rawTrans.direction
      : 'right',
    primaryColor: sanitizeHex(rawTrans.primaryColor, primaryAccent),
    secondaryColor: sanitizeHex(rawTrans.secondaryColor, secondaryAccent),
    intensity: clamp(rawTrans.intensity, 0.25, 1.0, 0.65),
    blurPx: clamp(rawTrans.blurPx, 0, 24, 12),
    chromaticOffsetPx: clamp(rawTrans.chromaticOffsetPx, 0, 18, 8),
  };

  const rawFx = parsed.runtimeEffectRecipe || {};
  const runtimeEffectRecipe: RuntimeVisualEffectSpec = {
    colorGrade: VALID_COLOR_GRADES.includes(rawFx.colorGrade) ? rawFx.colorGrade : 'neutral',
    vignetteStrength: clamp(rawFx.vignetteStrength, 0, 0.55, 0.22),
    contrastBoost: clamp(rawFx.contrastBoost, 0.9, 1.25, 1.06),
    saturationBoost: clamp(rawFx.saturationBoost, 0.8, 1.35, 1.08),
    edgeGlowColor: /^#[0-9A-Fa-f]{3,6}$/.test(String(rawFx.edgeGlowColor || ''))
      ? String(rawFx.edgeGlowColor)
      : undefined,
  };

  const validAngles = Array.isArray(parsed.cameraAnglesProfile)
    ? parsed.cameraAnglesProfile.filter((a: any) => typeof a === 'string')
    : [];

  return {
    ...DEFAULT_STYLE_DNA,
    id: `ref_${crypto.randomUUID().slice(0, 8)}`,
    presetName: parsed.presetName || 'Cloned Reference Style',
    referenceSummary:
      (parsed.referenceSummary || '1:1 Cloned Reference DNA.') +
      (mode === 'video' ? ' [Full Video DNA]' : ' [Keyframe DNA]'),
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
    captionYPct: clamp(parsed.captionYPct, 28, 80, 64),
    captionAlign: ['left', 'center', 'right'].includes(parsed.captionAlign)
      ? parsed.captionAlign
      : 'center',
    wordsPerBeat: Math.round(clamp(parsed.wordsPerBeat, 1, 4, 2)),
    captionCase: ['natural', 'uppercase', 'lowercase'].includes(parsed.captionCase)
      ? parsed.captionCase
      : 'natural',
    captionFontSizePx: Math.round(clamp(parsed.captionFontSizePx, 44, 76, 56)),
    captionTextColor: sanitizeHex(parsed.captionTextColor, '#FFFFFF'),
    primaryAccent,
    secondaryAccent,
    highlightTextColor: sanitizeHex(parsed.highlightTextColor, '#FFFFFF'),
    cardBgColor: sanitizeHex(parsed.cardBgColor, DEFAULT_STYLE_DNA.cardBgColor),
    cardTextColor: sanitizeHex(parsed.cardTextColor, '#121114'),
    avgShotLengthSec: clamp(parsed.avgShotLengthSec, 1.0, 5.0, 2.2),
    zoomIntensity: clamp(parsed.zoomIntensity, 1.01, 1.16, 1.07),
    cameraAnglesProfile:
      validAngles.length > 0 ? validAngles : ['punch_center', 'pull_wide', 'pan_left_drift', 'pan_right_drift'],
    highlightFrequency: ['none', 'balanced', 'high'].includes(parsed.highlightFrequency)
      ? parsed.highlightFrequency
      : 'balanced',
    referenceVisualMix: ['motion_heavy', 'image_heavy', 'video_heavy', 'balanced_mix'].includes(
      parsed.referenceVisualMix
    )
      ? parsed.referenceVisualMix
      : 'balanced_mix',
    preferredTransition: transKind,
    runtimeTransitionRecipe,
    runtimeEffectRecipe,
    bgmEnabled: typeof parsed.bgmEnabled === 'boolean' ? parsed.bgmEnabled : true,
    bgmMoodHint:
      typeof parsed.bgmMoodHint === 'string' && parsed.bgmMoodHint.trim()
        ? parsed.bgmMoodHint.trim()
        : 'modern upbeat instrumental',
    sfxEnabled: typeof parsed.sfxEnabled === 'boolean' ? parsed.sfxEnabled : true,
    sfxMoodHint:
      typeof parsed.sfxMoodHint === 'string' && parsed.sfxMoodHint.trim()
        ? parsed.sfxMoodHint.trim()
        : 'whoosh ui pop transition',
    referenceClone: {
      enabled: true,
      allowedWordStyles:
        validAllowed.length > 0 ? validAllowed : ['bold', 'highlight_box', 'regular', 'serif_italic'],
      strokeWidthPx: clamp(parsed.strokeWidthPx, 0, 5, 1.5),
      strokeColor: sanitizeHex(parsed.strokeColor, '#000000'),
      pillBorderRadiusPx: Math.round(clamp(parsed.pillBorderRadiusPx, 4, 24, 12)),
      fontWeight: Math.round(clamp(parsed.fontWeight, 600, 900, 800)),
    },
  };
}

/**
 * Serverless Reference DNA extractor from base64 JPEG keyframes using the single configured Gemini model.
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
    throw new Error('At least 1 frame is required to analyze your reference video');
  }

  const imageParts = cleanFrames.map((b64) => ({
    inlineData: {
      mimeType: 'image/jpeg',
      data: b64,
    },
  }));

  const json = await callGeminiWithFallback(apiKey, {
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
    throw new Error('Could not extract style from reference video frames');
  }
  return parseExtractedStyleJson(parseGeminiJson(text), 'keyframes');
}
