import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { ReelCompositionProps, buildContiguousMediaRuns } from '../remotion/ReelComposition';
import { ReelProject, RuntimeMotionCode, TimelineSegment } from '../types/timeline';
import { apiUrl, parseApiJson } from './apiClient';
import { drawAiMotionSceneToCanvas } from './aiMotionRenderer';
import { IS_OWNER_LOCAL_MODE } from './appMode';
import {
  computeSegmentCameraTransform,
  drawCanvasCaptions,
  interpolateClamp,
} from './canvasCaptionRenderer';
import { getLocalVideoBlob } from './localMediaStore';
import {
  buildCssFilterForVisualEffect,
  drawOverlayTrackItemsToCanvas,
  drawRuntimeTransitionEffect,
  drawRuntimeVisualEffectOverlay,
} from './runtimeEffectsRenderer';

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

interface LoadedBeatAssets {
  primaryImg: HTMLImageElement | null;
  secondaryImg: HTMLImageElement | null;
  brollVideo: { video: HTMLVideoElement; cleanup: () => void } | null;
  htmlSnapshots: HTMLImageElement[];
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

async function loadImageAsset(url: string | undefined): Promise<HTMLImageElement | null> {
  if (!url) return null;
  const resolved =
    url.startsWith('/') && !url.startsWith('//') ? apiUrl(url) : url.trim();
  return await new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = async () => {
      try {
        if (typeof img.decode === 'function') await img.decode();
      } catch {
        // Ignore decode warning
      }
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = resolved;
  });
}

async function loadBrollVideoAsset(
  url: string | undefined
): Promise<{ video: HTMLVideoElement; cleanup: () => void } | null> {
  if (!url) return null;
  try {
    const resolved =
      url.startsWith('/') && !url.startsWith('//') ? apiUrl(url) : url.trim();
    const res = await fetch(resolved);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await loadHiddenVideoForSeek(blob);
  } catch {
    return null;
  }
}

function escapeXmlAttr(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
}

function toXmlSafeHtml(html: string): string {
  if (typeof DOMParser === 'undefined' || typeof XMLSerializer === 'undefined') {
    return html;
  }
  try {
    const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
    const serializer = new XMLSerializer();
    let out = '';
    doc.body.childNodes.forEach((node) => {
      let s = serializer.serializeToString(node);
      // Remove redundant xmlns attribute emitted on root HTML nodes inside DOMParser
      s = s.replace(/\s+xmlns="http:\/\/www\.w3\.org\/1999\/xhtml"/gi, '');
      out += s;
    });
    return out || html;
  } catch {
    return html;
  }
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
    } else if (
      srcVal.startsWith('/media/') ||
      srcVal.startsWith('/api/') ||
      srcVal.startsWith('blob:') ||
      /^https?:\/\//i.test(srcVal)
    ) {
      try {
        const fetchTarget = srcVal.startsWith('/') ? apiUrl(srcVal) : srcVal;
        const res = await fetch(fetchTarget);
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
  return toXmlSafeHtml(result);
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
  preparedHtml: string,
  segId: string,
  progress: number,
  elapsedSec: number
): Promise<HTMLImageElement | null> {
  const scopeClass = `rm-exp-${segId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const safeCss = sanitizeMotionCssForSvg(motion.css || '', scopeClass, elapsedSec * 1000);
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
    `background:${isOverlay ? 'transparent' : motion.bgColor || '#17143A'}`,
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
            ${preparedHtml}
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
        if (typeof img.decode === 'function') await img.decode();
      } catch {
        // Ignore decode warning
      }
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

async function preloadBeatVisualAssets(
  project: ReelProject,
  isSmallMobile: boolean
): Promise<Map<string, LoadedBeatAssets>> {
  const assetsMap = new Map<string, LoadedBeatAssets>();
  const motionSegs = project.segments.filter(
    (s) => s.type === 'motion_highlight' && s.runtimeMotion
  );

  await Promise.all(
    motionSegs.map(async (seg) => {
      const m = seg.runtimeMotion!;
      const [primaryImg, secondaryImg, brollVideo] = await Promise.all([
        loadImageAsset(m.imageUrl),
        loadImageAsset(m.secondaryImageUrl),
        m.videoBrollUrl && !m.imageUrl
          ? loadBrollVideoAsset(m.videoBrollUrl)
          : Promise.resolve(null),
      ]);

      let htmlSnapshots: HTMLImageElement[] = [];
      if (!m.aiScene && m.html && m.html.trim()) {
        const preparedHtml = await inlineLocalImagesInHtml(m.html);
        const segDur = Math.max(0.4, seg.endSec - seg.startSec);
        const sampleCount = isSmallMobile ? 10 : 16;
        const indices = Array.from({ length: sampleCount }, (_, idx) => idx);
        const shots = await Promise.all(
          indices.map((idx) => {
            const p = idx / Math.max(1, sampleCount - 1);
            return rasterizeMotionSnapshot(m, preparedHtml, seg.id, p, p * segDur);
          })
        );
        htmlSnapshots = shots.filter((img): img is HTMLImageElement => Boolean(img));
      }

      assetsMap.set(seg.id, { primaryImg, secondaryImg, brollVideo, htmlSnapshots });
    })
  );

  return assetsMap;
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

    if (sourceAudio) {
      const runs = buildContiguousMediaRuns(project.segments);
      for (const run of runs) {
        const repSeg = run.segments[0];
        const rate = Math.max(0.5, Math.min(2, repSeg?.playbackRate ?? 1));
        const clipVol = repSeg?.muted ? 0 : Math.max(0, Math.min(2, repSeg?.volume ?? 1));
        if (clipVol <= 0.001) continue;

        const dur = Math.max(0.05, run.endSec - run.startSec);
        const offset = Math.max(0, Math.min(sourceAudio.duration - 0.05, run.sourceStartSec));
        const maxSourceSpan = Math.max(0.02, sourceAudio.duration - offset);
        const timelineDur = Math.min(dur, maxSourceSpan / rate);
        const src = offline.createBufferSource();
        src.buffer = sourceAudio;
        src.playbackRate.value = rate;
        const gain = offline.createGain();
        const t0 = Math.max(0, run.startSec);
        gain.gain.setValueAtTime(0.001, t0);
        gain.gain.linearRampToValueAtTime(clipVol, t0 + 0.01);
        gain.gain.setValueAtTime(clipVol, Math.max(t0 + 0.01, t0 + timelineDur - 0.01));
        gain.gain.linearRampToValueAtTime(0.001, t0 + timelineDur);
        src.connect(gain);
        gain.connect(offline.destination);
        src.start(t0, offset, maxSourceSpan);
      }
    }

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

    if (project.style.sfxEnabled && sfxMap.size > 0) {
      const sfxVol = Math.max(0.28, Math.min(0.85, project.style.sfxVolume ?? 0.42));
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
      reject(new Error('Could not decode video stream for export.'));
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
    const timer = window.setTimeout(finish, 1800);
    video.addEventListener('seeked', onSeeked);
    try {
      video.currentTime = clamped;
    } catch {
      finish();
    }
  });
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
      // Fallback to direct <video>
    }
  }
  return { source: video, vw, vh, release: () => {} };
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
  activeSeg: TimelineSegment;
  videoSource: CanvasImageSource;
  videoW: number;
  videoH: number;
  brollSource?: CanvasImageSource | null;
  brollW?: number;
  brollH?: number;
  beatAssets?: LoadedBeatAssets;
}) {
  const {
    ctx,
    width,
    height,
    frameIdx,
    fps,
    project,
    activeSeg,
    videoSource,
    videoW,
    videoH,
    brollSource,
    brollW,
    brollH,
    beatAssets,
  } = params;

  const sec = frameIdx / fps;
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

  const segDurSec = Math.max(0.4, (activeSeg?.endSec ?? project.durationSec) - (activeSeg?.startSec ?? 0));
  const segStartFrame = Math.round((activeSeg?.startSec ?? 0) * fps);
  const segDurFrames = Math.max(1, Math.round(segDurSec * fps));
  const localFrame = Math.max(0, frameIdx - segStartFrame);
  const segProgress = Math.min(1, localFrame / Math.max(1, segDurFrames));

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#0A0A0C';
  ctx.fillRect(0, 0, width, height);

  const drawNativeVisualTemplate = () => {
    if (!motion) return;
    if (!motion.aiScene && beatAssets?.htmlSnapshots && beatAssets.htmlSnapshots.length > 0 && motion.html?.trim()) {
      const snapIdx = Math.min(
        beatAssets.htmlSnapshots.length - 1,
        Math.floor(segProgress * beatAssets.htmlSnapshots.length)
      );
      const snap = beatAssets.htmlSnapshots[snapIdx];
      if (snap) {
        if (motion.mode !== 'overlay') {
          ctx.fillStyle = motion.bgColor || project.style.cardBgColor || '#17143A';
          ctx.fillRect(0, 0, width, height);
        }
        const subtleScale = motion.mode === 'overlay' ? 1 : 1 + segProgress * 0.035;
        ctx.save();
        ctx.translate(width / 2, height / 2);
        ctx.scale(subtleScale, subtleScale);
        ctx.drawImage(snap, -width / 2, -height / 2, width, height);
        ctx.restore();
        return;
      }
    }

    const hasBrollBackdrop = Boolean(brollSource && !beatAssets?.primaryImg && motion.mode !== 'overlay');
    if (hasBrollBackdrop && brollSource) {
      ctx.fillStyle = motion.bgColor || project.style.cardBgColor || '#17143A';
      ctx.fillRect(0, 0, width, height);

      const subtleScale = 1 + segProgress * 0.04;
      if (motion.mode === 'split_pip') {
        const bx = Math.round((44 * width) / 1080);
        const bw = width - bx * 2;
        const by = Math.round((40 * height) / 1920);
        const bh = Math.round(height * 0.49);
        const br = Math.round((36 * width) / 1080);
        ctx.save();
        drawRoundedTopRect(ctx, bx, by, bw, bh, br);
        ctx.clip();
        ctx.translate(bx + bw / 2, by + bh / 2);
        ctx.scale(subtleScale, subtleScale);
        ctx.translate(-(bx + bw / 2), -(by + bh / 2));
        drawVideoCoverInRect(ctx, brollSource, brollW || 720, brollH || 1280, bx, by, bw, bh);
        ctx.fillStyle = 'rgba(10,10,18,0.34)';
        ctx.fillRect(bx, by, bw, bh);
        ctx.restore();
      } else {
        ctx.save();
        ctx.translate(width / 2, height / 2);
        ctx.scale(subtleScale, subtleScale);
        ctx.translate(-width / 2, -height / 2);
        drawVideoCoverInRect(ctx, brollSource, brollW || 720, brollH || 1280, 0, 0, width, height);
        ctx.fillStyle = 'rgba(10,10,18,0.32)';
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }
    }

    drawAiMotionSceneToCanvas({
      ctx,
      width,
      height,
      progress: segProgress,
      durationSec: segDurSec,
      motion,
      style: project.style,
      primaryMedia: beatAssets?.primaryImg || null,
      transparentBg: hasBrollBackdrop,
    });
  };

  // LAYER 1: Fullscreen or Split-PiP AI Motion Graphics + Blended Photo
  if ((isFullscreenMotion || isSplitPip) && motion) {
    drawNativeVisualTemplate();
  }

  // LAYER 2: Speaker Video with Eased Punch-In Camera Motion & Angle Tilt (across BOTH A-roll & Split-PiP!)
  if (!isFullscreenMotion) {
    const cam = computeSegmentCameraTransform(
      localFrame,
      segDurFrames,
      activeSeg?.zoomFrom ?? 1.0,
      activeSeg?.zoomTo ?? 1.07,
      activeSeg?.panXFrom ?? 0,
      activeSeg?.panXTo ?? 0,
      isSplitPip,
      activeSeg?.panYFrom ?? 0,
      activeSeg?.panYTo ?? 0,
      activeSeg?.rotateDegFrom ?? 0,
      activeSeg?.rotateDegTo ?? 0
    );

    const segFxCss = buildCssFilterForVisualEffect(
      activeSeg?.runtimeEffect || project.style.runtimeEffectRecipe
    );
    const flipScaleX = activeSeg?.flipH ? -1 : 1;

    if (isSplitPip) {
      const marginX = Math.round((40 * width) / 1080);
      const pipTop = Math.round(height * 0.55);
      const pipH = height - pipTop;
      const pipW = width - marginX * 2;
      const radius = Math.round((54 * width) / 1080);

      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.28)';
      ctx.shadowBlur = Math.round((40 * width) / 1080);
      ctx.shadowOffsetY = -Math.round((10 * width) / 1080);
      ctx.fillStyle = '#0A0A0C';
      drawRoundedTopRect(ctx, marginX, pipTop, pipW, pipH, radius);
      ctx.fill();
      ctx.restore();

      ctx.save();
      drawRoundedTopRect(ctx, marginX, pipTop, pipW, pipH, radius);
      ctx.clip();
      ctx.filter = segFxCss;
      ctx.translate(
        marginX + pipW * 0.5 + (cam.panX * width) / 1080,
        pipTop + pipH * 0.45 + (cam.panY * width) / 1080
      );
      if (cam.rotateDeg) ctx.rotate((cam.rotateDeg * Math.PI) / 180);
      ctx.scale(cam.scale * flipScaleX, cam.scale);
      ctx.translate(-(marginX + pipW * 0.5), -(pipTop + pipH * 0.45));
      drawVideoCoverInRect(ctx, videoSource, videoW, videoH, marginX, pipTop, pipW, pipH);
      ctx.filter = 'none';
      ctx.restore();
    } else {
      const panX = (cam.panX * width) / 1080;
      const panY = (cam.panY * width) / 1080;

      ctx.save();
      ctx.filter = segFxCss;
      ctx.translate(width * 0.5 + panX, height * 0.42 + panY);
      if (cam.rotateDeg) ctx.rotate((cam.rotateDeg * Math.PI) / 180);
      ctx.scale(cam.scale * flipScaleX, cam.scale);
      ctx.translate(-width * 0.5, -height * 0.42);
      drawVideoCoverInRect(ctx, videoSource, videoW, videoH, 0, 0, width, height);
      ctx.filter = 'none';
      ctx.restore();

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
    drawNativeVisualTemplate();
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

  // LAYER 3C: Reference Color Grade, Vignette & Runtime Transition/Effect Overlay
  drawRuntimeVisualEffectOverlay({
    ctx,
    width,
    height,
    effect: activeSeg?.runtimeEffect || project.style.runtimeEffectRecipe,
  });

  // LAYER 3D: CapCut NLE Text & Sticker Overlays Track
  if (project.overlayItems && project.overlayItems.length > 0) {
    drawOverlayTrackItemsToCanvas({
      ctx,
      width,
      height,
      currentSec: sec,
      items: project.overlayItems,
    });
  }

  if (activeSeg) {
    drawRuntimeTransitionEffect({
      ctx,
      width,
      height,
      localFrame,
      transition: activeSeg.runtimeTransition,
      fallbackType: activeSeg.transitionIn,
      primaryAccent: project.style.primaryAccent,
      secondaryAccent: project.style.secondaryAccent,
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
        { width: 720, height: 1280, codec: 'avc1.4d001f', bitrate: 4_000_000 },
        { width: 720, height: 1280, codec: 'avc1.42E01E', bitrate: 3_600_000 },
      ]
    : [
        { width: 720, height: 1280, codec: 'avc1.4d001f', bitrate: 4_000_000 },
        { width: 720, height: 1280, codec: 'avc1.42E01E', bitrate: 3_600_000 },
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
      if (support.supported) return cand;
    } catch {
      // Try next profile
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
  beatAssetsMap: Map<string, LoadedBeatAssets>;
  mixedAudio: AudioBuffer | null;
  onProgress: (p: BrowserExportProgress) => void;
}): Promise<BrowserExportResult> {
  const { project, video, canvas, ctx, beatAssetsMap, mixedAudio, onProgress } = params;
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
    const rate = Math.max(0.5, Math.min(2, activeSeg?.playbackRate ?? 1));
    const sourceSec = activeSeg
      ? Math.min(
          activeSeg.sourceEndSec - 0.02,
          activeSeg.sourceStartSec + Math.max(0, sec - activeSeg.startSec) * rate
        )
      : sec;

    if (!isFullscreenMotion) {
      await seekVideoToTime(video, sourceSec);
    }
    const assets = activeSeg ? beatAssetsMap.get(activeSeg.id) : undefined;
    let brollGrab: { source: CanvasImageSource; vw: number; vh: number; release: () => void } | null = null;
    if (assets?.brollVideo && activeSeg) {
      const bv = assets.brollVideo.video;
      const bSec = (sec - activeSeg.startSec) % Math.max(0.5, (bv.duration || 5) - 0.05);
      await seekVideoToTime(bv, bSec);
      brollGrab = await grabFreshVideoFrameSource(bv);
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
        activeSeg,
        videoSource: frameGrab.source,
        videoW: frameGrab.vw,
        videoH: frameGrab.vh,
        brollSource: brollGrab?.source,
        brollW: brollGrab?.vw,
        brollH: brollGrab?.vh,
        beatAssets: assets,
      });
    } finally {
      frameGrab.release();
      brollGrab?.release();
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
 * Verifies user payment unlock, preloads real photos & B-roll videos cleanly,
 * then renders pixel-identical Native Canvas 2D MP4 directly on user's phone or laptop.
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

  onProgress({ progressPct: 8, stageLabel: 'Preparing fonts, photos & video clips...' });
  if (document.fonts?.ready) {
    await document.fonts.ready.catch(() => {});
  }

  const isSmallMobile =
    typeof navigator !== 'undefined' &&
    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

  const [videoBlob, beatAssetsMap] = await Promise.all([
    resolveVideoBlobForExport(project),
    preloadBeatVisualAssets(project, isSmallMobile),
  ]);

  onProgress({ progressPct: 16, stageLabel: 'Mixing voice, music & sound effects...' });
  const mixedAudio = await mixProjectMasterAudio(project, videoBlob);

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
        beatAssetsMap,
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
      const rate = Math.max(0.5, Math.min(2, activeSeg?.playbackRate ?? 1));
      const sourceSec = activeSeg
        ? Math.min(
            activeSeg.sourceEndSec - 0.02,
            activeSeg.sourceStartSec + Math.max(0, sec - activeSeg.startSec) * rate
          )
        : sec;

      if (!isFullscreenMotion) {
        await seekVideoToTime(video, sourceSec);
      }

      const assets = activeSeg ? beatAssetsMap.get(activeSeg.id) : undefined;
      let brollGrab: { source: CanvasImageSource; vw: number; vh: number; release: () => void } | null = null;
      if (assets?.brollVideo && activeSeg) {
        const bv = assets.brollVideo.video;
        const bSec = (sec - activeSeg.startSec) % Math.max(0.5, (bv.duration || 5) - 0.05);
        await seekVideoToTime(bv, bSec);
        brollGrab = await grabFreshVideoFrameSource(bv);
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
          activeSeg,
          videoSource: frameGrab.source,
          videoW: frameGrab.vw,
          videoH: frameGrab.vh,
          brollSource: brollGrab?.source,
          brollW: brollGrab?.vw,
          brollH: brollGrab?.vh,
          beatAssets: assets,
        });
      } finally {
        frameGrab.release();
        brollGrab?.release();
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
    for (const assets of beatAssetsMap.values()) {
      assets.brollVideo?.cleanup();
    }
  }
}

export type _UnusedReelCompositionCheck = ReelCompositionProps;
