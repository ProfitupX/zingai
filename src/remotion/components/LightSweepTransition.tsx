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
    if (frame > 8) return null;
    const yPct = interpolate(frame, [0, 8], [0, -105], { extrapolateRight: 'clamp' });
    const opacity = interpolate(frame, [0, 8], [0.42, 0], { extrapolateRight: 'clamp' });
    return (
      <AbsoluteFill
        style={{
          backgroundColor: accentColor,
          opacity,
          transform: `translateY(${yPct}%)`,
          pointerEvents: 'none',
          zIndex: 40,
        }}
      />
    );
  }

  if (type === 'zoom_burst') {
    if (frame > 7) return null;
    const scale = interpolate(frame, [0, 7], [0.45, 2.0], { extrapolateRight: 'clamp' });
    const opacity = interpolate(frame, [0, 2, 7], [0.38, 0.22, 0], {
      extrapolateRight: 'clamp',
    });
    return (
      <AbsoluteFill
        style={{
          background: `radial-gradient(circle, rgba(255,255,255,0.85) 0%, ${accentColor}66 45%, transparent 72%)`,
          transform: `scale(${scale})`,
          opacity,
          pointerEvents: 'none',
          zIndex: 40,
        }}
      />
    );
  }

  if (type === 'glitch_cut') {
    if (frame > 5) return null;
    const shift = frame % 2 === 0 ? 18 : -14;
    const opacity = interpolate(frame, [0, 5], [0.38, 0], { extrapolateRight: 'clamp' });
    return (
      <AbsoluteFill style={{ pointerEvents: 'none', opacity, zIndex: 40 }}>
        <div
          style={{
            position: 'absolute',
            top: '22%',
            left: 0,
            right: 0,
            height: '64px',
            backgroundColor: '#D4F458',
            transform: `translateX(${shift}px)`,
            mixBlendMode: 'screen',
          }}
        />
        <div
          style={{
            position: 'absolute',
            top: '58%',
            left: 0,
            right: 0,
            height: '54px',
            backgroundColor: '#FA4CA5',
            transform: `translateX(${-shift * 1.4}px)`,
            mixBlendMode: 'screen',
          }}
        />
      </AbsoluteFill>
    );
  }

  if (type === 'accent_wipe') {
    const progress = interpolate(frame, [0, 9], [0, 1], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });
    if (frame > 10) return null;
    const xPos = interpolate(progress, [0, 0.45, 1], [-120, 0, 130]);
    return (
      <AbsoluteFill style={{ pointerEvents: 'none', overflow: 'hidden', opacity: 0.45, zIndex: 40 }}>
        <div
          style={{
            position: 'absolute',
            inset: '-10%',
            background: `linear-gradient(110deg, transparent 0%, ${accentColor}99 25%, ${accentColor}CC 75%, rgba(255,255,255,0.65) 92%, transparent 100%)`,
            transform: `translateX(${xPos}%) skewX(-12deg)`,
          }}
        />
      </AbsoluteFill>
    );
  }

  if (type === 'flash_cut') {
    if (frame > 6) return null;
    const opacity = interpolate(frame, [0, 2, 6], [0.28, 0.14, 0], {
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
    const t = Math.max(0, Math.min(1, frame / 8));
    const eased = 1 - Math.pow(1 - t, 3);
    const alpha = (1 - eased) * 0.34;
    const sweepX = -35 + eased * 145;
    return (
      <AbsoluteFill
        style={{
          pointerEvents: 'none',
          overflow: 'hidden',
          opacity: alpha,
          zIndex: 40,
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: '-25%',
            background: `linear-gradient(125deg, transparent 22%, rgba(255,255,255,0.72) 48%, ${accentColor}AA 56%, transparent 78%)`,
            transform: `translateX(${sweepX}%)`,
          }}
        />
      </AbsoluteFill>
    );
  }

  if (frame > 8) return null;
  const progress = interpolate(frame, [0, 7], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const sweepX = interpolate(progress, [0, 1], [-120, 150]);
  const overlayOpacity = interpolate(frame, [0, 2, 7], [0.28, 0.16, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill style={{ pointerEvents: 'none', overflow: 'hidden', zIndex: 40 }}>
      <AbsoluteFill
        style={{
          backgroundColor: '#FFFFFF',
          opacity: overlayOpacity * 0.12,
        }}
      />
      <div
        style={{
          position: 'absolute',
          inset: '-30%',
          background:
            'linear-gradient(115deg, transparent 28%, rgba(255,255,255,0.75) 50%, transparent 72%)',
          transform: `translateX(${sweepX}%) skewX(-18deg)`,
          opacity: overlayOpacity,
        }}
      />
    </AbsoluteFill>
  );
};
