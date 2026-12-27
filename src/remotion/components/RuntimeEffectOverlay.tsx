import React, { useLayoutEffect, useRef } from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { drawRuntimeTransitionEffect } from '../../lib/runtimeEffectsRenderer';
import {
  RuntimeTransitionSpec,
  TransitionType,
} from '../../types/timeline';

interface RuntimeEffectOverlayProps {
  transition?: RuntimeTransitionSpec;
  fallbackType?: TransitionType;
  primaryAccent?: string;
  secondaryAccent?: string;
}

export const RuntimeEffectOverlay: React.FC<RuntimeEffectOverlayProps> = ({
  transition,
  fallbackType = 'none',
  primaryAccent = '#6B2CF5',
  secondaryAccent = '#BFFF0A',
}) => {
  const frame = useCurrentFrame();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const kind = transition?.kind || fallbackType;
  const dur = Math.max(4, Math.min(8, Math.round(transition?.durationFrames ?? 6)));
  const isActive = Boolean(kind && kind !== 'none' && frame >= 0 && frame <= dur);

  useLayoutEffect(() => {
    if (!isActive) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawRuntimeTransitionEffect({
      ctx,
      width: canvas.width,
      height: canvas.height,
      localFrame: frame,
      transition,
      fallbackType,
      primaryAccent,
      secondaryAccent,
    });
  }, [isActive, frame, transition, fallbackType, primaryAccent, secondaryAccent]);

  if (!isActive) return null;

  return (
    <AbsoluteFill style={{ pointerEvents: 'none', zIndex: 38 }}>
      <canvas
        ref={canvasRef}
        width={1080}
        height={1920}
        style={{ width: '100%', height: '100%', pointerEvents: 'none' }}
      />
    </AbsoluteFill>
  );
};
