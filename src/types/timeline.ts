export type WordStyle =
  | 'regular'
  | 'bold'
  | 'highlight_box'
  | 'lime_sticker'
  | 'pink_glow'
  | 'serif_italic'
  | 'script'
  | 'underline'
  | 'circle_sketch'
  | 'outline_stroke'
  | 'gradient_text'
  | 'mono_badge'
  | 'marker_highlight'
  | 'shadow_3d';

export type CaptionAnimationStyle =
  | 'spring_pop'
  | 'slide_up'
  | 'karaoke_glow'
  | 'bounce_drop'
  | 'blur_reveal'
  | 'type_snap'
  | 'wave_float'
  | 'rotate_tilt'
  | 'wipe_left'
  | 'slam_zoom';

export interface CaptionWord {
  id: string;
  text: string;
  startSec: number;
  endSec: number;
  style: WordStyle;
  lineBreakAfter?: boolean;
}

export type TransitionType =
  | 'none'
  | 'light_sweep'
  | 'whip_zoom'
  | 'flash_cut'
  | 'accent_wipe'
  | 'slide_up_card'
  | 'zoom_burst'
  | 'glitch_cut'
  | 'whip_pan_blur'
  | 'iris_wipe'
  | 'film_burn_sweep'
  | 'chromatic_shift'
  | 'shutter_blink';

export interface RuntimeTransitionSpec {
  kind: TransitionType;
  durationFrames: number;
  direction?: 'left' | 'right' | 'up' | 'down' | 'in' | 'out';
  primaryColor?: string;
  secondaryColor?: string;
  intensity?: number;
  blurPx?: number;
  chromaticOffsetPx?: number;
  label?: string;
}

export type ColorGradeProfile =
  | 'neutral'
  | 'warm_film'
  | 'teal_orange'
  | 'high_contrast'
  | 'moody_dark'
  | 'vibrant_pop'
  | 'neon_cyber';

export interface RuntimeVisualEffectSpec {
  colorGrade?: ColorGradeProfile;
  vignetteStrength?: number;
  brightness?: number;
  contrastBoost?: number;
  saturationBoost?: number;
  grainAmount?: number;
  edgeGlowColor?: string;
}

export interface OverlayTrackItem {
  id: string;
  kind: 'text' | 'sticker';
  text: string;
  startSec: number;
  endSec: number;
  xPct: number;
  yPct: number;
  fontSizePx: number;
  color: string;
  bgColor?: string;
  scale?: number;
  rotationDeg?: number;
}

export interface CustomSfxSpec {
  kind: 'noise_sweep' | 'tone_pop' | 'chime_chord' | 'sub_impact' | 'glitch_burst';
  startFreqHz: number;
  endFreqHz: number;
  durationMs: number;
  resonance?: number;
  harmonicDetune?: number;
  subImpact?: boolean;
}

export interface CustomBgmSpec {
  moodLabel: string;
  bpm: number;
  instrument: 'warm_rhodes' | 'pluck_marimba' | 'analog_pad' | 'piano_felt';
  drumStyle: 'soft_lofi' | 'minimal_click' | 'cinematic_boom' | 'none';
  brightness: number;
  chords: number[][];
  arpOffsets: number[];
}

export type VisualTemplateId =
  | 'photo_spotlight'
  | 'broll_footage'
  | 'collage_triptych'
  | 'grid_stat_card'
  | 'red_marker_statement'
  | 'progress_checklist'
  | 'split_comparison_vs'
  | 'minimal_typographic_cut';

export type AiMotionBgStyle = 'solid' | 'editorial_grid' | 'radial_glow' | 'gradient_mesh';
export type AiMotionEntrance = 'pop_spring' | 'slide_up' | 'zoom_reveal' | 'draw_in';
export type AiMotionVectorAnim =
  | 'draw_stroke'
  | 'float_y'
  | 'pulse_scale'
  | 'spin_slow'
  | 'grow_up'
  | 'pop_in';

export type AiMotionVectorSlot =
  | 'center_hero'
  | 'top_left_accent'
  | 'top_right_accent'
  | 'left_wing'
  | 'right_wing';

export interface AiMotionVectorLayer {
  kind:
    | 'svg_path'
    | 'chart_bars'
    | 'trend_line'
    | 'progress_ring'
    | 'spark_star'
    | 'orbit_ring'
    | 'arrow_pointer'
    | 'checklist_pills';
  /** Semantic stage region preventing coordinate collisions or clipping */
  slot?: AiMotionVectorSlot;
  /** Optional normalized coordinates (0..1) inside the visual stage */
  xPct?: number;
  yPct?: number;
  wPct?: number;
  hPct?: number;
  /** Valid SVG path string in a 0..100 x 0..100 local viewBox */
  pathD?: string;
  fillColor?: string;
  strokeColor?: string;
  strokeWidth?: number;
  anim?: AiMotionVectorAnim;
  delayMs?: number;
  bars?: Array<{ label: string; pct: number }>;
  ringPct?: number;
  centerLabel?: string;
  items?: string[];
}

export interface AiMotionScene {
  bgStyle: AiMotionBgStyle;
  bgColor: string;
  accentColor: string;
  secondaryAccent: string;
  entrance: AiMotionEntrance;
  headline: string;
  headlineStyle: 'sans_bold' | 'serif_italic' | 'red_marker' | 'pill_badge';
  subline?: string;
  kickerBadge?: string;
  photoLayout: 'floating_card' | 'tilted_badge' | 'framed_hero' | 'none';
  vectors: AiMotionVectorLayer[];
}

export interface RuntimeMotionCode {
  /** Split-PiP keeps speaker visible at bottom; fullscreen fills 9:16; overlay floats on top */
  mode: 'fullscreen' | 'split_pip' | 'overlay';
  label: string;
  bgColor: string;
  templateId?: VisualTemplateId;
  headline?: string;
  subline?: string;
  metricValue?: string;
  badgeText?: string;
  imageUrl?: string;
  secondaryImageUrl?: string;
  videoBrollUrl?: string;
  mediaQuery?: string;
  mediaType?: 'all' | 'photo' | 'illustration' | 'vector' | 'video';
  secondaryMediaQuery?: string;
  aiScene?: AiMotionScene;
  html?: string;
  css?: string;
}

export type SegmentType = 'a_roll' | 'motion_highlight';

export interface TimelineSegment {
  id: string;
  type: SegmentType;
  startSec: number;
  endSec: number;
  sourceStartSec: number;
  sourceEndSec: number;
  zoomFrom?: number;
  zoomTo?: number;
  panXFrom?: number;
  panXTo?: number;
  panYFrom?: number;
  panYTo?: number;
  rotateDegFrom?: number;
  rotateDegTo?: number;
  playbackRate?: number;
  volume?: number;
  muted?: boolean;
  flipH?: boolean;
  transitionIn: TransitionType;
  runtimeTransition?: RuntimeTransitionSpec;
  runtimeEffect?: RuntimeVisualEffectSpec;
  customSfxSpec?: CustomSfxSpec;
  customSfxUrl?: string;
  words: CaptionWord[];
  /** Optional segment-level caption animation override */
  captionAnimation?: CaptionAnimationStyle;
  runtimeMotion?: RuntimeMotionCode;
}

export interface ReferenceCloneConfig {
  enabled: boolean;
  allowedWordStyles: WordStyle[];
  strokeWidthPx?: number;
  strokeColor?: string;
  pillBorderRadiusPx?: number;
  fontWeight?: number;
  boxShadowCss?: string;
}

export type CaptionFontPair =
  | 'editorial_bold'
  | 'luxury_serif'
  | 'tech_grotesk'
  | 'cinema_contrast';

export type LayoutMode = 'fullscreen_aroll' | 'split_pip_bottom';

export interface StyleDNA {
  id: string;
  presetName: string;
  referenceSummary: string;
  layoutMode: LayoutMode;
  captionFontPair: CaptionFontPair;
  captionAnimation: CaptionAnimationStyle;
  captionXPct: number;
  captionYPct: number;
  captionAlign: 'left' | 'center' | 'right';
  wordsPerBeat: number;
  captionCase: 'natural' | 'uppercase' | 'lowercase';
  captionFontSizePx?: number;
  captionTextColor: string;
  primaryAccent: string;
  secondaryAccent?: string;
  highlightTextColor: string;
  cardBgColor: string;
  cardTextColor: string;
  avgShotLengthSec: number;
  zoomIntensity: number;
  highlightFrequency: 'none' | 'balanced' | 'high';
  preferredTransition: TransitionType;
  bgmEnabled: boolean;
  bgmVolume: number;
  sfxEnabled: boolean;
  sfxVolume: number;
  referenceBgmUrl?: string;
  bgmMoodHint?: string;
  sfxMoodHint?: string;
  cameraAnglesProfile?: string[];
  runtimeTransitionRecipe?: RuntimeTransitionSpec;
  runtimeEffectRecipe?: RuntimeVisualEffectSpec;
  referenceVisualMix?: 'motion_heavy' | 'image_heavy' | 'video_heavy' | 'balanced_mix';
  referenceClone?: ReferenceCloneConfig;
}

export type CaptionMode = 'spoken_romanized' | 'adapt_to_language';

export interface ReelProject {
  id: string;
  title: string;
  videoUrl: string;
  sourceVideoPath: string;
  fps: number;
  width: number;
  height: number;
  durationSec: number;
  sourceDurationSec: number;
  languageId: string;
  customLanguageName?: string;
  captionMode: CaptionMode;
  style: StyleDNA;
  rawMaterialsPlan?: string;
  editingStyleId?: string;
  paidUnlockToken?: string;
  customBgmSpec?: CustomBgmSpec;
  customBgmUrl?: string;
  segments: TimelineSegment[];
  overlayItems?: OverlayTrackItem[];
}

export const DEFAULT_STYLE_DNA: StyleDNA = {
  id: 'red_grid_editorial',
  presetName: 'Look 1 • Red Grid Editorial',
  referenceSummary: 'Crisp #F3F2EE paper-grid backdrop, #D90429 crimson highlight bars, Playfair + Montserrat mixed captions & dynamic Split PiP.',
  layoutMode: 'split_pip_bottom',
  captionFontPair: 'editorial_bold',
  captionAnimation: 'spring_pop',
  captionXPct: 50,
  captionYPct: 62,
  captionAlign: 'center',
  wordsPerBeat: 2,
  captionCase: 'natural',
  captionFontSizePx: 56,
  captionTextColor: '#FFFFFF',
  primaryAccent: '#D90429',
  secondaryAccent: '#BFFF0A',
  highlightTextColor: '#FFFFFF',
  cardBgColor: '#F3F2EE',
  cardTextColor: '#121114',
  avgShotLengthSec: 2.1,
  zoomIntensity: 1.08,
  highlightFrequency: 'balanced',
  preferredTransition: 'whip_pan_blur',
  bgmEnabled: true,
  bgmVolume: 0.1,
  sfxEnabled: true,
  sfxVolume: 0.42,
  bgmMoodHint: 'modern energetic electronic creator beat',
  sfxMoodHint: 'whoosh transition pop',
  cameraAnglesProfile: ['punch_center', 'pull_wide', 'pan_left_drift', 'pan_right_drift'],
  runtimeTransitionRecipe: {
    kind: 'whip_pan_blur',
    durationFrames: 6,
    direction: 'right',
    primaryColor: '#D90429',
    secondaryColor: '#BFFF0A',
    intensity: 0.5,
    blurPx: 12,
  },
  runtimeEffectRecipe: {
    colorGrade: 'neutral',
    vignetteStrength: 0.18,
    brightness: 1.0,
    contrastBoost: 1.06,
    saturationBoost: 1.08,
  },
  referenceVisualMix: 'balanced_mix',
};
