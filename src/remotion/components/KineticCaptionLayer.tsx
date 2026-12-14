import React, { useMemo } from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { CaptionWord, StyleConfig } from '../../types/timeline';

interface KineticCaptionLayerProps {
  words: CaptionWord[];
  segmentStartSec: number;
  style: StyleConfig;
}

interface WordPhrase {
  words: CaptionWord[];
  startSec: number;
  endSec: number;
}

/** Groups words into snappy 2-4 word visual phrases matching sample.mp4 rhythm */
function groupIntoPhrases(words: CaptionWord[]): WordPhrase[] {
  const phrases: WordPhrase[] = [];
  let current: CaptionWord[] = [];

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    current.push(w);

    const charCount = current.reduce((acc, item) => acc + item.text.length + 1, 0);
    const shouldBreak =
      w.lineBreakAfter ||
      current.length >= 4 ||
      charCount >= 22 ||
      /[,.!?]$/.test(w.text) ||
      i === words.length - 1;

    if (shouldBreak && current.length > 0) {
      phrases.push({
        words: current,
        startSec: current[0].startSec,
        endSec: current[current.length - 1].endSec + 0.18,
      });
      current = [];
    }
  }
  return phrases;
}

export const KineticCaptionLayer: React.FC<KineticCaptionLayerProps> = ({
  words,
  segmentStartSec,
  style,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const currentSec = segmentStartSec + frame / fps;

  const phrases = useMemo(() => groupIntoPhrases(words), [words]);

  const activePhrase =
    phrases.find((p) => currentSec >= p.startSec - 0.05 && currentSec <= p.endSec) ||
    phrases.find((p, idx) => {
      const next = phrases[idx + 1];
      return next && currentSec > p.endSec && currentSec < next.startSec;
    });

  if (!activePhrase) return null;

  return (
    <div
      style={{
        position: 'absolute',
        left: '64px',
        right: '64px',
        top: `${style.captionYPercent}%`,
        transform: 'translateY(-50%)',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '14px 18px',
        zIndex: 20,
        pointerEvents: 'none',
      }}
    >
      {activePhrase.words.map((word) => {
        const wordStartFrame = Math.max(0, Math.round((word.startSec - segmentStartSec) * fps));
        const localFrame = frame - wordStartFrame;

        if (localFrame < -2) {
          return null;
        }

        const pop = spring({
          frame: Math.max(0, localFrame),
          fps,
          config: { damping: 14, stiffness: 240, mass: 0.55 },
        });

        const scale = interpolate(pop, [0, 1], [0.82, 1]);
        const opacity = interpolate(pop, [0, 0.35], [0, 1], { extrapolateRight: 'clamp' });
        const underlineDraw = interpolate(Math.max(0, localFrame), [1, 10], [180, 0], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        });

        if (word.style === 'red_box') {
          return (
            <span
              key={word.id}
              style={{
                display: 'inline-block',
                fontFamily: "'Montserrat', 'Inter', sans-serif",
                fontWeight: 900,
                fontSize: '62px',
                lineHeight: 1.05,
                letterSpacing: '-0.03em',
                color: '#FFFFFF',
                background: `linear-gradient(180deg, ${style.accentRed} 0%, ${style.primaryCrimson} 100%)`,
                padding: '8px 22px',
                borderRadius: '6px',
                boxShadow: '0 14px 28px rgba(0, 0, 0, 0.52), 0 4px 10px rgba(217, 20, 20, 0.45)',
                transform: `scale(${scale})`,
                opacity,
              }}
            >
              {word.text}
            </span>
          );
        }

        if (word.style === 'script') {
          return (
            <span
              key={word.id}
              style={{
                display: 'inline-block',
                fontFamily: "'Caveat', 'Dancing Script', cursive",
                fontWeight: 700,
                fontSize: '78px',
                lineHeight: 0.95,
                color: '#FFFFFF',
                textShadow: '0 6px 18px rgba(0, 0, 0, 0.85)',
                transform: `scale(${scale}) rotate(-2deg)`,
                opacity,
                padding: '0 4px',
              }}
            >
              {word.text}
            </span>
          );
        }

        if (word.style === 'bold_underline') {
          return (
            <span
              key={word.id}
              style={{
                position: 'relative',
                display: 'inline-block',
                fontFamily: "'Montserrat', 'Inter', sans-serif",
                fontWeight: 900,
                fontSize: '64px',
                lineHeight: 1.05,
                letterSpacing: '-0.03em',
                color: '#FFFFFF',
                textShadow: '0 6px 20px rgba(0, 0, 0, 0.85)',
                transform: `scale(${scale})`,
                opacity,
              }}
            >
              {word.text}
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
                  stroke={style.accentRed}
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray="180"
                  strokeDashoffset={underlineDraw}
                />
              </svg>
            </span>
          );
        }

        if (word.style === 'bold') {
          return (
            <span
              key={word.id}
              style={{
                display: 'inline-block',
                fontFamily: "'Montserrat', 'Inter', sans-serif",
                fontWeight: 900,
                fontSize: '64px',
                lineHeight: 1.08,
                letterSpacing: '-0.03em',
                color: '#FFFFFF',
                textShadow: '0 6px 20px rgba(0, 0, 0, 0.85)',
                transform: `scale(${scale})`,
                opacity,
              }}
            >
              {word.text}
            </span>
          );
        }

        // Default: 'regular'
        return (
          <span
            key={word.id}
            style={{
              display: 'inline-block',
              fontFamily: "'Inter', 'Poppins', sans-serif",
              fontWeight: 600,
              fontSize: '56px',
              lineHeight: 1.15,
              letterSpacing: '-0.02em',
              color: '#FFFFFF',
              textShadow: '0 5px 18px rgba(0, 0, 0, 0.88)',
              transform: `scale(${scale})`,
              opacity,
            }}
          >
            {word.text}
          </span>
        );
      })}
    </div>
  );
};
