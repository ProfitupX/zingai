import React, { useMemo } from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { CaptionAnimationStyle, CaptionWord, StyleDNA } from '../../types/timeline';

interface KineticCaptionLayerProps {
  words: CaptionWord[];
  segmentStartSec: number;
  style: StyleDNA;
  splitPip?: boolean;
  fullscreenMotion?: boolean;
  fullscreenBgColor?: string;
  animationOverride?: CaptionAnimationStyle;
}

interface WordPhrase {
  words: CaptionWord[];
  startSec: number;
  endSec: number;
}

function groupIntoPhrases(words: CaptionWord[], wordsPerBeat = 3): WordPhrase[] {
  const maxWords = Math.max(1, Math.min(3, Math.round(wordsPerBeat)));
  const maxChars = maxWords === 1 ? 12 : maxWords === 2 ? 15 : 18;
  const phrases: WordPhrase[] = [];
  let current: CaptionWord[] = [];
  let currentChars = 0;

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const wordLen = w.text.length;

    // Break BEFORE adding w so a beat never overflows into a 2-line paragraph!
    if (
      current.length > 0 &&
      (current.length >= maxWords || currentChars + 1 + wordLen > maxChars)
    ) {
      phrases.push({
        words: current,
        startSec: current[0].startSec,
        endSec: current[current.length - 1].endSec + 0.14,
      });
      current = [];
      currentChars = 0;
    }

    current.push(w);
    currentChars += (current.length > 1 ? 1 : 0) + wordLen;

    const forceBreakAfter =
      w.lineBreakAfter || /[,.!?]$/.test(w.text) || i === words.length - 1;

    if (forceBreakAfter && current.length > 0) {
      phrases.push({
        words: current,
        startSec: current[0].startSec,
        endSec: current[current.length - 1].endSec + 0.08,
      });
      current = [];
      currentChars = 0;
    }
  }

  // Clamp phrase end times so a phrase never lingers over the exact beat of the next phrase
  for (let i = 0; i < phrases.length - 1; i++) {
    const nextStart = phrases[i + 1].startSec;
    if (phrases[i].endSec > nextStart - 0.01) {
      phrases[i].endSec = Math.max(phrases[i].words[phrases[i].words.length - 1].endSec, nextStart - 0.01);
    }
  }
  return phrases;
}

function computeWordMotion(
  anim: CaptionAnimationStyle,
  localFrame: number,
  isActiveNow: boolean,
  fps: number
): {
  visible: boolean;
  opacity: number;
  transform: string;
  filter?: string;
  clipPath?: string;
} {
  if (anim === 'karaoke_glow') {
    const pop = spring({
      frame: Math.max(0, localFrame),
      fps,
      config: { damping: 14, stiffness: 220, mass: 0.6 },
    });
    const isSpoken = localFrame >= 0;
    const scale = isActiveNow ? 1.1 : isSpoken ? 1.0 : 0.96;
    const opacity = isActiveNow ? 1 : isSpoken ? 0.92 : 0.42;
    return {
      visible: true,
      opacity,
      transform: `scale(${interpolate(pop, [0, 1], [0.96, scale])})`,
    };
  }

  if (localFrame < -2) {
    return { visible: false, opacity: 0, transform: 'none' };
  }

  const f = Math.max(0, localFrame + 1);
  const spr = spring({
    frame: f,
    fps,
    config:
      anim === 'bounce_drop'
        ? { damping: 11, stiffness: 280, mass: 0.5 }
        : { damping: 16, stiffness: 330, mass: 0.42 },
  });

  switch (anim) {
    case 'slide_up':
      return {
        visible: true,
        opacity: interpolate(spr, [0, 0.25], [0.65, 1], { extrapolateRight: 'clamp' }),
        transform: `translateY(${interpolate(spr, [0, 1], [18, 0])}px)`,
      };
    case 'bounce_drop':
      return {
        visible: true,
        opacity: interpolate(spr, [0, 0.2], [0.65, 1], { extrapolateRight: 'clamp' }),
        transform: `translateY(${interpolate(spr, [0, 1], [-28, 0])}px) scale(${interpolate(
          spr,
          [0, 1],
          [0.92, 1]
        )})`,
      };
    case 'blur_reveal': {
      const blurPx = interpolate(f, [0, 3], [6, 0], { extrapolateRight: 'clamp' });
      return {
        visible: true,
        opacity: interpolate(f, [0, 2], [0.65, 1], { extrapolateRight: 'clamp' }),
        transform: `scale(${interpolate(spr, [0, 1], [0.95, 1])})`,
        filter: blurPx > 0.2 ? `blur(${blurPx.toFixed(1)}px)` : undefined,
      };
    }
    case 'type_snap':
      return {
        visible: f >= 0,
        opacity: 1,
        transform: 'none',
      };
    case 'wave_float': {
      const bob = Math.sin(f * 0.24) * 5;
      return {
        visible: true,
        opacity: interpolate(spr, [0, 0.25], [0.65, 1], { extrapolateRight: 'clamp' }),
        transform: `scale(${interpolate(spr, [0, 1], [0.88, 1])}) translateY(${bob.toFixed(1)}px)`,
      };
    }
    case 'rotate_tilt':
      return {
        visible: true,
        opacity: interpolate(spr, [0, 0.25], [0.65, 1], { extrapolateRight: 'clamp' }),
        transform: `scale(${interpolate(spr, [0, 1], [0.88, 1])}) rotate(${interpolate(
          spr,
          [0, 1],
          [-5, 0]
        )}deg)`,
      };
    case 'wipe_left': {
      const right = interpolate(f, [0, 4], [100, 0], { extrapolateRight: 'clamp' });
      return {
        visible: true,
        opacity: 1,
        transform: 'none',
        clipPath: `inset(-18px ${right}% -22px -18px)`,
      };
    }
    case 'slam_zoom':
      return {
        visible: true,
        opacity: interpolate(f, [0, 2], [0.7, 1], { extrapolateRight: 'clamp' }),
        transform: `scale(${interpolate(spr, [0, 1], [1.35, 1])})`,
      };
    case 'spring_pop':
    default:
      return {
        visible: true,
        opacity: interpolate(spr, [0, 0.25], [0.68, 1], { extrapolateRight: 'clamp' }),
        transform: `scale(${interpolate(spr, [0, 1], [0.86, 1])})`,
      };
  }
}

export const KineticCaptionLayer: React.FC<KineticCaptionLayerProps> = ({
  words,
  segmentStartSec,
  style,
  splitPip = false,
  fullscreenMotion = false,
  fullscreenBgColor,
  animationOverride,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  // Match exact <Sequence from={Math.round(segmentStartSec * fps)}> boundary
  const seqAlignedStartSec = Math.round(segmentStartSec * fps) / fps;
  const currentSec = seqAlignedStartSec + frame / fps;

  const phrases = useMemo(
    () => groupIntoPhrases(words, style.wordsPerBeat ?? 3),
    [words, style.wordsPerBeat]
  );

  const activePhrase =
    phrases.find((p) => currentSec >= p.startSec - 0.065 && currentSec <= p.endSec) ||
    phrases.find((p, idx) => {
      const next = phrases[idx + 1];
      return next && currentSec > p.endSec && currentSec < next.startSec && next.startSec - p.endSec <= 1.2;
    });

  if (!activePhrase) return null;

  const isLightFullscreen =
    fullscreenMotion &&
    typeof fullscreenBgColor === 'string' &&
    /^#(?:F|E|D)[0-9A-F]{5}$/i.test(fullscreenBgColor.trim());

  const baseTextColor = splitPip
    ? style.cardTextColor || '#121114'
    : isLightFullscreen
    ? '#121114'
    : style.captionTextColor || '#FFFFFF';
  const baseShadow =
    splitPip || isLightFullscreen
      ? '0 2px 10px rgba(0, 0, 0, 0.12)'
      : '0 6px 20px rgba(0, 0, 0, 0.88)';

  const xPct = Math.max(25, Math.min(75, style.captionXPct ?? 50));
  const yPct = splitPip
    ? 51
    : fullscreenMotion
    ? 79
    : Math.max(20, Math.min(82, style.captionYPct ?? 62));
  const justifyContent =
    style.captionAlign === 'left'
      ? 'flex-start'
      : style.captionAlign === 'right'
      ? 'flex-end'
      : 'center';

  const animStyle = animationOverride || style.captionAnimation || 'spring_pop';
  const baseSize = style.captionFontSizePx || 56;
  const primary = style.primaryAccent || '#6B2CF5';
  const secondary = style.secondaryAccent || '#FA4CA5';
  const cloneCfg = style.referenceClone?.enabled ? style.referenceClone : undefined;
  const clonedOutline =
    cloneCfg && (cloneCfg.strokeWidthPx ?? 0) > 0
      ? `${cloneCfg.strokeWidthPx}px ${cloneCfg.strokeColor || '#000000'}`
      : undefined;
  const clonedRadius = cloneCfg?.pillBorderRadiusPx
    ? `${cloneCfg.pillBorderRadiusPx}px`
    : '10px';
  const clonedWeight = cloneCfg?.fontWeight;

  return (
    <div
      style={{
        position: 'absolute',
        left: `${Math.max(6, xPct - 44)}%`,
        width: '88%',
        top: `${yPct}%`,
        transform: 'translateY(-50%)',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent,
        gap: '10px 16px',
        zIndex: 25,
        pointerEvents: 'none',
      }}
    >
      {activePhrase.words.map((word) => {
        const displayText =
          style.captionCase === 'uppercase'
            ? word.text.toUpperCase()
            : style.captionCase === 'lowercase'
            ? word.text.toLowerCase()
            : word.text;

        const wordStartFrame = Math.max(
          0,
          Math.round((word.startSec - seqAlignedStartSec) * fps)
        );
        const localFrame = frame - wordStartFrame;
        const isActiveNow =
          currentSec >= word.startSec - 0.04 && currentSec <= word.endSec + 0.05;

        const motion = computeWordMotion(animStyle, localFrame, isActiveNow, fps);
        if (!motion.visible) return null;

        const f = Math.max(0, localFrame);
        const drawOffset = interpolate(f, [1, 10], [220, 0], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        });

        const commonMotion: React.CSSProperties = {
          display: 'inline-block',
          opacity: motion.opacity,
          transform: motion.transform,
          filter: motion.filter,
          clipPath: motion.clipPath,
        };

        switch (word.style) {
          case 'highlight_box':
            return (
              <span
                key={word.id}
                style={{
                  ...commonMotion,
                  fontFamily: "'Montserrat', 'Inter', sans-serif",
                  fontWeight: clonedWeight || 900,
                  fontSize: `${baseSize + 2}px`,
                  lineHeight: 1.05,
                  letterSpacing: '-0.03em',
                  color: style.highlightTextColor || '#FFFFFF',
                  backgroundColor: primary,
                  padding: '8px 22px',
                  borderRadius: clonedRadius,
                  boxShadow: cloneCfg?.boxShadowCss || '0 14px 28px rgba(0, 0, 0, 0.45)',
                  WebkitTextStroke: clonedOutline,
                  paintOrder: 'stroke fill',
                }}
              >
                {displayText}
              </span>
            );

          case 'lime_sticker':
            return (
              <span
                key={word.id}
                style={{
                  ...commonMotion,
                  fontFamily: "'Syne', 'Montserrat', sans-serif",
                  fontWeight: 800,
                  fontSize: `${baseSize}px`,
                  lineHeight: 1.0,
                  letterSpacing: '-0.03em',
                  color: '#121114',
                  backgroundColor: '#D4F458',
                  padding: '8px 24px',
                  borderRadius: '999px',
                  boxShadow: '0 12px 24px rgba(0,0,0,0.4)',
                  transform: `${motion.transform} rotate(-2.5deg)`,
                }}
              >
                {displayText}
              </span>
            );

          case 'pink_glow':
            return (
              <span
                key={word.id}
                style={{
                  ...commonMotion,
                  fontFamily: "'Space Grotesk', 'Montserrat', sans-serif",
                  fontWeight: 700,
                  fontSize: `${baseSize + 4}px`,
                  lineHeight: 1.05,
                  letterSpacing: '-0.02em',
                  color: '#FFFFFF',
                  textShadow: `0 0 18px ${secondary}, 0 0 36px ${secondary}, 0 6px 18px rgba(0,0,0,0.85)`,
                }}
              >
                {displayText}
              </span>
            );

          case 'serif_italic':
            return (
              <span
                key={word.id}
                style={{
                  ...commonMotion,
                  fontFamily: "'Playfair Display', Georgia, serif",
                  fontStyle: 'italic',
                  fontWeight: 700,
                  fontSize: `${baseSize + 12}px`,
                  lineHeight: 1.0,
                  letterSpacing: '-0.02em',
                  color: baseTextColor,
                  textShadow: baseShadow,
                  padding: '0 4px',
                }}
              >
                {displayText}
              </span>
            );

          case 'script':
            return (
              <span
                key={word.id}
                style={{
                  ...commonMotion,
                  fontFamily: "'Caveat', 'Dancing Script', cursive",
                  fontWeight: 700,
                  fontSize: `${baseSize + 20}px`,
                  lineHeight: 0.95,
                  color: baseTextColor,
                  textShadow: baseShadow,
                  transform: `${motion.transform} rotate(-2deg)`,
                  padding: '0 4px',
                }}
              >
                {displayText}
              </span>
            );

          case 'underline':
            return (
              <span
                key={word.id}
                style={{
                  ...commonMotion,
                  position: 'relative',
                  fontFamily: "'Montserrat', 'Inter', sans-serif",
                  fontWeight: 900,
                  fontSize: `${baseSize + 6}px`,
                  lineHeight: 1.05,
                  letterSpacing: '-0.03em',
                  color: baseTextColor,
                  textShadow: baseShadow,
                }}
              >
                {displayText}
                <svg
                  viewBox="0 0 160 20"
                  preserveAspectRatio="none"
                  style={{
                    position: 'absolute',
                    left: '-4%',
                    bottom: '-12px',
                    width: '108%',
                    height: '16px',
                    overflow: 'visible',
                  }}
                >
                  <path
                    d="M4 13 C 46 4, 112 4, 156 12"
                    fill="none"
                    stroke={primary}
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeDasharray="220"
                    strokeDashoffset={drawOffset}
                  />
                </svg>
              </span>
            );

          case 'circle_sketch':
            return (
              <span
                key={word.id}
                style={{
                  ...commonMotion,
                  position: 'relative',
                  fontFamily: "'Montserrat', 'Inter', sans-serif",
                  fontWeight: 900,
                  fontSize: `${baseSize + 2}px`,
                  lineHeight: 1.05,
                  color: baseTextColor,
                  textShadow: baseShadow,
                  padding: '4px 14px',
                }}
              >
                {displayText}
                <svg
                  viewBox="0 0 200 90"
                  preserveAspectRatio="none"
                  style={{
                    position: 'absolute',
                    inset: '-10px -14px',
                    width: 'calc(100% + 28px)',
                    height: 'calc(100% + 20px)',
                    overflow: 'visible',
                  }}
                >
                  <ellipse
                    cx="100"
                    cy="45"
                    rx="92"
                    ry="38"
                    fill="none"
                    stroke={primary}
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray="480"
                    strokeDashoffset={drawOffset * 2.2}
                  />
                </svg>
              </span>
            );

          case 'outline_stroke':
            return (
              <span
                key={word.id}
                style={{
                  ...commonMotion,
                  fontFamily: "'Anton', 'Montserrat', sans-serif",
                  fontWeight: 900,
                  fontSize: `${baseSize + 10}px`,
                  lineHeight: 1.0,
                  letterSpacing: '0.02em',
                  color: 'rgba(18, 17, 20, 0.34)',
                  WebkitTextStroke: `3px ${baseTextColor}`,
                  paintOrder: 'stroke fill',
                  filter: 'drop-shadow(0 6px 14px rgba(0,0,0,0.82))',
                }}
              >
                {displayText}
              </span>
            );

          case 'gradient_text':
            return (
              <span
                key={word.id}
                style={{
                  ...commonMotion,
                  fontFamily: "'Syne', 'Montserrat', sans-serif",
                  fontWeight: 800,
                  fontSize: `${baseSize + 6}px`,
                  lineHeight: 1.05,
                  letterSpacing: '-0.03em',
                  background: `linear-gradient(120deg, ${primary}, ${secondary}, #D4F458)`,
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                  filter: 'drop-shadow(0 6px 16px rgba(0,0,0,0.72))',
                }}
              >
                {displayText}
              </span>
            );

          case 'mono_badge':
            return (
              <span
                key={word.id}
                style={{
                  ...commonMotion,
                  fontFamily: "'JetBrains Mono', monospace",
                  fontWeight: 700,
                  fontSize: `${baseSize - 6}px`,
                  lineHeight: 1.1,
                  color: '#D4F458',
                  backgroundColor: 'rgba(18, 17, 20, 0.88)',
                  border: `1.5px solid ${primary}`,
                  padding: '8px 18px',
                  borderRadius: '10px',
                  boxShadow: '0 10px 24px rgba(0,0,0,0.45)',
                }}
              >
                {displayText}
              </span>
            );

          case 'marker_highlight':
            return (
              <span
                key={word.id}
                style={{
                  ...commonMotion,
                  position: 'relative',
                  fontFamily: "'Montserrat', 'Inter', sans-serif",
                  fontWeight: 800,
                  fontSize: `${baseSize}px`,
                  lineHeight: 1.08,
                  color: '#121114',
                  padding: '4px 16px',
                  background: `linear-gradient(104deg, ${primary}00 0%, ${primary} 6%, ${primary} 94%, ${primary}00 100%)`,
                  borderRadius: '6px',
                }}
              >
                {displayText}
              </span>
            );

          case 'shadow_3d':
            return (
              <span
                key={word.id}
                style={{
                  ...commonMotion,
                  fontFamily: "'Anton', 'Montserrat', sans-serif",
                  fontWeight: 900,
                  fontSize: `${baseSize + 10}px`,
                  lineHeight: 1.0,
                  letterSpacing: '0.01em',
                  color: '#FFFFFF',
                  textShadow: `3px 3px 0 ${primary}, 6px 6px 0 ${primary}, 9px 9px 0 #121114, 12px 16px 24px rgba(0,0,0,0.85)`,
                }}
              >
                {displayText}
              </span>
            );

          case 'bold':
            return (
              <span
                key={word.id}
                style={{
                  ...commonMotion,
                  fontFamily: "'Montserrat', 'Inter', sans-serif",
                  fontWeight: clonedWeight || 900,
                  fontSize: `${baseSize + 4}px`,
                  lineHeight: 1.08,
                  letterSpacing: '-0.03em',
                  color: baseTextColor,
                  textShadow: baseShadow,
                  WebkitTextStroke: clonedOutline,
                  paintOrder: 'stroke fill',
                }}
              >
                {displayText}
              </span>
            );

          case 'regular':
          default:
            return (
              <span
                key={word.id}
                style={{
                  ...commonMotion,
                  fontFamily:
                    style.captionFontPair === 'luxury_serif'
                      ? "'Inter', sans-serif"
                      : style.captionFontPair === 'tech_grotesk'
                      ? "'Space Grotesk', 'Inter', sans-serif"
                      : "'Inter', 'Poppins', sans-serif",
                  fontWeight: clonedWeight || (style.captionFontPair === 'luxury_serif' ? 500 : 600),
                  fontSize: `${baseSize - 2}px`,
                  lineHeight: 1.15,
                  letterSpacing: '-0.02em',
                  color: baseTextColor,
                  textShadow: baseShadow,
                  WebkitTextStroke: clonedOutline,
                  paintOrder: 'stroke fill',
                }}
              >
                {displayText}
              </span>
            );
        }
      })}
    </div>
  );
};
