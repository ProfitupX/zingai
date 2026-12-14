import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { StyleConfig } from '../../types/timeline';

interface WhiteCardCanvasProps {
  style: StyleConfig;
  showGrid?: boolean;
  children: React.ReactNode;
}

export const WhiteCardCanvas: React.FC<WhiteCardCanvasProps> = ({
  style,
  showGrid = true,
  children,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();

  // Gentle studio light drift across the white paper canvas
  const lightShift = interpolate(frame, [0, Math.max(durationInFrames, 30)], [-6, 8], {
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: style.whiteCardBg,
        overflow: 'hidden',
      }}
    >
      {/* Diagonal studio shadow / soft light beam gradient */}
      <AbsoluteFill
        style={{
          background: `linear-gradient(128deg,
            rgba(0,0,0,0.08) 0%,
            rgba(255,255,255,0.55) ${28 + lightShift}%,
            rgba(0,0,0,0.09) ${52 + lightShift}%,
            rgba(255,255,255,0.6) ${75 + lightShift}%,
            rgba(0,0,0,0.06) 100%)`,
        }}
      />

      {/* Subtle 1px Grid Overlay (#DCDCDC at 35% opacity) with soft radial mask */}
      {showGrid && (
        <AbsoluteFill
          style={{
            opacity: style.gridOpacity,
            backgroundImage: `
              linear-gradient(to right, ${style.gridColor} 1.5px, transparent 1.5px),
              linear-gradient(to bottom, ${style.gridColor} 1.5px, transparent 1.5px)
            `,
            backgroundSize: '76px 76px',
            backgroundPosition: 'center center',
            WebkitMaskImage:
              'radial-gradient(circle at 50% 48%, rgba(0,0,0,1) 25%, rgba(0,0,0,0.15) 75%, rgba(0,0,0,0) 100%)',
            maskImage:
              'radial-gradient(circle at 50% 48%, rgba(0,0,0,1) 25%, rgba(0,0,0,0.15) 75%, rgba(0,0,0,0) 100%)',
          }}
        />
      )}

      {/* Subtle paper grain vignette */}
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(circle at 50% 50%, transparent 52%, rgba(0,0,0,0.06) 100%)',
          pointerEvents: 'none',
        }}
      />

      {/* Centered Card Content */}
      <AbsoluteFill
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '0 84px',
        }}
      >
        {children}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
