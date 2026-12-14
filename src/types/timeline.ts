export type WordStyle =
  | 'regular'
  | 'bold'
  | 'red_box'
  | 'script'
  | 'bold_underline';

export interface CaptionWord {
  id: string;
  text: string;
  startSec: number;
  endSec: number;
  style: WordStyle;
  /** Groups words into a clean 2-4 word visual phrase beat */
  lineBreakAfter?: boolean;
}

export type CardVariant =
  | 'red_bar_card'
  | 'stat_3d_card'
  | 'icon_card'
  | 'editorial_mix';

export type CardIconType =
  | 'document_search'
  | 'rocket'
  | 'sparkles'
  | 'mic'
  | 'clock'
  | 'trending_up'
  | 'lightbulb'
  | 'fire';

export type TransitionType = 'none' | 'light_sweep' | 'whip_zoom' | 'flash_cut';

export type SfxType = 'none' | 'whoosh' | 'pop' | 'shutter' | 'whoosh_pop';

export interface WhiteCardData {
  variant: CardVariant;
  showGrid: boolean;
  /** Small dark label above hero/bar (e.g., "So as we are", "cross", "who are") */
  topText?: string;
  /** Cursive/script accent word before or above bar (e.g., "rewrite") */
  scriptText?: string;
  /** Main bold word(s) inside the 3D crimson bar (e.g., "growing &", "simple way") */
  highlightText: string;
  /** Big 3D gradient stat number/text for stat_3d_card (e.g., "10K", "₹50K") */
  heroStat?: string;
  /** Supporting line below highlight/stat (e.g., "followers mark,", "I was stuck in") */
  bottomText?: string;
  /** Icon type for icon_card variant */
  icon?: CardIconType;
}

export type SegmentType = 'a_roll' | 'white_card';

export interface TimelineSegment {
  id: string;
  type: SegmentType;
  /** Timeline placement in the final edited Reel (seconds) */
  startSec: number;
  endSec: number;
  /** Corresponding source video timestamp range (seconds) */
  sourceStartSec: number;
  sourceEndSec: number;
  /** Subtle retention zoom on A-roll */
  zoomFrom?: number;
  zoomTo?: number;
  transitionIn: TransitionType;
  sfxIn: SfxType;
  /** Tanglish caption words spoken during this segment */
  words: CaptionWord[];
  /** Present when type === 'white_card' */
  cardData?: WhiteCardData;
}

export interface StyleConfig {
  primaryCrimson: string;
  accentRed: string;
  deepStatRed: string;
  whiteCardBg: string;
  gridColor: string;
  gridOpacity: number;
  captionYPercent: number; // ~62% vertical position
  bgmEnabled: boolean;
  bgmVolume: number;
  sfxEnabled: boolean;
  sfxVolume: number;
}

export type CaptionMode = 'tanglish_spoken' | 'english_to_tanglish';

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
  captionMode: CaptionMode;
  style: StyleConfig;
  segments: TimelineSegment[];
}

export const DEFAULT_STYLE_CONFIG: StyleConfig = {
  primaryCrimson: '#D91414',
  accentRed: '#E11D25',
  deepStatRed: '#9E0B0F',
  whiteCardBg: '#F4F4F4',
  gridColor: '#DCDCDC',
  gridOpacity: 0.35,
  captionYPercent: 62,
  bgmEnabled: true,
  bgmVolume: 0.12,
  sfxEnabled: true,
  sfxVolume: 0.55,
};
