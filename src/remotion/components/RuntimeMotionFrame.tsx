import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AbsoluteFill,
  OffthreadVideo,
  getRemotionEnvironment,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { apiUrl } from '../../lib/apiClient';
import { drawVisualTemplateToCanvas, resolveEffectiveTemplateId } from '../../lib/visualTemplateEngine';
import { DEFAULT_STYLE_DNA, RuntimeMotionCode, StyleDNA } from '../../types/timeline';

interface RuntimeMotionFrameProps {
  id: string;
  motion: RuntimeMotionCode;
  style?: StyleDNA;
  splitPip?: boolean;
  mediaBaseUrl?: string;
}

function resolveMediaAsset(url: string | undefined, mediaBaseUrl?: string): string | undefined {
  if (!url) return undefined;
  const val = url.trim();
  if (!val) return undefined;
  if (val.startsWith('data:') || val.startsWith('blob:') || /^https?:\/\//i.test(val)) {
    return val;
  }
  if (mediaBaseUrl && val.startsWith('/')) {
    return `${mediaBaseUrl}${val}`;
  }
  return apiUrl(val);
}

export const RuntimeMotionFrame: React.FC<RuntimeMotionFrameProps> = ({
  id,
  motion,
  style = DEFAULT_STYLE_DNA,
  splitPip = false,
  mediaBaseUrl,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const primaryImageUrl = resolveMediaAsset(motion.imageUrl, mediaBaseUrl);
  const secondaryImageUrl = resolveMediaAsset(motion.secondaryImageUrl, mediaBaseUrl);
  const brollUrl = resolveMediaAsset(motion.videoBrollUrl, mediaBaseUrl);

  const [primaryImg, setPrimaryImg] = useState<HTMLImageElement | null>(null);
  const [secondaryImg, setSecondaryImg] = useState<HTMLImageElement | null>(null);

  useEffect(() => {
    if (!primaryImageUrl) {
      setPrimaryImg(null);
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!cancelled) setPrimaryImg(img);
    };
    img.onerror = () => {
      if (!cancelled) setPrimaryImg(null);
    };
    img.src = primaryImageUrl;
    return () => {
      cancelled = true;
    };
  }, [primaryImageUrl]);

  useEffect(() => {
    if (!secondaryImageUrl) {
      setSecondaryImg(null);
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!cancelled) setSecondaryImg(img);
    };
    img.onerror = () => {
      if (!cancelled) setSecondaryImg(null);
    };
    img.src = secondaryImageUrl;
    return () => {
      cancelled = true;
    };
  }, [secondaryImageUrl]);

  const effectiveTemplate = useMemo(
    () => resolveEffectiveTemplateId(motion, style),
    [motion, style]
  );
  const hasBrollVideoLayer = Boolean(brollUrl && effectiveTemplate === 'broll_footage');
  const isOverlay = motion.mode === 'overlay';
  const durationSec = Math.max(0.4, durationInFrames / Math.max(1, fps));
  const progress = Math.min(1, frame / Math.max(1, durationInFrames - 1));
  const isRenderingRemotion = getRemotionEnvironment().isRendering;

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // When a real looping B-Roll <OffthreadVideo> renders underneath, skip double-drawing photo frame over it
    drawVisualTemplateToCanvas({
      ctx,
      width: canvas.width,
      height: canvas.height,
      progress,
      durationSec,
      motion: hasBrollVideoLayer
        ? { ...motion, templateId: 'minimal_typographic_cut', badgeText: motion.badgeText }
        : motion,
      style,
      primaryMedia: hasBrollVideoLayer ? null : primaryImg,
      primaryMediaW: primaryImg?.naturalWidth || 720,
      primaryMediaH: primaryImg?.naturalHeight || 720,
      secondaryMedia: secondaryImg,
      secondaryMediaW: secondaryImg?.naturalWidth || 720,
      secondaryMediaH: secondaryImg?.naturalHeight || 720,
    });
  }, [
    id,
    frame,
    fps,
    progress,
    durationSec,
    motion,
    style,
    primaryImg,
    secondaryImg,
    hasBrollVideoLayer,
  ]);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: isOverlay ? 'transparent' : motion.bgColor || style.cardBgColor || '#17143A',
        overflow: 'hidden',
        pointerEvents: 'none',
      }}
    >
      {/* Real Looping B-Roll Footage Layer (when template is broll_footage) */}
      {hasBrollVideoLayer && brollUrl && (
        <div
          style={
            splitPip
              ? {
                  position: 'absolute',
                  left: '66px',
                  right: '66px',
                  top: '68px',
                  height: '870px',
                  borderRadius: '42px',
                  overflow: 'hidden',
                  border: `4px solid ${style.primaryAccent || '#5546FF'}`,
                  boxShadow: '0 18px 40px rgba(0,0,0,0.32)',
                }
              : isOverlay
              ? {
                  position: 'absolute',
                  left: '210px',
                  right: '210px',
                  top: '95px',
                  height: '390px',
                  borderRadius: '34px',
                  overflow: 'hidden',
                  border: '4px solid #FFFFFF',
                  boxShadow: '0 24px 42px rgba(0,0,0,0.42)',
                }
              : {
                  position: 'absolute',
                  inset: 0,
                }
          }
        >
          {isRenderingRemotion ? (
            <OffthreadVideo
              src={brollUrl}
              muted
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : (
            <video
              src={brollUrl}
              muted
              autoPlay
              loop
              playsInline
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          )}
        </div>
      )}

      {/* Pixel-Identical Native Canvas 2D Template Layer */}
      {!hasBrollVideoLayer && (
        <canvas
          ref={canvasRef}
          width={1080}
          height={1920}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            pointerEvents: 'none',
          }}
        />
      )}
    </AbsoluteFill>
  );
};
