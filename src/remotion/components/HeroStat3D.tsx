import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { StyleConfig } from '../../types/timeline';

interface HeroStat3DProps {
  topLabel?: string;
  heroStat: string;
  bottomLabel?: string;
  style: StyleConfig;
}

export const HeroStat3D: React.FC<HeroStat3DProps> = ({
  topLabel,
  heroStat,
  bottomLabel,
  style,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const pop = spring({
    frame,
    fps,
    config: { damping: 13, stiffness: 190, mass: 0.8 },
  });

  const labelSpring = spring({
    frame: Math.max(0, frame - 5),
    fps,
    config: { damping: 16, stiffness: 140 },
  });

  const statScale = interpolate(pop, [0, 1], [0.72, 1]);
  const statOpacity = interpolate(pop, [0, 0.4], [0, 1], { extrapolateRight: 'clamp' });

  // Lens glint sweep
  const glintOpacity = interpolate(frame, [8, 14, 24], [0, 0.95, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const glintScale = interpolate(frame, [8, 14, 24], [0.4, 1.15, 0.5], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const statFontSize =
    heroStat.length <= 3 ? 235 : heroStat.length <= 5 ? 190 : 145;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
      }}
    >
      {topLabel && (
        <div
          style={{
            fontFamily: "'Inter', 'Poppins', sans-serif",
            fontWeight: 500,
            fontSize: '44px',
            color: '#141414',
            letterSpacing: '-0.02em',
            marginBottom: '-12px',
            opacity: labelSpring,
            transform: `translateY(${interpolate(labelSpring, [0, 1], [16, 0])}px)`,
          }}
        >
          {topLabel}
        </div>
      )}

      {/* 3D Extruded Deep Crimson Stat */}
      <div
        style={{
          position: 'relative',
          transform: `scale(${statScale})`,
          opacity: statOpacity,
          display: 'inline-block',
        }}
      >
        {/* 3D Extrusion / Cast Shadow Backplate */}
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            fontFamily: "'Montserrat', 'Inter', sans-serif",
            fontWeight: 900,
            fontSize: `${statFontSize}px`,
            lineHeight: 0.95,
            letterSpacing: '-0.04em',
            color: '#6B0508',
            transform: 'translate(6px, 8px)',
            textShadow: `
              1px 1px 0 #7E070B,
              2px 2px 0 #7E070B,
              3px 3px 0 #6B0508,
              4px 4px 0 #570406,
              14px 26px 32px rgba(0, 0, 0, 0.28)
            `,
            userSelect: 'none',
          }}
        >
          {heroStat}
        </span>

        {/* Front Gradient Face */}
        <span
          style={{
            position: 'relative',
            display: 'block',
            fontFamily: "'Montserrat', 'Inter', sans-serif",
            fontWeight: 900,
            fontSize: `${statFontSize}px`,
            lineHeight: 0.95,
            letterSpacing: '-0.04em',
            background: `linear-gradient(175deg, ${style.accentRed} 0%, ${style.primaryCrimson} 45%, ${style.deepStatRed} 100%)`,
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            filter: 'drop-shadow(0px 2px 2px rgba(255,255,255,0.2))',
          }}
        >
          {heroStat}
        </span>

        {/* Subtle Cyan/White Specular Glint on top-right edge */}
        <div
          style={{
            position: 'absolute',
            top: '6%',
            right: '-6%',
            width: '90px',
            height: '90px',
            opacity: glintOpacity,
            transform: `scale(${glintScale})`,
            pointerEvents: 'none',
            background:
              'radial-gradient(circle, rgba(255,255,255,0.95) 0%, rgba(165,243,252,0.55) 30%, transparent 70%)',
          }}
        />
      </div>

      {bottomLabel && (
        <div
          style={{
            fontFamily: "'Inter', 'Poppins', sans-serif",
            fontWeight: 500,
            fontSize: '44px',
            color: '#141414',
            letterSpacing: '-0.02em',
            marginTop: '4px',
            opacity: labelSpring,
            transform: `translateY(${interpolate(labelSpring, [0, 1], [-12, 0])}px)`,
            textAlign: 'center',
          }}
        >
          {bottomLabel}
        </div>
      )}
    </div>
  );
};
