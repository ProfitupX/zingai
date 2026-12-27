import React from 'react';
import { AbsoluteFill, Sequence, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { OverlayTrackItem } from '../../types/timeline';

interface OverlayTrackLayerProps {
  items?: OverlayTrackItem[];
}

const SingleOverlayItemView: React.FC<{ item: OverlayTrackItem }> = ({ item }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = interpolate(frame, [0, Math.max(2, Math.round(fps * 0.14))], [0.82, 1], {
    extrapolateRight: 'clamp',
  });
  const opacity = interpolate(frame, [0, 3], [0, 1], { extrapolateRight: 'clamp' });

  return (
    <div
      style={{
        position: 'absolute',
        left: `${Math.max(8, Math.min(92, item.xPct))}%`,
        top: `${Math.max(8, Math.min(92, item.yPct))}%`,
        transform: `translate(-50%, -50%) scale(${(pop * (item.scale ?? 1)).toFixed(3)}) rotate(${
          item.rotationDeg ?? 0
        }deg)`,
        opacity,
        pointerEvents: 'none',
        fontFamily:
          item.kind === 'sticker'
            ? "'Apple Color Emoji', 'Segoe UI Emoji', sans-serif"
            : "'Montserrat', 'Inter', sans-serif",
        fontWeight: 900,
        fontSize: `${item.kind === 'sticker' ? Math.round((item.fontSizePx || 48) * 1.4) : item.fontSizePx || 44}px`,
        color: item.color || '#FFFFFF',
        backgroundColor: item.kind === 'text' ? item.bgColor : undefined,
        padding: item.kind === 'text' && item.bgColor ? '10px 24px' : undefined,
        borderRadius: item.kind === 'text' && item.bgColor ? '16px' : undefined,
        boxShadow:
          item.kind === 'text' && item.bgColor ? '0 10px 24px rgba(0,0,0,0.32)' : undefined,
        textShadow:
          item.kind === 'text' && !item.bgColor ? '0 4px 14px rgba(0,0,0,0.68)' : undefined,
        whiteSpace: 'nowrap',
        lineHeight: 1.1,
      }}
    >
      {item.text}
    </div>
  );
};

export const OverlayTrackLayer: React.FC<OverlayTrackLayerProps> = ({ items }) => {
  const { fps } = useVideoConfig();
  if (!Array.isArray(items) || items.length === 0) return null;

  return (
    <AbsoluteFill style={{ pointerEvents: 'none', zIndex: 32 }}>
      {items.map((item) => {
        const from = Math.max(0, Math.round(item.startSec * fps));
        const dur = Math.max(2, Math.round((item.endSec - item.startSec) * fps));
        return (
          <Sequence key={item.id} from={from} durationInFrames={dur}>
            <SingleOverlayItemView item={item} />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
