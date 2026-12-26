import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { TransitionType } from '../../types/timeline';

interface LightSweepTransitionProps {
  type: TransitionType;
  accentColor?: string;
}

export const LightSweepTransition: React.FC<LightSweepTransitionProps> = ({
  type,
  accentColor = '#6B2CF5',
}) => {
  const frame = useCurrentFrame();

  if (type === 'none') return null;

  if (type === 'slide_up_card') {
    if (frame > 9) return null;
    const yPct = interpolate(frame, [0, 9], [0, -105], { extrapolateRight: 'clamp' });
    return (
      <AbsoluteFill
        style={{
          backgroundColor: accentColor,
          transform: `translateY(${yPct}%)`,
          pointerEvents: 'none',
          zIndex: 40,
        }}
      />
    );
  }

  if (type === 'zoom_burst') {
    if (frame > 8) return null;
    const scale = interpolate(frame, [0, 8], [0.2, 2.2], { extrapolateRight: 'clamp' });
    const opacity = interpolate(frame, [0, 2, 8], [0.95, 0.55, 0], {
      extrapolateRight: 'clamp',
    });
    return (
      <AbsoluteFill
        style={{
          background: `radial-gradient(circle, #FFFFFF 0%, ${accentColor}88 45%, transparent 72%)`,
          transform: `scale(${scale})`,
          opacity,
          pointerEvents: 'none',
          zIndex: 40,
        }}
      />
    );
  }

  if (type === 'glitch_cut') {
    if (frame > 6) return null;
    const shift = frame % 2 === 0 ? 22 : -18;
    const opacity = interpolate(frame, [0, 6], [0.85, 0], { extrapolateRight: 'clamp' });
    return (
      <AbsoluteFill style={{ pointerEvents: 'none', opacity, zIndex: 40 }}>
        <div
          style={{
            position: 'absolute',
            top: '18%',
            left: 0,
            right: 0,
            height: '120px',
            backgroundColor: '#D4F458',
            transform: `translateX(${shift}px)`,
            mixBlendMode: 'screen',
          }}
        />
        <div
          style={{
            position: 'absolute',
            top: '56%',
            left: 0,
            right: 0,
            height: '90px',
            backgroundColor: '#FA4CA5',
            transform: `translateX(${-shift * 1.4}px)`,
            mixBlendMode: 'screen',
          }}
        />
      </AbsoluteFill>
    );
  }

  if (type === 'accent_wipe') {
    const progress = interpolate(frame, [0, 10], [0, 1], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });
    if (frame > 11) return null;
    const xPos = interpolate(progress, [0, 0.45, 1], [-120, 0, 130]);
    return (
      <AbsoluteFill style={{ pointerEvents: 'none', overflow: 'hidden', zIndex: 40 }}>
        <div
          style={{
            position: 'absolute',
            inset: '-10%',
            background: `linear-gradient(110deg, transparent 0%, ${accentColor} 18%, ${accentColor} 82%, rgba(255,255,255,0.9) 95%, transparent 100%)`,
            transform: `translateX(${xPos}%) skewX(-12deg)`,
            boxShadow: `0 0 60px ${accentColor}`,
          }}
        />
      </AbsoluteFill>
    );
  }

  if (type === 'flash_cut') {
    if (frame > 7) return null;
    const opacity = interpolate(frame, [0, 2, 7], [0.9, 0.45, 0], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });
    return (
      <AbsoluteFill
        style={{
          backgroundColor: '#FFFFFF',
          opacity,
          pointerEvents: 'none',
          zIndex: 40,
        }}
      />
    );
  }

  if (type === 'whip_zoom') {
    if (frame > 8) return null;
    const opacity = interpolate(frame, [0, 3, 8], [0.45, 0.2, 0], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });
    const ringScale = interpolate(frame, [0, 8], [0.8, 1.38], {
      extrapolateRight: 'clamp',
    });
    return (
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(circle, rgba(255,255,255,0.75) 0%, rgba(244,244,244,0.22) 55%, transparent 100%)',
          opacity,
          transform: `scale(${ringScale})`,
          pointerEvents: 'none',
          zIndex: 40,
        }}
      />
    );
  }

  if (frame > 9) return null;
  const progress = interpolate(frame, [0, 8], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const sweepX = interpolate(progress, [0, 1], [-120, 150]);
  const overlayOpacity = interpolate(frame, [0, 2, 8], [0.58, 0.34, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill style={{ pointerEvents: 'none', overflow: 'hidden', zIndex: 40 }}>
      <AbsoluteFill
        style={{
          backgroundColor: '#FFFFFF',
          opacity: overlayOpacity * 0.2,
        }}
      />
      <div
        style={{
          position: 'absolute',
          inset: '-30%',
          background:
            'linear-gradient(115deg, transparent 22%, rgba(255,255,255,0.85) 50%, transparent 78%)',
          transform: `translateX(${sweepX}%) skewX(-18deg)`,
          opacity: overlayOpacity,
        }}
      />
    </AbsoluteFill>
  );
};
