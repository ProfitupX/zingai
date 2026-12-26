import React from 'react';
import { Composition } from 'remotion';
import { DEFAULT_PROMO_PROJECT } from '../types/promo';
import { DEFAULT_STYLE_DNA, ReelProject } from '../types/timeline';
import { PromoReelComposition, PromoReelCompositionProps } from './PromoReelComposition';
import { ReelComposition, ReelCompositionProps } from './ReelComposition';
import { ZingLogoMotionComposition, ZingLogoMotionProps } from './ZingLogoMotionComposition';

const DEFAULT_PROJECT: ReelProject = {
  id: 'demo',
  title: 'Editorial Reference Reel',
  videoUrl: '',
  sourceVideoPath: '',
  fps: 30,
  width: 1080,
  height: 1920,
  durationSec: 4,
  sourceDurationSec: 4,
  languageId: 'tanglish',
  captionMode: 'spoken_romanized',
  style: DEFAULT_STYLE_DNA,
  segments: [
    {
      id: 'seg_1',
      type: 'motion_highlight',
      startSec: 0,
      endSec: 4,
      sourceStartSec: 0,
      sourceEndSec: 4,
      transitionIn: 'light_sweep',
      words: [],
      runtimeMotion: {
        mode: 'fullscreen',
        label: 'Runtime Motion Highlight',
        bgColor: '#F7F1EB',
        css: `
          @keyframes popIn { 0% { opacity: 0; transform: scale(0.8); } 100% { opacity: 1; transform: scale(1); } }
          @keyframes draw { 0% { stroke-dashoffset: 400; } 100% { stroke-dashoffset: 0; } }
          .card { display:flex; flex-direction:column; align-items:center; gap:28px; animation: popIn 0.6s cubic-bezier(0.2,0.8,0.2,1) both; }
          .title { font-family:'Montserrat',sans-serif; font-weight:900; font-size:74px; color:#121114; letter-spacing:-0.04em; text-align:center; }
          .accent { font-family:'Playfair Display',serif; font-style:italic; color:#6B2CF5; }
          .ring { stroke-dasharray:400; animation: draw 1.1s ease-out forwards; }
        `,
        html: `
          <div class="card">
            <svg width="200" height="200" viewBox="0 0 200 200">
              <circle class="ring" cx="100" cy="100" r="72" fill="none" stroke="#6B2CF5" stroke-width="10"/>
              <path class="ring" d="M70 102 L92 124 L134 78" fill="none" stroke="#121114" stroke-width="11" stroke-linecap="round"/>
            </svg>
            <div class="title">RUNTIME <span class="accent">Motion</span></div>
          </div>
        `,
      },
    },
  ],
};

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="ReelComposition"
        component={ReelComposition as unknown as React.FC<Record<string, unknown>>}
        durationInFrames={120}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={
          {
            project: DEFAULT_PROJECT,
            showSafeZone: false,
          } satisfies ReelCompositionProps
        }
        calculateMetadata={({ props }) => {
          const typed = props as unknown as ReelCompositionProps;
          const proj = typed?.project || DEFAULT_PROJECT;
          const fps = proj.fps || 30;
          const durationInFrames = Math.max(30, Math.round((proj.durationSec || 4) * fps));
          return {
            durationInFrames,
            fps,
            width: proj.width || 1080,
            height: proj.height || 1920,
          };
        }}
      />

      <Composition
        id="PromoReelComposition"
        component={PromoReelComposition as unknown as React.FC<Record<string, unknown>>}
        durationInFrames={300}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={
          {
            promo: DEFAULT_PROMO_PROJECT,
          } satisfies PromoReelCompositionProps
        }
        calculateMetadata={({ props }) => {
          const typed = props as unknown as PromoReelCompositionProps;
          const promo = typed?.promo || DEFAULT_PROMO_PROJECT;
          const fps = promo.fps || 30;
          const durationInFrames = Math.max(60, Math.round((promo.durationSec || 10) * fps));
          return {
            durationInFrames,
            fps,
            width: 1080,
            height: 1920,
          };
        }}
      />

      <Composition
        id="ZingLogoMotion"
        component={ZingLogoMotionComposition as unknown as React.FC<Record<string, unknown>>}
        durationInFrames={105}
        fps={30}
        width={1080}
        height={1080}
        defaultProps={
          {
            variant: 'dark',
            subtitle: 'AI REELS STUDIO',
          } satisfies ZingLogoMotionProps
        }
      />
    </>
  );
};
