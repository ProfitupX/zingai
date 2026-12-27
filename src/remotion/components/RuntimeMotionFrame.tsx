import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AbsoluteFill,
  OffthreadVideo,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { drawAiMotionSceneToCanvas } from '../../lib/aiMotionRenderer';
import { apiUrl } from '../../lib/apiClient';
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

function sanitizeRuntimeHtml(html: string, mediaBaseUrl?: string): string {
  const safeTags = (html || '')
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, '')
    .replace(/\son\w+\s*=\s*(['"]).*?\1/gi, '')
    .replace(/javascript:/gi, '');

  return safeTags.replace(/<img\b([^>]*)>/gi, (full, attrs) => {
    const srcMatch = /\bsrc\s*=\s*(['"])([^'"]+)\1/i.exec(attrs);
    if (!srcMatch) return '';
    const srcVal = srcMatch[2].trim();
    const isSafe =
      srcVal.startsWith('data:image/') ||
      srcVal.startsWith('/media/') ||
      srcVal.startsWith('/api/media-proxy') ||
      srcVal.startsWith('blob:') ||
      /^http:\/\/(127\.0\.0\.1|localhost):\d+\/media\//i.test(srcVal) ||
      /^https:\/\//i.test(srcVal);
    if (!isSafe) return '';
    if (mediaBaseUrl && srcVal.startsWith('/')) {
      return full.replace(srcMatch[0], `src=${srcMatch[1]}${mediaBaseUrl}${srcVal}${srcMatch[1]}`);
    }
    return full;
  });
}

function sanitizeRuntimeCss(css: string, scopeClass: string): string {
  const clean = (css || '')
    .replace(/@import[^;]*;/gi, '')
    .replace(/url\((['"]?)https?:\/\/[^)]*\)/gi, 'none');

  const scoped = clean
    .replace(/\b:root\b/g, `.${scopeClass}`)
    .replace(/\bbody\b/g, `.${scopeClass}`)
    .replace(/\bhtml\b/g, `.${scopeClass}`)
    .replace(/(^|[},])\s*\*\s*(?=[,{])/g, `$1 .${scopeClass} *`);

  return `
    .${scopeClass} svg g, .${scopeClass} svg path, .${scopeClass} svg circle, .${scopeClass} svg rect, .${scopeClass} svg polygon {
      transform-box: fill-box;
    }
    ${scoped}
  `;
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
  const htmlContainerRef = useRef<HTMLDivElement>(null);

  const hasLegacyHtmlOnly = Boolean(!motion.aiScene && motion.html && motion.html.trim());
  const primaryImageUrl = resolveMediaAsset(motion.imageUrl, mediaBaseUrl);
  const brollVideoUrl = resolveMediaAsset(motion.videoBrollUrl, mediaBaseUrl);
  const hasBrollBackdrop = Boolean(brollVideoUrl && !primaryImageUrl);
  const [primaryImg, setPrimaryImg] = useState<HTMLImageElement | null>(null);

  useEffect(() => {
    if (!primaryImageUrl || hasLegacyHtmlOnly) {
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
  }, [primaryImageUrl, hasLegacyHtmlOnly]);

  const progress = Math.min(1, frame / Math.max(1, durationInFrames - 1));
  const durationSec = Math.max(0.4, durationInFrames / Math.max(1, fps));

  useLayoutEffect(() => {
    if (hasLegacyHtmlOnly) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawAiMotionSceneToCanvas({
      ctx,
      width: canvas.width,
      height: canvas.height,
      progress,
      durationSec,
      motion,
      style,
      primaryMedia: primaryImg,
      transparentBg: hasBrollBackdrop,
    });
  }, [hasLegacyHtmlOnly, hasBrollBackdrop, progress, durationSec, motion, style, primaryImg]);

  const scopeClass = useMemo(
    () => `rm-scope-${id.replace(/[^a-zA-Z0-9_-]/g, '')}`,
    [id]
  );
  const safeHtml = useMemo(
    () => (hasLegacyHtmlOnly ? sanitizeRuntimeHtml(motion.html || '', mediaBaseUrl) : ''),
    [hasLegacyHtmlOnly, motion.html, mediaBaseUrl]
  );
  const safeCss = useMemo(
    () => (hasLegacyHtmlOnly ? sanitizeRuntimeCss(motion.css || '', scopeClass) : ''),
    [hasLegacyHtmlOnly, motion.css, scopeClass]
  );

  useLayoutEffect(() => {
    if (!hasLegacyHtmlOnly) return;
    const el = htmlContainerRef.current;
    if (!el || typeof el.getAnimations !== 'function') return;
    const currentMs = (frame / fps) * 1000;
    for (const anim of el.getAnimations({ subtree: true })) {
      try {
        anim.pause();
        anim.currentTime = currentMs;
      } catch {
        // Ignore non-scrubbable
      }
    }
  }, [hasLegacyHtmlOnly, frame, fps, safeHtml, safeCss]);

  const isOverlay = motion.mode === 'overlay';
  const subtleCam = interpolate(frame, [0, Math.max(30, durationInFrames)], [1.0, 1.035]);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: isOverlay ? 'transparent' : motion.bgColor || style.cardBgColor || '#17143A',
        overflow: 'hidden',
        pointerEvents: 'none',
      }}
    >
      {hasBrollBackdrop && brollVideoUrl && !isOverlay && (
        <div
          style={{
            position: 'absolute',
            left: splitPip ? '44px' : 0,
            right: splitPip ? '44px' : 0,
            top: splitPip ? '40px' : 0,
            height: splitPip ? '49%' : '100%',
            borderRadius: splitPip ? '36px' : '0px',
            overflow: 'hidden',
            boxShadow: splitPip ? '0 14px 36px rgba(0,0,0,0.35)' : undefined,
          }}
        >
          <OffthreadVideo
            src={brollVideoUrl}
            muted
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              transform: `scale(${subtleCam})`,
            }}
          />
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background:
                'linear-gradient(180deg, rgba(10,10,18,0.22) 0%, rgba(10,10,18,0.48) 100%)',
            }}
          />
        </div>
      )}

      {hasLegacyHtmlOnly ? (
        <>
          <style>{safeCss}</style>
          <div
            ref={htmlContainerRef}
            className={scopeClass}
            style={
              {
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: splitPip ? '55%' : '100%',
                display: 'flex',
                alignItems: isOverlay ? 'flex-start' : 'center',
                justifyContent: 'center',
                paddingTop: isOverlay ? '160px' : '0',
                color: isOverlay ? '#FFFFFF' : '#121114',
                fontFamily: "'Inter', sans-serif",
                transform: isOverlay ? undefined : `scale(${subtleCam})`,
              } as React.CSSProperties
            }
            dangerouslySetInnerHTML={{ __html: safeHtml }}
          />
        </>
      ) : (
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
