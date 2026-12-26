import { StyleDNA, VisualTemplateId } from './timeline.js';

export interface WorldwideEditingPreset {
  id: string;
  name: string;
  regionTag: string;
  badge: string;
  summary: string;
  accentColor: string;
  bgColor: string;
  sampleVideoUrl?: string;
  preferredTemplates: VisualTemplateId[];
  /** Applied as base StyleDNA; for 'auto_ai_best', AI refines colors/pacing per video */
  stylePatch: Partial<StyleDNA>;
}

export const WORLDWIDE_EDITING_PRESETS: WorldwideEditingPreset[] = [
  {
    id: 'auto_ai_best',
    name: 'AI Auto-Match Style',
    regionTag: 'Smart Auto',
    badge: 'Auto',
    summary:
      'Matches the best Look pace, AI motion graphics + images, mixed captions & soundtrack to your topic automatically.',
    accentColor: '#BFFF0A',
    bgColor: '#5546FF',
    preferredTemplates: ['photo_spotlight', 'progress_checklist'],
    stylePatch: {
      presetName: 'AI Auto-Match Editorial',
      layoutMode: 'split_pip_bottom',
      captionFontPair: 'editorial_bold',
      captionAnimation: 'spring_pop',
      wordsPerBeat: 2,
      captionCase: 'natural',
      captionYPct: 62,
      primaryAccent: '#5546FF',
      secondaryAccent: '#FF7BCA',
      highlightTextColor: '#FFFFFF',
      highlightFrequency: 'balanced',
      preferredTransition: 'light_sweep',
      bgmEnabled: true,
      sfxEnabled: true,
    },
  },
  {
    id: 'sample_1_cream_split',
    name: 'Look 1 • Cream Split PiP',
    regionTag: 'Split Screen',
    badge: 'Split PiP',
    sampleVideoUrl: '/samples/sample-1.mp4',
    summary:
      'Warm cream #EFECE6 top stage (AI motion graphics + blended photos) + rounded bottom speaker PiP & crisp mixed captions.',
    accentColor: '#E55B3C',
    bgColor: '#EFECE6',
    preferredTemplates: ['photo_spotlight', 'progress_checklist'],
    stylePatch: {
      presetName: 'Cream Split PiP',
      layoutMode: 'split_pip_bottom',
      captionFontPair: 'luxury_serif',
      captionAnimation: 'slide_up',
      wordsPerBeat: 3,
      captionCase: 'natural',
      captionFontSizePx: 56,
      captionYPct: 62,
      captionTextColor: '#FFFFFF',
      primaryAccent: '#E55B3C',
      secondaryAccent: '#5546FF',
      highlightTextColor: '#FFFFFF',
      cardBgColor: '#EFECE6',
      cardTextColor: '#121114',
      highlightFrequency: 'balanced',
      avgShotLengthSec: 2.3,
      zoomIntensity: 1.04,
      preferredTransition: 'none',
      bgmEnabled: true,
      sfxEnabled: true,
    },
  },
  {
    id: 'sample_2_minimal_talk',
    name: 'Look 2 • Luxury Talk Flow',
    regionTag: 'Full Speaker',
    badge: 'Clean Talk',
    sampleVideoUrl: '/samples/sample-2.mp4',
    summary:
      'Speaker front-and-center with bold Sans + Playfair Italic white captions and AI kinetic visual cards + topic photos.',
    accentColor: '#7FE3FF',
    bgColor: '#17143A',
    preferredTemplates: ['photo_spotlight', 'minimal_typographic_cut'],
    stylePatch: {
      presetName: 'Luxury Talk Flow',
      layoutMode: 'fullscreen_aroll',
      captionFontPair: 'luxury_serif',
      captionAnimation: 'blur_reveal',
      wordsPerBeat: 3,
      captionCase: 'natural',
      captionFontSizePx: 54,
      captionYPct: 64,
      captionTextColor: '#FFFFFF',
      primaryAccent: '#5546FF',
      secondaryAccent: '#FF7BCA',
      highlightTextColor: '#FFFFFF',
      cardBgColor: '#17143A',
      cardTextColor: '#FFFFFF',
      highlightFrequency: 'balanced',
      avgShotLengthSec: 2.8,
      zoomIntensity: 1.03,
      preferredTransition: 'none',
      bgmEnabled: true,
      sfxEnabled: true,
    },
  },
];
