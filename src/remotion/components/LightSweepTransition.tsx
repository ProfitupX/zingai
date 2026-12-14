import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { TransitionType } from '../../types/timeline';

interface LightSweepTransitionProps {
  type: TransitionType;
}

export const LightSweepTransition: React.FC<LightSweepTransitionProps> = ({ type }) => {
  const frame = useCurrentFrame();

  if (type === 'none') return null;

  if (type === 'flash_cut') {
    const opacity = interpolate(frame, [0, 2, 6], [0.85, 0.45, 0], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });
    return (
      <AbsoluteFill
        style={{
          backgroundColor: '#FFFFFF',
          opacity,
          pointerEvents: 'none',
        }}
      />
    );
  }

  if (type === 'whip_zoom') {
    const opacity = interpolate(frame, [0, 3, 8], [0.7, 0.3, 0], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });
    const blur = interpolate(frame, [0, 7], [14, 0], {
      extrapolateRight: 'clamp',
    });
    return (
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(circle, rgba(255,255,255,0.85) 0%, rgba(244,244,244,0.35) 60%, transparent 100%)',
          opacity,
          backdropFilter: `blur(${blur}px)`,
          pointerEvents: 'none',
        }}
      />
    );
  }

  // Default: 'light_sweep' (signature diagonal white motion-blur flash from sample.mp4)
  const progress = interpolate(frame, [0, 8], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const sweepX = interpolate(progress, [0, 1], [-120, 150]);
  const overlayOpacity = interpolate(frame, [0, 2, 8], [0.92, 0.6, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill style={{ pointerEvents: 'none', overflow: 'hidden' }}>
      <AbsoluteFill
        style={{
          backgroundColor: '#FFFFFF',
          opacity: overlayOpacity * 0.55,
        }}
      />
      <div
        style={{
          position: 'absolute',
          inset: '-30%',
          background:
            'linear-gradient(115deg, transparent 25%, rgba(255,255,255,0.95) 50%, transparent 75%)',
          transform: `translateX(${sweepX}%) skewX(-18deg)`,
          opacity: overlayOpacity,
        }}
      />
    </AbsoluteFill>
  );
};
