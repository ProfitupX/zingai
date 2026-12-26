import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { apiUrl } from '../../lib/apiClient';
import { drawVisualTemplateToCanvas } from '../../lib/visualTemplateEngine';
import { DEFAULT_STYLE_DNA, RuntimeMotionCode, StyleDNA } from '../../types/timeline';

interface RuntimeMotionFrameProps {
  id: string;
  motion: RuntimeMotionCode;
  style?: StyleDNA;
  splitPip?: boolean;
  mediaBaseUrl?: string;
}

/** Strips unsafe scripts/handlers, blocks arbitrary remote hotlinks, and resolves local /media assets for Remotion */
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

  // Replace global selectors so AI styles never leak out to the Studio editor UI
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

/**
 * Fallback renderer for legacy saved projects that stored templateId without HTML/CSS code.
 */
const LegacyTemplateCanvasFallback: React.FC<{
  motion: RuntimeMotionCode;
  style: StyleDNA;
  progress: number;
  durationSec: number;
  mediaBaseUrl?: string;
}> = ({ motion, style, progress, durationSec, mediaBaseUrl }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const primaryImageUrl = resolveMediaAsset(motion.imageUrl, mediaBaseUrl);
  const secondaryImageUrl = resolveMediaAsset(motion.secondaryImageUrl, mediaBaseUrl);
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

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawVisualTemplateToCanvas({
      ctx,
      width: canvas.width,
      height: canvas.height,
      progress,
      durationSec,
      motion,
      style,
      primaryMedia: primaryImg,
      primaryMediaW: primaryImg?.naturalWidth || 720,
      primaryMediaH: primaryImg?.naturalHeight || 720,
      secondaryMedia: secondaryImg,
      secondaryMediaW: secondaryImg?.naturalWidth || 720,
      secondaryMediaH: secondaryImg?.naturalHeight || 720,
    });
  }, [progress, durationSec, motion, style, primaryImg, secondaryImg]);

  return (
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
  );
};

export const RuntimeMotionFrame: React.FC<RuntimeMotionFrameProps> = ({
  id,
  motion,
  style = DEFAULT_STYLE_DNA,
  splitPip = false,
  mediaBaseUrl,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const containerRef = useRef<HTMLDivElement>(null);

  const hasCustomHtmlMotion = Boolean(motion.html && motion.html.trim());
  const scopeClass = useMemo(
    () => `rm-scope-${id.replace(/[^a-zA-Z0-9_-]/g, '')}`,
    [id]
  );

  const safeHtml = useMemo(
    () => sanitizeRuntimeHtml(motion.html || '', mediaBaseUrl),
    [motion.html, mediaBaseUrl]
  );
  const safeCss = useMemo(
    () => sanitizeRuntimeCss(motion.css || '', scopeClass),
    [motion.css, scopeClass]
  );

  // Sync every CSS @keyframe animation deterministically to Remotion's exact frame
  useLayoutEffect(() => {
    if (!hasCustomHtmlMotion) return;
    const el = containerRef.current;
    if (!el || typeof el.getAnimations !== 'function') return;
    const currentMs = (frame / fps) * 1000;
    const anims = el.getAnimations({ subtree: true });
    for (const anim of anims) {
      try {
        anim.pause();
        anim.currentTime = currentMs;
      } catch {
        // Ignore non-scrubbable animations
      }
    }
  }, [hasCustomHtmlMotion, frame, fps, safeHtml, safeCss]);

  const progress = Math.min(1, frame / Math.max(1, durationInFrames - 1));
  const durationSec = Math.max(0.4, durationInFrames / Math.max(1, fps));
  const subtleCam = interpolate(frame, [0, Math.max(30, durationInFrames)], [1.0, 1.035]);
  const isOverlay = motion.mode === 'overlay';

  return (
    <AbsoluteFill
      style={{
        backgroundColor: isOverlay ? 'transparent' : motion.bgColor || style.cardBgColor || '#17143A',
        overflow: 'hidden',
        pointerEvents: 'none',
      }}
    >
      {hasCustomHtmlMotion ? (
        <>
          <style>{safeCss}</style>
          <div
            ref={containerRef}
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
                '--p': progress.toFixed(4),
                '--t': (frame / fps).toFixed(4),
              } as React.CSSProperties
            }
            dangerouslySetInnerHTML={{ __html: safeHtml }}
          />
        </>
      ) : (
        <LegacyTemplateCanvasFallback
          motion={motion}
          style={style}
          progress={progress}
          durationSec={durationSec}
          mediaBaseUrl={mediaBaseUrl}
        />
      )}
    </AbsoluteFill>
  );
};
