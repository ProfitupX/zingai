import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { StyleConfig } from '../../types/timeline';

interface RedBarRevealProps {
  text: string;
  style: StyleConfig;
  delayFrames?: number;
  fontSize?: number;
}

export const RedBarReveal: React.FC<RedBarRevealProps> = ({
  text,
  style,
  delayFrames = 3,
  fontSize = 72,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const progress = spring({
    frame: Math.max(0, frame - delayFrames),
    fps,
    config: {
      damping: 16,
      stiffness: 180,
      mass: 0.75,
    },
  });

  const clipRight = interpolate(progress, [0, 1], [100, 0]);
  const translateY = interpolate(progress, [0, 1], [14, 0]);
  const textOpacity = interpolate(progress, [0.15, 0.85], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Scale font slightly down if text is long so it never overflows 1080px width
  const adjustedSize =
    text.length > 18 ? Math.round(fontSize * 0.76) : text.length > 12 ? Math.round(fontSize * 0.88) : fontSize;

  return (
    <div
      style={{
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '12px 34px',
        transform: `translateY(${translateY}px)`,
        clipPath: `inset(-40px ${clipRight}% -60px -40px)`,
        background: `linear-gradient(180deg, ${style.accentRed} 0%, ${style.primaryCrimson} 100%)`,
        boxShadow:
          '0 26px 40px -10px rgba(0, 0, 0, 0.34), 0 10px 18px -4px rgba(158, 11, 15, 0.38)',
        borderRadius: '4px',
        maxWidth: '920px',
      }}
    >
      <span
        style={{
          fontFamily: "'Montserrat', 'Inter', sans-serif",
          fontWeight: 900,
          fontSize: `${adjustedSize}px`,
          lineHeight: 1.05,
          letterSpacing: '-0.03em',
          color: '#FFFFFF',
          textAlign: 'center',
          opacity: textOpacity,
          textShadow: '0 3px 10px rgba(0,0,0,0.22)',
          whiteSpace: 'nowrap',
        }}
      >
        {text}
      </span>
    </div>
  );
};
