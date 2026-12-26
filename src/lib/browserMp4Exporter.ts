import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { ReelCompositionProps, buildContiguousMediaRuns } from '../remotion/ReelComposition';
import { ReelProject, RuntimeMotionCode, TimelineSegment } from '../types/timeline';
import { apiUrl, parseApiJson } from './apiClient';
import { IS_OWNER_LOCAL_MODE } from './appMode';
import {
  drawCanvasCaptions,
  drawCanvasTransition,
  interpolateClamp,
} from './canvasCaptionRenderer';
import { getLocalVideoBlob } from './localMediaStore';

export interface BrowserExportProgress {
  progressPct: number;
  stageLabel: string;
}

export interface BrowserExportResult {
  blob: Blob;
  fileName: string;
  mimeType: string;
  width: number;
  height: number;
  durationSec: number;
}

function getAudioContextCtor(): typeof AudioContext {
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) {
    throw new Error('Your browser does not support audio mixing for export.');
  }
  return Ctor;
}

function getOfflineAudioContextCtor(): typeof OfflineAudioContext {
  const Ctor =
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
      .webkitOfflineAudioContext;
  if (!Ctor) {
    throw new Error('Your browser does not support offline audio mixing.');
  }
  return Ctor;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function escapeXmlAttr(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
}

async function inlineLocalImagesInHtml(html: string): Promise<string> {
  const safeTags = (html || '')
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, '')
    .replace(/\son\w+\s*=\s*(['"]).*?\1/gi, '')
    .replace(/javascript:/gi, '');

  const imgRegex = /<img\b([^>]*)>/gi;
  let result = '';
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = imgRegex.exec(safeTags)) !== null) {
    result += safeTags.slice(lastIndex, match.index);
    lastIndex = match.index + match[0].length;
    const attrs = match[1];
    const srcMatch = /\bsrc\s*=\s*(['"])([^'"]+)\1/i.exec(attrs);
    if (!srcMatch) continue;
    const srcVal = srcMatch[2].trim();

    let resolvedDataUrl = '';
    if (srcVal.startsWith('data:image/')) {
      resolvedDataUrl = srcVal;
    } else if (srcVal.startsWith('/media/') || srcVal.startsWith('blob:')) {
      try {
        const res = await fetch(srcVal.startsWith('/') ? apiUrl(srcVal) : srcVal);
        if (res.ok) {
          const blob = await res.blob();
          resolvedDataUrl = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () =>
              resolve(typeof reader.result === 'string' ? reader.result : '');
            reader.onerror = () => resolve('');
            reader.readAsDataURL(blob);
          });
        }
      } catch {
        resolvedDataUrl = '';
      }
    }

    if (resolvedDataUrl) {
      result += match[0].replace(
        srcMatch[0],
        `src="${escapeXmlAttr(resolvedDataUrl)}"`
      );
    }
  }

  result += safeTags.slice(lastIndex);
  return result;
}

function sanitizeMotionCssForSvg(css: string, scopeClass: string, elapsedMs: number): string {
  const clean = (css || '')
    .replace(/@import[^;]*;/gi, '')
    .replace(/url\((['"]?)https?:\/\/[^)]*\)/gi, 'none')
    .replace(/<\/style>/gi, '');

  const scoped = clean
    .replace(/\b:root\b/g, `.${scopeClass}`)
    .replace(/\bbody\b/g, `.${scopeClass}`)
    .replace(/\bhtml\b/g, `.${scopeClass}`)
    .replace(/(^|[},])\s*\*\s*(?=[,{])/g, `$1 .${scopeClass} *`);

  return `
    .${scopeClass} * {
      box-sizing: border-box;
      animation-delay: -${Math.round(elapsedMs)}ms !important;
      animation-play-state: paused !important;
    }
    .${scopeClass} svg g, .${scopeClass} svg path, .${scopeClass} svg circle, .${scopeClass} svg rect, .${scopeClass} svg polygon {
      transform-box: fill-box;
    }
    ${scoped}
  `;
}

async function rasterizeMotionSnapshot(
  motion: RuntimeMotionCode,
  segId: string,
  progress: number,
  elapsedSec: number
): Promise<HTMLImageElement | null> {
  const scopeClass = `rm-exp-${segId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const inlinedHtml = await inlineLocalImagesInHtml(motion.html);
  const safeCss = sanitizeMotionCssForSvg(motion.css, scopeClass, elapsedSec * 1000);
  const isOverlay = motion.mode === 'overlay';
  const splitPip = motion.mode === 'split_pip';

  const containerStyle = [
    'width:1080px',
    `height:${splitPip ? '1056px' : '1920px'}`,
    'display:flex',
    `align-items:${isOverlay ? 'flex-start' : 'center'}`,
    'justify-content:center',
    `padding-top:${isOverlay ? '160px' : '0px'}`,
    `color:${isOverlay ? '#FFFFFF' : '#121114'}`,
    `background:${isOverlay ? 'transparent' : motion.bgColor || '#121114'}`,
    "font-family:'Inter',system-ui,sans-serif",
    `--p:${progress.toFixed(4)}`,
    `--t:${elapsedSec.toFixed(4)}`,
    'overflow:hidden',
    'position:relative',
  ].join(';');

  const svgMarkup = `
    <svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920">
      <foreignObject x="0" y="0" width="1080" height="1920">
        <div xmlns="http://www.w3.org/1999/xhtml" style="width:1080px;height:1920px;margin:0;padding:0;background:transparent;overflow:hidden;position:relative;">
          <style><![CDATA[${safeCss}]]></style>
          <div class="${scopeClass}" style="${containerStyle}">
            ${inlinedHtml}
          </div>
        </div>
      </foreignObject>
    </svg>
  `.trim();

  const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
  return await new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.onload = async () => {
      try {
        if (typeof img.decode === 'function') {
          await img.decode();
        }
      } catch {
        // Ignore decode warning
      }
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

function drawMotionFallbackCard(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  motion: RuntimeMotionCode,
  splitPip: boolean,
  accentColor: string
) {
  if (motion.mode === 'overlay') return;
  const targetH = splitPip ? height * 0.56 : height;
  ctx.save();
  ctx.fillStyle = motion.bgColor || '#131126';
  ctx.fillRect(0, 0, width, targetH);

  // Crisp subtle editorial grid
  const isDark = /^#(?:0|1|2)[0-9a-f]/i.test((motion.bgColor || '#131126').trim());
  ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(23,20,58,0.07)';
  ctx.lineWidth = 1;
  const step = Math.round((64 * width) / 1080);
  for (let x = 0; x < width; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, targetH);
    ctx.stroke();
  }
  for (let y = 0; y < targetH; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Centered minimal label badge
  const label = (motion.label || 'Highlight').slice(0, 34);
  ctx.font = `800 ${Math.round((42 * width) / 1080)}px 'Montserrat', sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = isDark ? '#FFFFFF' : '#17143A';
  ctx.fillText(label, width / 2, targetH * 0.44);

  ctx.fillStyle = accentColor;
  ctx.fillRect(width * 0.42, targetH * 0.49, width * 0.16, Math.max(4, Math.round((6 * width) / 1080)));
  ctx.restore();
}

async function decodeUrlToAudioBuffer(
  ctx: AudioContext,
  url: string
): Promise<AudioBuffer | null> {
  try {
    const resolved = url.startsWith('/') ? apiUrl(url) : url;
    const res = await fetch(resolved);
    if (!res.ok) return null;
    const arr = await res.arrayBuffer();
    return await ctx.decodeAudioData(arr);
  } catch {
    return null;
  }
}

async function mixProjectMasterAudio(
  project: ReelProject,
  videoBlob: Blob
): Promise<AudioBuffer | null> {
  const AudioCtx = getAudioContextCtor();
  const OfflineCtx = getOfflineAudioContextCtor();
  const sampleRate = 44100;
  const totalSec = Math.max(0.5, project.durationSec);
  const totalSamples = Math.max(1, Math.ceil(totalSec * sampleRate));

  const helperCtx = new AudioCtx();
  try {
    let sourceAudio: AudioBuffer | null = null;
    try {
      const videoArr = await videoBlob.arrayBuffer();
      sourceAudio = await helperCtx.decodeAudioData(videoArr);
    } catch {
      sourceAudio = null;
    }

    const bgmBuffer =
      project.style.bgmEnabled && project.customBgmUrl
        ? await decodeUrlToAudioBuffer(helperCtx, project.customBgmUrl)
        : null;

    const sfxMap = new Map<string, AudioBuffer>();
    if (project.style.sfxEnabled) {
      for (const seg of project.segments) {
        if (seg.customSfxUrl && !sfxMap.has(seg.customSfxUrl)) {
          const decoded = await decodeUrlToAudioBuffer(helperCtx, seg.customSfxUrl);
          if (decoded) sfxMap.set(seg.customSfxUrl, decoded);
        }
      }
    }

    if (!sourceAudio && !bgmBuffer && sfxMap.size === 0) {
      return null;
    }

    const offline = new OfflineCtx(2, totalSamples, sampleRate);

    // 1. Original A-Roll Voice Runs (trimmed cleanly without cut glitches)
    if (sourceAudio) {
      const runs = buildContiguousMediaRuns(project.segments);
      for (const run of runs) {
        const dur = Math.max(0.05, run.endSec - run.startSec);
        const offset = Math.max(0, Math.min(sourceAudio.duration - 0.05, run.sourceStartSec));
        const playableDur = Math.min(dur, Math.max(0.02, sourceAudio.duration - offset));
        const src = offline.createBufferSource();
        src.buffer = sourceAudio;
        const gain = offline.createGain();
        gain.gain.setValueAtTime(1.0, Math.max(0, run.startSec));
        // Tiny 10ms anti-click fade on run boundaries
        gain.gain.setValueAtTime(0.001, Math.max(0, run.startSec));
        gain.gain.linearRampToValueAtTime(1.0, Math.max(0, run.startSec) + 0.01);
        gain.gain.setValueAtTime(1.0, Math.max(0, run.startSec + playableDur - 0.01));
        gain.gain.linearRampToValueAtTime(0.001, run.startSec + playableDur);
        src.connect(gain);
        gain.connect(offline.destination);
        src.start(Math.max(0, run.startSec), offset, playableDur);
      }
    }

    // 2. Looping BGM with auto-ducking & fullscreen highlight swells
    if (bgmBuffer && project.style.bgmEnabled) {
      const bgmSrc = offline.createBufferSource();
      bgmSrc.buffer = bgmBuffer;
      bgmSrc.loop = true;
      const bgmGain = offline.createGain();
      const baseVol = Math.max(0, Math.min(0.45, project.style.bgmVolume ?? 0.09));
      bgmGain.gain.setValueAtTime(baseVol, 0);
      for (const seg of project.segments) {
        const vol =
          seg.type === 'motion_highlight' && seg.runtimeMotion?.mode === 'fullscreen'
            ? Math.min(0.36, baseVol * 1.45)
            : baseVol;
        bgmGain.gain.linearRampToValueAtTime(vol, Math.max(0, seg.startSec + 0.08));
      }
      bgmSrc.connect(bgmGain);
      bgmGain.connect(offline.destination);
      bgmSrc.start(0);
    }

    // 3. Per-beat custom SFX
    if (project.style.sfxEnabled && sfxMap.size > 0) {
      const sfxVol = Math.max(0, Math.min(0.85, project.style.sfxVolume ?? 0.22));
      for (const seg of project.segments) {
        if (!seg.customSfxUrl) continue;
        const sfxBuf = sfxMap.get(seg.customSfxUrl);
        if (!sfxBuf) continue;
        const src = offline.createBufferSource();
        src.buffer = sfxBuf;
        const gain = offline.createGain();
        gain.gain.setValueAtTime(sfxVol, Math.max(0, seg.startSec));
        src.connect(gain);
        gain.connect(offline.destination);
        src.start(Math.max(0, seg.startSec));
      }
    }

    return await offline.startRendering();
  } finally {
    await helperCtx.close().catch(() => {});
  }
}

async function resolveVideoBlobForExport(project: ReelProject): Promise<Blob> {
  const cached = await getLocalVideoBlob(project.id);
  if (cached) return cached;

  const targetUrl =
    project.videoUrl.startsWith('/') ? apiUrl(project.videoUrl) : project.videoUrl;
  const res = await fetch(targetUrl);
  if (!res.ok) {
    throw new Error(
      'Original source video could not be read from your device. Please re-upload your clip.'
    );
  }
  return await res.blob();
}

async function loadHiddenVideoForSeek(blob: Blob): Promise<{
  video: HTMLVideoElement;
  cleanup: () => void;
}> {
  const objUrl = URL.createObjectURL(blob);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.crossOrigin = 'anonymous';
  // Keep inside live GPU compositor viewport at near-zero opacity so mobile Chrome/Safari never throttles frame decodes
  video.style.position = 'fixed';
  video.style.right = '0px';
  video.style.bottom = '0px';
  video.style.width = '2px';
  video.style.height = '2px';
  video.style.opacity = '0.001';
  video.style.pointerEvents = 'none';
  video.style.zIndex = '-1';
  document.body.appendChild(video);

  await new Promise<void>((resolve, reject) => {
    const onLoaded = () => {
      cleanupListeners();
      resolve();
    };
    const onError = () => {
      cleanupListeners();
      reject(new Error('Could not decode local video stream for export.'));
    };
    const cleanupListeners = () => {
      video.removeEventListener('loadeddata', onLoaded);
      video.removeEventListener('error', onError);
    };
    video.addEventListener('loadeddata', onLoaded);
    video.addEventListener('error', onError);
    video.src = objUrl;
    video.load();
  });

  // Prime first frame into GPU texture cache cleanly before export loop starts
  await seekVideoToTime(video, 0.01);

  return {
    video,
    cleanup: () => {
      video.pause();
      video.removeAttribute('src');
      video.remove();
      URL.revokeObjectURL(objUrl);
    },
  };
}

async function waitForDecodedVideoFrame(video: HTMLVideoElement): Promise<void> {
  if (video.readyState >= 2) {
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  } else {
    await sleep(16);
  }
}

async function grabFreshVideoFrameSource(
  video: HTMLVideoElement
): Promise<{ source: CanvasImageSource; vw: number; vh: number; release: () => void }> {
  const vw = video.videoWidth || 1080;
  const vh = video.videoHeight || 1920;
  if (typeof createImageBitmap === 'function' && video.readyState >= 2) {
    try {
      const bmp = await createImageBitmap(video);
      if (bmp && bmp.width > 0) {
        return {
          source: bmp,
          vw: bmp.width,
          vh: bmp.height,
          release: () => {
            try {
              bmp.close();
            } catch {
              // ignore
            }
          },
        };
      }
    } catch {
      // Fallback cleanly to drawing <video> directly
    }
  }
  return { source: video, vw, vh, release: () => {} };
}

async function seekVideoToTime(video: HTMLVideoElement, targetSec: number): Promise<void> {
  const clamped = Math.max(0, Math.min(Math.max(0, (video.duration || 60) - 0.02), targetSec));
  if (Math.abs(video.currentTime - clamped) < 0.004 && video.readyState >= 2) {
    return;
  }
  await new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      video.removeEventListener('seeked', onSeeked);
      clearTimeout(timer);
      resolve();
    };
    const onSeeked = () => finish();
    // Generous 1800ms safety timeout so mobile B-frame GOP decodes never get skipped prematurely
    const timer = window.setTimeout(finish, 1800);
    video.addEventListener('seeked', onSeeked);
    try {
      video.currentTime = clamped;
    } catch {
      finish();
    }
  });
  await waitForDecodedVideoFrame(video);
}

function drawVideoCoverInRect(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  vw: number,
  vh: number,
  dx: number,
  dy: number,
  dw: number,
  dh: number
) {
  const srcRatio = vw / vh;
  const dstRatio = dw / dh;

  let sx = 0;
  let sy = 0;
  let sw = vw;
  let sh = vh;

  if (srcRatio > dstRatio) {
    sw = vh * dstRatio;
    sx = (vw - sw) / 2;
  } else {
    sh = vw / dstRatio;
    sy = (vh - sh) / 2;
  }

  ctx.drawImage(source, sx, sy, sw, sh, dx, dy, dw, dh);
}

function drawRoundedTopRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function renderCompositeFrame(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  frameIdx: number;
  fps: number;
  project: ReelProject;
  videoSource: CanvasImageSource;
  videoW: number;
  videoH: number;
  motionSnapshots: Map<string, HTMLImageElement[]>;
}) {
  const { ctx, width, height, frameIdx, fps, project, videoSource, videoW, videoH, motionSnapshots } =
    params;
  const sec = frameIdx / fps;
  const activeSeg: TimelineSegment =
    project.segments.find((s) => sec >= s.startSec - 0.001 && sec < s.endSec) ||
    project.segments[project.segments.length - 1];

  const motion = activeSeg?.runtimeMotion;
  const isFullscreenMotion = Boolean(
    activeSeg?.type === 'motion_highlight' && motion?.mode === 'fullscreen'
  );
  const isSplitPip = Boolean(
    activeSeg?.type === 'motion_highlight' && motion?.mode === 'split_pip'
  );
  const isOverlayMotion = Boolean(
    activeSeg?.type === 'motion_highlight' && motion?.mode === 'overlay'
  );

  const segStartFrame = Math.round((activeSeg?.startSec ?? 0) * fps);
  const segDurFrames = Math.max(
    1,
    Math.round(((activeSeg?.endSec ?? project.durationSec) - (activeSeg?.startSec ?? 0)) * fps)
  );
  const localFrame = Math.max(0, frameIdx - segStartFrame);
  const segProgress = Math.min(1, localFrame / Math.max(1, segDurFrames));

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#0A0A0C';
  ctx.fillRect(0, 0, width, height);

  const pickMotionSnapshot = (seg: TimelineSegment): HTMLImageElement | null => {
    const imgs = motionSnapshots.get(seg.id);
    if (!imgs || imgs.length === 0) return null;
    const idx = Math.min(imgs.length - 1, Math.floor(segProgress * imgs.length));
    return imgs[idx] || imgs[0] || null;
  };

  // LAYER 1: Fullscreen or Split-PiP Motion Background
  if ((isFullscreenMotion || isSplitPip) && motion) {
    const snap = pickMotionSnapshot(activeSeg);
    const camScale = 1 + 0.035 * segProgress;
    if (snap) {
      ctx.save();
      ctx.translate(width / 2, (isSplitPip ? height * 0.275 : height / 2));
      ctx.scale(camScale, camScale);
      ctx.translate(-width / 2, -(isSplitPip ? height * 0.275 : height / 2));
      ctx.drawImage(snap, 0, 0, width, height);
      ctx.restore();
    } else {
      drawMotionFallbackCard(
        ctx,
        width,
        height,
        motion,
        isSplitPip,
        project.style.primaryAccent || '#6B2CF5'
      );
    }
  }

  // LAYER 2: Speaker Video (Fullscreen A-Roll or Split-PiP Bottom Card)
  if (!isFullscreenMotion) {
    if (isSplitPip) {
      const marginX = Math.round((40 * width) / 1080);
      const pipTop = Math.round(height * 0.55);
      const pipH = height - pipTop;
      const pipW = width - marginX * 2;
      const radius = Math.round((54 * width) / 1080);

      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.28)';
      ctx.shadowBlur = Math.round((45 * width) / 1080);
      ctx.shadowOffsetY = -Math.round((12 * width) / 1080);
      ctx.fillStyle = '#0A0A0C';
      drawRoundedTopRect(ctx, marginX, pipTop, pipW, pipH, radius);
      ctx.fill();
      ctx.restore();

      ctx.save();
      drawRoundedTopRect(ctx, marginX, pipTop, pipW, pipH, radius);
      ctx.clip();
      ctx.filter = 'contrast(1.05) saturate(1.06)';
      drawVideoCoverInRect(ctx, videoSource, videoW, videoH, marginX, pipTop, pipW, pipH);
      ctx.filter = 'none';
      ctx.restore();
    } else {
      const zoomFrom = activeSeg?.zoomFrom ?? 1.0;
      const zoomTo = activeSeg?.zoomTo ?? 1.04;
      const panFrom = activeSeg?.panXFrom ?? 0;
      const panTo = activeSeg?.panXTo ?? 0;
      const scale = interpolateClamp(localFrame, [0, segDurFrames], [zoomFrom, zoomTo]);
      const panX = (interpolateClamp(localFrame, [0, segDurFrames], [panFrom, panTo]) * width) / 1080;

      ctx.save();
      ctx.translate(width * 0.5 + panX, height * 0.42);
      ctx.scale(scale, scale);
      ctx.translate(-width * 0.5, -height * 0.42);
      ctx.filter = 'contrast(1.05) saturate(1.06)';
      drawVideoCoverInRect(ctx, videoSource, videoW, videoH, 0, 0, width, height);
      ctx.filter = 'none';
      ctx.restore();

      // Cinematic dark gradient vignette for caption pop
      const grad = ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, 'rgba(0,0,0,0.12)');
      grad.addColorStop(0.36, 'rgba(0,0,0,0)');
      grad.addColorStop(0.85, 'rgba(0,0,0,0.44)');
      grad.addColorStop(1, 'rgba(0,0,0,0.62)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    }
  }

  // LAYER 3A: Overlay Floating Motion Graphic
  if (isOverlayMotion && motion) {
    const snap = pickMotionSnapshot(activeSeg);
    if (snap) {
      ctx.drawImage(snap, 0, 0, width, height);
    }
  }

  // LAYER 3B: Mixed Typography Kinetic Captions
  if (activeSeg && activeSeg.words.length > 0) {
    drawCanvasCaptions({
      ctx,
      canvasWidth: width,
      canvasHeight: height,
      words: activeSeg.words,
      segmentStartSec: activeSeg.startSec,
      currentSec: sec,
      fps,
      style: project.style,
      splitPip: isSplitPip,
      fullscreenMotion: isFullscreenMotion,
      fullscreenBgColor: motion?.bgColor,
      animationOverride: activeSeg.captionAnimation,
    });
  }

  // LAYER 3C: Segment Entry Transition
  if (activeSeg && activeSeg.transitionIn !== 'none') {
    drawCanvasTransition({
      ctx,
      width,
      height,
      localFrame,
      type: activeSeg.transitionIn,
      accentColor: project.style.primaryAccent || '#6B2CF5',
    });
  }
}

async function resolveSupportedVideoConfig(preferredHigh: boolean): Promise<{
  width: number;
  height: number;
  codec: string;
  bitrate: number;
} | null> {
  if (typeof VideoEncoder === 'undefined') return null;

  const candidates = preferredHigh
    ? [
        { width: 1080, height: 1920, codec: 'avc1.4d002a', bitrate: 6_500_000 },
        { width: 1080, height: 1920, codec: 'avc1.42E028', bitrate: 6_000_000 },
        { width: 720, height: 1280, codec: 'avc1.4d001f', bitrate: 3_800_000 },
        { width: 720, height: 1280, codec: 'avc1.42E01E', bitrate: 3_500_000 },
      ]
    : [
        { width: 720, height: 1280, codec: 'avc1.4d001f', bitrate: 3_800_000 },
        { width: 720, height: 1280, codec: 'avc1.42E01E', bitrate: 3_500_000 },
      ];

  for (const cand of candidates) {
    try {
      const support = await VideoEncoder.isConfigSupported({
        codec: cand.codec,
        width: cand.width,
        height: cand.height,
        bitrate: cand.bitrate,
        framerate: 30,
      });
      if (support.supported) {
        return cand;
      }
    } catch {
      // Try next H.264 profile
    }
  }
  return null;
}

async function resolveSupportedAudioConfig(
  sampleRate: number,
  numberOfChannels: number
): Promise<boolean> {
  if (typeof AudioEncoder === 'undefined' || typeof AudioData === 'undefined') return false;
  try {
    const support = await AudioEncoder.isConfigSupported({
      codec: 'mp4a.40.2',
      sampleRate,
      numberOfChannels,
      bitrate: 128_000,
    });
    return Boolean(support.supported);
  } catch {
    return false;
  }
}

async function exportViaMediaRecorderFallback(params: {
  project: ReelProject;
  video: HTMLVideoElement;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  motionSnapshots: Map<string, HTMLImageElement[]>;
  mixedAudio: AudioBuffer | null;
  onProgress: (p: BrowserExportProgress) => void;
}): Promise<BrowserExportResult> {
  const { project, video, canvas, ctx, motionSnapshots, mixedAudio, onProgress } = params;
  const fps = 30;
  const totalSec = Math.max(0.5, project.durationSec);
  const totalFrames = Math.max(1, Math.ceil(totalSec * fps));

  const stream = canvas.captureStream(fps);
  let audioCtx: AudioContext | null = null;
  if (mixedAudio) {
    const AudioCtx = getAudioContextCtor();
    audioCtx = new AudioCtx();
    const dest = audioCtx.createMediaStreamDestination();
    const src = audioCtx.createBufferSource();
    src.buffer = mixedAudio;
    src.connect(dest);
    for (const track of dest.stream.getAudioTracks()) {
      stream.addTrack(track);
    }
    src.start(0);
  }

  const mimeType = MediaRecorder.isTypeSupported('video/mp4')
    ? 'video/mp4'
    : MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
    ? 'video/webm;codecs=vp9,opus'
    : 'video/webm';

  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 4_200_000,
  });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const donePromise = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
  });

  recorder.start(250);
  const startWall = performance.now();

  for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
    const sec = frameIdx / fps;
    const activeSeg =
      project.segments.find((s) => sec >= s.startSec - 0.001 && sec < s.endSec) ||
      project.segments[project.segments.length - 1];
    const isFullscreenMotion =
      activeSeg?.type === 'motion_highlight' && activeSeg.runtimeMotion?.mode === 'fullscreen';
    const sourceSec = activeSeg
      ? activeSeg.sourceStartSec + Math.max(0, sec - activeSeg.startSec)
      : sec;

    if (!isFullscreenMotion) {
      await seekVideoToTime(video, sourceSec);
    }
    const frameGrab = isFullscreenMotion
      ? { source: video, vw: 1080, vh: 1920, release: () => {} }
      : await grabFreshVideoFrameSource(video);
    try {
      renderCompositeFrame({
        ctx,
        width: canvas.width,
        height: canvas.height,
        frameIdx,
        fps,
        project,
        videoSource: frameGrab.source,
        videoW: frameGrab.vw,
        videoH: frameGrab.vh,
        motionSnapshots,
      });
    } finally {
      frameGrab.release();
    }

    const targetElapsedMs = ((frameIdx + 1) / fps) * 1000;
    const actualElapsedMs = performance.now() - startWall;
    if (targetElapsedMs > actualElapsedMs) {
      await sleep(targetElapsedMs - actualElapsedMs);
    }

    onProgress({
      progressPct: Math.min(98, Math.round(((frameIdx + 1) / totalFrames) * 90) + 8),
      stageLabel: 'Finalizing Reel export on your device...',
    });
  }

  recorder.stop();
  const blob = await donePromise;
  await audioCtx?.close().catch(() => {});

  const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
  const safeName = project.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'zingai-reel';
  return {
    blob,
    fileName: `${safeName}.${ext}`,
    mimeType,
    width: canvas.width,
    height: canvas.height,
    durationSec: totalSec,
  };
}

/**
 * Verifies user payment unlock on Vercel/server, then renders final 1080x1920 MP4
 * entirely on the user's own device using WebCodecs + mp4-muxer (no server timeouts).
 */
export async function exportReelInBrowser(params: {
  project: ReelProject;
  accessToken?: string | null;
  onProgress: (p: BrowserExportProgress) => void;
}): Promise<BrowserExportResult> {
  const { project, accessToken, onProgress } = params;

  onProgress({ progressPct: 3, stageLabel: 'Verifying export unlock...' });

  if (!IS_OWNER_LOCAL_MODE) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    }
    const verifyRes = await fetch(apiUrl('/api/render-verify'), {
      method: 'POST',
      headers,
      body: JSON.stringify({
        projectId: project.id,
        unlockToken: project.paidUnlockToken,
        durationSec: project.sourceDurationSec || project.durationSec,
      }),
    });
    await parseApiJson<{ ok: boolean }>(
      verifyRes,
      'Please unlock this video export in Billing before downloading.'
    );
  }

  onProgress({ progressPct: 8, stageLabel: 'Loading fonts & motion graphics...' });
  if (document.fonts?.ready) {
    await document.fonts.ready.catch(() => {});
  }

  const videoBlob = await resolveVideoBlobForExport(project);

  // Pre-rasterize motion graphics at 4 crisp keyframe checkpoints per motion segment (CORS-safe)
  const motionSnapshots = new Map<string, HTMLImageElement[]>();
  const motionSegs = project.segments.filter(
    (s) => s.type === 'motion_highlight' && s.runtimeMotion
  );
  for (let i = 0; i < motionSegs.length; i++) {
    const seg = motionSegs[i];
    if (!seg.runtimeMotion) continue;
    const dur = Math.max(0.4, seg.endSec - seg.startSec);
    const checkpoints = [0.08, 0.36, 0.68, 0.94];
    const imgs: HTMLImageElement[] = [];
    for (const p of checkpoints) {
      const img = await rasterizeMotionSnapshot(seg.runtimeMotion, seg.id, p, dur * p);
      if (img) imgs.push(img);
    }
    if (imgs.length > 0) {
      motionSnapshots.set(seg.id, imgs);
    }
  }

  onProgress({ progressPct: 16, stageLabel: 'Mixing voice, music & sound effects...' });
  const mixedAudio = await mixProjectMasterAudio(project, videoBlob);

  const isSmallMobile =
    typeof navigator !== 'undefined' &&
    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const videoCfg = await resolveSupportedVideoConfig(!isSmallMobile);

  const targetW = videoCfg?.width ?? 720;
  const targetH = videoCfg?.height ?? 1280;

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas for video export.');
  }

  const { video, cleanup } = await loadHiddenVideoForSeek(videoBlob);
  try {
    if (!videoCfg) {
      onProgress({ progressPct: 22, stageLabel: 'Rendering Reel on your device...' });
      return await exportViaMediaRecorderFallback({
        project,
        video,
        canvas,
        ctx,
        motionSnapshots,
        mixedAudio,
        onProgress,
      });
    }

    const fps = 30;
    const totalSec = Math.max(0.5, project.durationSec);
    const totalFrames = Math.max(1, Math.ceil(totalSec * fps));
    const useAac = mixedAudio
      ? await resolveSupportedAudioConfig(mixedAudio.sampleRate, mixedAudio.numberOfChannels)
      : false;

    const muxer = new Muxer({
      target: new ArrayBufferTarget(),
      video: {
        codec: 'avc',
        width: targetW,
        height: targetH,
      },
      ...(useAac && mixedAudio
        ? {
            audio: {
              codec: 'aac',
              sampleRate: mixedAudio.sampleRate,
              numberOfChannels: mixedAudio.numberOfChannels,
            },
          }
        : {}),
      fastStart: 'in-memory',
      firstTimestampBehavior: 'offset',
    });

    let encoderError: Error | null = null;
    const videoEncoder = new VideoEncoder({
      output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
      error: (err) => {
        encoderError = err instanceof Error ? err : new Error(String(err));
      },
    });

    videoEncoder.configure({
      codec: videoCfg.codec,
      width: targetW,
      height: targetH,
      bitrate: videoCfg.bitrate,
      framerate: fps,
    });

    let audioEncoder: AudioEncoder | null = null;
    if (useAac && mixedAudio) {
      audioEncoder = new AudioEncoder({
        output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
        error: (err) => {
          encoderError = err instanceof Error ? err : new Error(String(err));
        },
      });
      audioEncoder.configure({
        codec: 'mp4a.40.2',
        sampleRate: mixedAudio.sampleRate,
        numberOfChannels: mixedAudio.numberOfChannels,
        bitrate: 128_000,
      });
    }

    onProgress({ progressPct: 22, stageLabel: 'Encoding HD frames on your device...' });

    const frameDurationUs = Math.round(1_000_000 / fps);
    for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
      if (encoderError) throw encoderError;

      while (videoEncoder.encodeQueueSize > 4) {
        await sleep(8);
      }

      const sec = frameIdx / fps;
      const activeSeg =
        project.segments.find((s) => sec >= s.startSec - 0.001 && sec < s.endSec) ||
        project.segments[project.segments.length - 1];
      const isFullscreenMotion =
        activeSeg?.type === 'motion_highlight' && activeSeg.runtimeMotion?.mode === 'fullscreen';
      const sourceSec = activeSeg
        ? activeSeg.sourceStartSec + Math.max(0, sec - activeSeg.startSec)
        : sec;

      if (!isFullscreenMotion) {
        await seekVideoToTime(video, sourceSec);
      }
      const frameGrab = isFullscreenMotion
        ? { source: video, vw: 1080, vh: 1920, release: () => {} }
        : await grabFreshVideoFrameSource(video);
      try {
        renderCompositeFrame({
          ctx,
          width: targetW,
          height: targetH,
          frameIdx,
          fps,
          project,
          videoSource: frameGrab.source,
          videoW: frameGrab.vw,
          videoH: frameGrab.vh,
          motionSnapshots,
        });
      } finally {
        frameGrab.release();
      }

      const vf = new VideoFrame(canvas, {
        timestamp: frameIdx * frameDurationUs,
        duration: frameDurationUs,
      });
      videoEncoder.encode(vf, { keyFrame: frameIdx % 30 === 0 });
      vf.close();

      if (frameIdx % 4 === 0) {
        const pct = Math.min(88, 22 + Math.round(((frameIdx + 1) / totalFrames) * 66));
        onProgress({
          progressPct: pct,
          stageLabel: `Encoding ${targetW}×${targetH} (${frameIdx + 1}/${totalFrames} frames)...`,
        });
        await sleep(0);
      }
    }

    await videoEncoder.flush();
    videoEncoder.close();

    // Encode mixed stereo AAC track in crisp 1024-sample frames
    if (audioEncoder && mixedAudio) {
      onProgress({ progressPct: 91, stageLabel: 'Encoding studio audio mix...' });
      const chCount = mixedAudio.numberOfChannels;
      const sr = mixedAudio.sampleRate;
      const totalSamples = mixedAudio.length;
      const chunkFrames = 1024;
      const chArrays = Array.from({ length: chCount }, (_, ch) => mixedAudio.getChannelData(ch));

      for (let offset = 0; offset < totalSamples; offset += chunkFrames) {
        if (encoderError) throw encoderError;
        while (audioEncoder.encodeQueueSize > 8) {
          await sleep(5);
        }
        const count = Math.min(chunkFrames, totalSamples - offset);
        const planar = new Float32Array(count * chCount);
        for (let ch = 0; ch < chCount; ch++) {
          planar.set(chArrays[ch].subarray(offset, offset + count), ch * count);
        }

        const audioData = new AudioData({
          format: 'f32-planar',
          sampleRate: sr,
          numberOfFrames: count,
          numberOfChannels: chCount,
          timestamp: Math.round((offset / sr) * 1_000_000),
          data: planar,
        });
        audioEncoder.encode(audioData);
        audioData.close();
      }

      await audioEncoder.flush();
      audioEncoder.close();
    }

    onProgress({ progressPct: 97, stageLabel: 'Packaging MP4 file...' });
    muxer.finalize();
    const { buffer } = muxer.target;
    const mp4Blob = new Blob([buffer], { type: 'video/mp4' });
    const safeName = project.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'zingai-reel';

    return {
      blob: mp4Blob,
      fileName: `${safeName}.mp4`,
      mimeType: 'video/mp4',
      width: targetW,
      height: targetH,
      durationSec: totalSec,
    };
  } finally {
    cleanup();
  }
}

export type _UnusedReelCompositionCheck = ReelCompositionProps;
