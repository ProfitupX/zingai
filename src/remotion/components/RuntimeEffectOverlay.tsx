import React, { useLayoutEffect, useRef } from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import {
  drawRuntimeTransitionEffect,
  drawRuntimeVisualEffectOverlay,
} from '../../lib/runtimeEffectsRenderer';
import {
  RuntimeTransitionSpec,
  RuntimeVisualEffectSpec,
  TransitionType,
} from '../../types/timeline';

interface RuntimeEffectOverlayProps {
  transition?: RuntimeTransitionSpec;
  fallbackType?: TransitionType;
  effect?: RuntimeVisualEffectSpec;
  primaryAccent?: string;
  secondaryAccent?: string;
}

export const RuntimeEffectOverlay: React.FC<RuntimeEffectOverlayProps> = ({
  transition,
  fallbackType = 'none',
  effect,
  primaryAccent = '#6B2CF5',
  secondaryAccent = '#BFFF0A',
}) => {
  const frame = useCurrentFrame();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (effect) {
      drawRuntimeVisualEffectOverlay({
        ctx,
        width: canvas.width,
        height: canvas.height,
        effect,
        skipTint: true, // CSS filter applies color grade on the media layer smoothly
      });
    }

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
  }, [frame, transition, fallbackType, effect, primaryAccent, secondaryAccent]);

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
