export type PromoThemeId = 'varen_lavender' | 'varen_electric' | 'varen_ink_neon';

export type PromoLayoutId = 'layered_duet' | 'side_by_side' | 'before_to_after_wipe';

export interface PromoProject {
  id: string;
  title: string;
  beforeVideoUrl: string;
  afterVideoUrl: string;
  beforeSourcePath?: string;
  afterSourcePath?: string;
  durationSec: number;
  fps: number;
  themeId: PromoThemeId;
  layoutId: PromoLayoutId;
  topHookText: string;
  beforeLabel: string;
  afterLabel: string;
  watermarkBrand: string;
  watermarkHandle: string;
  ctaTagline: string;
  showCornerWatermark: boolean;
}

export const DEFAULT_PROMO_PROJECT: PromoProject = {
  id: 'promo-demo',
  title: 'ZingAI Before vs After Reel',
  beforeVideoUrl: '',
  afterVideoUrl: '',
  durationSec: 10,
  fps: 30,
  themeId: 'varen_lavender',
  layoutId: 'layered_duet',
  topHookText: 'RAW CAMERA TAKE → VIRAL REEL',
  beforeLabel: 'Before',
  afterLabel: 'After',
  watermarkBrand: 'ZingAI',
  watermarkHandle: '@zingai.app',
  ctaTagline: 'Auto Cut • Captions • AI Vector Motion',
  showCornerWatermark: true,
};
