import React from 'react';
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { AI_SPARK_PATH, LUXURY_Z_PATH, PLAY_PRISM_PATH } from '../components/ZingLogoMark';

export interface ZingLogoMotionProps {
  variant?: 'dark' | 'electric';
  subtitle?: string;
}

/** Animated 1080x1080 Motion Graphics reveal for ZingAI boxless luxury emblem */
export const ZingLogoMotionComposition: React.FC<ZingLogoMotionProps> = ({
  variant = 'dark',
  subtitle = 'AI REELS STUDIO',
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const isElectric = variant === 'electric';
  const bgColor = isElectric ? '#5546FF' : '#131126';
  const gridStroke = isElectric ? 'rgba(255,255,255,0.16)' : 'rgba(127,227,255,0.10)';

  const emblemScale = spring({
    frame: Math.max(0, frame - 4),
    fps,
    config: { damping: 11, stiffness: 175, mass: 0.9 },
  });

  const prismSpring = spring({
    frame: Math.max(0, frame - 10),
    fps,
    config: { damping: 12, stiffness: 200 },
  });

  const boltSpring = spring({
    frame: Math.max(0, frame - 18),
    fps,
    config: { damping: 10, stiffness: 240 },
  });

  const sparkSpring = spring({
    frame: Math.max(0, frame - 25),
    fps,
    config: { damping: 9, stiffness: 210 },
  });

  const titleSpring = spring({
    frame: Math.max(0, frame - 32),
    fps,
    config: { damping: 13, stiffness: 170 },
  });

  const subSpring = spring({
    frame: Math.max(0, frame - 42),
    fps,
    config: { damping: 14, stiffness: 160 },
  });

  const ringProgress = interpolate(frame, [4, 34], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const orbitRot = interpolate(frame, [0, 105], [0, 180]);
  const sparkSpin = interpolate(frame, [25, 95], [0, 90], {
    extrapolateLeft: 'clamp',
  });
  const glowPulse = 0.75 + Math.sin(frame / 7) * 0.22;

  const ringCircumference = 2 * Math.PI * 246;
  const ringOffset = ringCircumference * (1 - ringProgress);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: bgColor,
        justifyContent: 'center',
        alignItems: 'center',
        overflow: 'hidden',
      }}
    >
      <AbsoluteFill
        style={{
          backgroundImage: `linear-gradient(${gridStroke} 2px, transparent 2px), linear-gradient(90deg, ${gridStroke} 2px, transparent 2px)`,
          backgroundSize: '64px 64px',
        }}
      />

      <div
        style={{
          position: 'absolute',
          width: 480,
          height: 480,
          borderRadius: '999px',
          background: isElectric ? '#BFFF0A' : '#5546FF',
          opacity: isElectric ? 0.24 : 0.36 * glowPulse,
          filter: 'blur(90px)',
          top: -80,
          left: -70,
        }}
      />
      <div
        style={{
          position: 'absolute',
          width: 420,
          height: 420,
          borderRadius: '999px',
          background: '#FF7BCA',
          opacity: 0.24 * glowPulse,
          filter: 'blur(95px)',
          bottom: -80,
          right: -60,
        }}
      />

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '32px',
          zIndex: 10,
        }}
      >
        {/* Boxless Emblem + Orbit Halo */}
        <div
          style={{
            position: 'relative',
            width: 520,
            height: 520,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <svg
            width={520}
            height={520}
            viewBox="0 0 520 520"
            style={{
              position: 'absolute',
              inset: 0,
              transform: `rotate(${orbitRot}deg)`,
            }}
          >
            <circle
              cx="260"
              cy="260"
              r="246"
              fill="none"
              stroke="#BFFF0A"
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={`${ringCircumference}`}
              strokeDashoffset={ringOffset}
              opacity={0.78}
            />
            <circle
              cx="260"
              cy="260"
              r="218"
              fill="none"
              stroke="#7FE3FF"
              strokeWidth="3"
              strokeDasharray="16 20"
              opacity={ringProgress * 0.62}
            />
          </svg>

          {/* Floating Boxless Transparent Emblem */}
          <svg
            width={390}
            height={390}
            viewBox="0 0 240 240"
            fill="none"
            style={{
              transform: `scale(${emblemScale})`,
              filter: 'drop-shadow(0 28px 50px rgba(85, 70, 255, 0.45))',
            }}
          >
            <defs>
              <linearGradient id="mPrismGrad" x1="34" y1="24" x2="210" y2="216" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#7FE3FF" />
                <stop offset="42%" stopColor="#5546FF" />
                <stop offset="100%" stopColor="#FF7BCA" />
              </linearGradient>
              <linearGradient id="mLuxZGrad" x1="65" y1="62" x2="173" y2="182" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#F2FF9E" />
                <stop offset="45%" stopColor="#BFFF0A" />
                <stop offset="100%" stopColor="#7CEB00" />
              </linearGradient>
            </defs>

            <g
              style={{
                transformBox: 'fill-box',
                transformOrigin: 'center',
                transform: `scale(${prismSpring}) translateX(${interpolate(prismSpring, [0, 1], [-24, 0])}px)`,
                opacity: prismSpring,
              }}
            >
              <path
                d={PLAY_PRISM_PATH}
                fill="url(#mPrismGrad)"
                stroke="#17143A"
                strokeWidth="6"
                strokeLinejoin="round"
              />
              <path
                d="M46 42 C46 37 52 34 56 36 L146 90 C108 86 68 92 46 112 V42 Z"
                fill="#FFFFFF"
                opacity="0.18"
              />
            </g>

            <g
              style={{
                transformBox: 'fill-box',
                transformOrigin: 'center',
                transform: `scale(${boltSpring})`,
                opacity: boltSpring,
              }}
            >
              <path
                d={LUXURY_Z_PATH}
                fill="url(#mLuxZGrad)"
                stroke="#17143A"
                strokeWidth="6"
                strokeLinejoin="round"
              />
              <path
                d="M84 70 C92 66 105 66 124 66 H154"
                stroke="#FFFFFF"
                strokeWidth="3"
                strokeLinecap="round"
                opacity="0.72"
              />
            </g>

            <g
              style={{
                transformBox: 'fill-box',
                transformOrigin: 'center',
                transform: `scale(${sparkSpring}) rotate(${sparkSpin}deg)`,
                opacity: sparkSpring,
              }}
            >
              <path
                d={AI_SPARK_PATH}
                fill="#7FE3FF"
                stroke="#17143A"
                strokeWidth="4.5"
                strokeLinejoin="round"
              />
            </g>
          </svg>
        </div>

        {/* Luxury Editorial Wordmark */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '16px',
          }}
        >
          <div
            style={{
              opacity: titleSpring,
              transform: `translateY(${interpolate(titleSpring, [0, 1], [34, 0])}px)`,
              display: 'flex',
              alignItems: 'baseline',
              lineHeight: 0.9,
              fontSize: '124px',
            }}
          >
            <span
              style={{
                fontFamily: "'Playfair Display', Georgia, serif",
                fontStyle: 'italic',
                fontWeight: 700,
                color: '#BFFF0A',
                marginRight: '4px',
              }}
            >
              Z
            </span>
            <span
              style={{
                fontFamily: "'Montserrat', 'Anton', sans-serif",
                fontWeight: 900,
                letterSpacing: '0.06em',
                color: '#FFFFFF',
              }}
            >
              ING
            </span>
            <span
              style={{
                fontFamily: "'Playfair Display', Georgia, serif",
                fontStyle: 'italic',
                fontWeight: 700,
                color: '#7FE3FF',
                marginLeft: '4px',
              }}
            >
              AI
            </span>
          </div>

          <div
            style={{
              opacity: subSpring,
              transform: `scale(${interpolate(subSpring, [0, 1], [0.85, 1])})`,
              borderRadius: '999px',
              border: '3px solid #17143A',
              backgroundColor: isElectric ? '#BFFF0A' : '#5546FF',
              color: isElectric ? '#17143A' : '#FFFFFF',
              padding: '10px 32px',
              fontFamily: "'Bricolage Grotesque', 'Inter', sans-serif",
              fontWeight: 800,
              fontSize: '26px',
              letterSpacing: '0.2em',
              textTransform: 'uppercase',
              boxShadow: '6px 6px 0px #17143A',
            }}
          >
            {subtitle}
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
