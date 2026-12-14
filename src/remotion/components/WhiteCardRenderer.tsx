import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { StyleConfig, WhiteCardData } from '../../types/timeline';
import { HeroStat3D } from './HeroStat3D';
import { IconFeature } from './IconFeatureCard';
import { RedBarReveal } from './RedBarReveal';
import { WhiteCardCanvas } from './WhiteCardCanvas';

interface WhiteCardRendererProps {
  card: WhiteCardData;
  style: StyleConfig;
}

export const WhiteCardRenderer: React.FC<WhiteCardRendererProps> = ({ card, style }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const textIn = spring({
    frame,
    fps,
    config: { damping: 16, stiffness: 160 },
  });

  const bottomIn = spring({
    frame: Math.max(0, frame - 6),
    fps,
    config: { damping: 16, stiffness: 150 },
  });

  if (card.variant === 'stat_3d_card') {
    return (
      <WhiteCardCanvas style={style} showGrid={card.showGrid}>
        <HeroStat3D
          topLabel={card.topText}
          heroStat={card.heroStat || card.highlightText || '10K'}
          bottomLabel={card.bottomText}
          style={style}
        />
      </WhiteCardCanvas>
    );
  }

  if (card.variant === 'icon_card') {
    return (
      <WhiteCardCanvas style={style} showGrid={card.showGrid}>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '14px',
          }}
        >
          <IconFeature icon={card.icon} />
          <RedBarReveal text={card.highlightText} style={style} delayFrames={4} fontSize={74} />
          {card.bottomText && (
            <div
              style={{
                fontFamily: "'Inter', 'Poppins', sans-serif",
                fontWeight: 500,
                fontSize: '48px',
                color: '#141414',
                letterSpacing: '-0.02em',
                marginTop: '6px',
                opacity: bottomIn,
                transform: `translateY(${interpolate(bottomIn, [0, 1], [16, 0])}px)`,
                textAlign: 'center',
              }}
            >
              {card.bottomText}
            </div>
          )}
        </div>
      </WhiteCardCanvas>
    );
  }

  if (card.variant === 'editorial_mix') {
    return (
      <WhiteCardCanvas style={style} showGrid={card.showGrid}>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '14px',
          }}
        >
          {card.scriptText && (
            <div
              style={{
                fontFamily: "'Caveat', 'Dancing Script', cursive",
                fontWeight: 700,
                fontSize: '78px',
                lineHeight: 0.9,
                color: '#141414',
                transform: `rotate(-3deg) translateY(${interpolate(textIn, [0, 1], [14, 0])}px)`,
                opacity: textIn,
              }}
            >
              {card.scriptText}
            </div>
          )}
          {card.topText && (
            <div
              style={{
                fontFamily: "'Inter', 'Poppins', sans-serif",
                fontWeight: 500,
                fontSize: '46px',
                color: '#141414',
                letterSpacing: '-0.02em',
                opacity: textIn,
                transform: `translateY(${interpolate(textIn, [0, 1], [12, 0])}px)`,
                textAlign: 'center',
              }}
            >
              {card.topText}
            </div>
          )}
          <RedBarReveal text={card.highlightText} style={style} delayFrames={5} fontSize={72} />
          {card.bottomText && (
            <div
              style={{
                fontFamily: "'Inter', 'Poppins', sans-serif",
                fontWeight: 500,
                fontSize: '46px',
                color: '#141414',
                letterSpacing: '-0.02em',
                marginTop: '4px',
                opacity: bottomIn,
                transform: `translateY(${interpolate(bottomIn, [0, 1], [12, 0])}px)`,
                textAlign: 'center',
              }}
            >
              {card.bottomText}
            </div>
          )}
        </div>
      </WhiteCardCanvas>
    );
  }

  // Default: 'red_bar_card' (like "So as we are / [growing &]" or "who are / founders, / [content creators]")
  return (
    <WhiteCardCanvas style={style} showGrid={card.showGrid}>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '16px',
        }}
      >
        {card.topText && (
          <div
            style={{
              fontFamily: "'Inter', 'Poppins', sans-serif",
              fontWeight: 500,
              fontSize: '48px',
              color: '#141414',
              letterSpacing: '-0.02em',
              opacity: textIn,
              transform: `translateY(${interpolate(textIn, [0, 1], [16, 0])}px)`,
              textAlign: 'center',
            }}
          >
            {card.topText}
          </div>
        )}
        <RedBarReveal text={card.highlightText} style={style} delayFrames={3} fontSize={72} />
        {card.bottomText && (
          <div
            style={{
              fontFamily: "'Inter', 'Poppins', sans-serif",
              fontWeight: 500,
              fontSize: '46px',
              color: '#141414',
              letterSpacing: '-0.02em',
              marginTop: '6px',
              opacity: bottomIn,
              transform: `translateY(${interpolate(bottomIn, [0, 1], [14, 0])}px)`,
              textAlign: 'center',
            }}
          >
            {card.bottomText}
          </div>
        )}
      </div>
    </WhiteCardCanvas>
  );
};
