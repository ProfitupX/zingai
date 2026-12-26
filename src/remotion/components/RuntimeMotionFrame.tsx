import React, { useLayoutEffect, useMemo, useRef } from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { RuntimeMotionCode } from '../../types/timeline';

interface RuntimeMotionFrameProps {
  id: string;
  motion: RuntimeMotionCode;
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
    const isSafeLocal =
      srcVal.startsWith('data:image/') ||
      srcVal.startsWith('/media/') ||
      /^http:\/\/(127\.0\.0\.1|localhost):\d+\/media\//i.test(srcVal);
    if (!isSafeLocal) return '';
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

export const RuntimeMotionFrame: React.FC<RuntimeMotionFrameProps> = ({
  id,
  motion,
  splitPip = false,
  mediaBaseUrl,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const containerRef = useRef<HTMLDivElement>(null);

  const scopeClass = useMemo(
    () => `rm-scope-${id.replace(/[^a-zA-Z0-9_-]/g, '')}`,
    [id]
  );

  const safeHtml = useMemo(
    () => sanitizeRuntimeHtml(motion.html, mediaBaseUrl),
    [motion.html, mediaBaseUrl]
  );
  const safeCss = useMemo(
    () => sanitizeRuntimeCss(motion.css, scopeClass),
    [motion.css, scopeClass]
  );

  // Sync every CSS @keyframe animation deterministically to Remotion's exact frame
  useLayoutEffect(() => {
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
  }, [frame, fps, safeHtml, safeCss]);

  const progress = Math.min(1, frame / Math.max(1, durationInFrames - 1));
  const subtleCam = interpolate(frame, [0, Math.max(30, durationInFrames)], [1.0, 1.035]);
  const isOverlay = motion.mode === 'overlay';

  return (
    <AbsoluteFill
      style={{
        backgroundColor: isOverlay ? 'transparent' : motion.bgColor || '#121114',
        overflow: 'hidden',
        pointerEvents: 'none',
      }}
    >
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
    </AbsoluteFill>
  );
};
