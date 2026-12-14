import React from 'react';
import { Composition } from 'remotion';
import { DEFAULT_STYLE_CONFIG, ReelProject } from '../types/timeline';
import { ReelComposition, ReelCompositionProps } from './ReelComposition';

const DEFAULT_PROJECT: ReelProject = {
  id: 'demo',
  title: 'Editorial Tanglish Reel',
  videoUrl: '',
  sourceVideoPath: '',
  fps: 30,
  width: 1080,
  height: 1920,
  durationSec: 6,
  sourceDurationSec: 6,
  captionMode: 'tanglish_spoken',
  style: DEFAULT_STYLE_CONFIG,
  segments: [
    {
      id: 'seg_1',
      type: 'white_card',
      startSec: 0,
      endSec: 3,
      sourceStartSec: 0,
      sourceEndSec: 3,
      transitionIn: 'light_sweep',
      sfxIn: 'whoosh_pop',
      words: [],
      cardData: {
        variant: 'stat_3d_card',
        showGrid: true,
        topText: 'namma ippo',
        heroStat: '10K',
        highlightText: '10K',
        bottomText: 'followers cross pannitom!',
      },
    },
    {
      id: 'seg_2',
      type: 'white_card',
      startSec: 3,
      endSec: 6,
      sourceStartSec: 3,
      sourceEndSec: 6,
      transitionIn: 'light_sweep',
      sfxIn: 'pop',
      words: [],
      cardData: {
        variant: 'editorial_mix',
        showGrid: false,
        scriptText: 'rewrite',
        topText: 'pannalam in a',
        highlightText: 'simple way',
        bottomText: 'that actually works!',
      },
    },
  ],
};

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="ReelComposition"
      component={ReelComposition as unknown as React.FC<Record<string, unknown>>}
      durationInFrames={180}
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
        const durationInFrames = Math.max(30, Math.round((proj.durationSec || 6) * fps));
        return {
          durationInFrames,
          fps,
          width: proj.width || 1080,
          height: proj.height || 1920,
        };
      }}
    />
  );
};
