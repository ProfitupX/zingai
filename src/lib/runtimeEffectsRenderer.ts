import {
  ColorGradeProfile,
  OverlayTrackItem,
  RuntimeTransitionSpec,
  RuntimeVisualEffectSpec,
  TransitionType,
} from '../types/timeline.js';
import { interpolateClamp } from './canvasCaptionRenderer.js';

/**
 * Returns CSS filter string matching a RuntimeVisualEffectSpec for React / Remotion playback.
 */
export function buildCssFilterForVisualEffect(effect?: RuntimeVisualEffectSpec): string {
  const bright = Math.max(0.65, Math.min(1.4, effect?.brightness ?? 1.0));
  const contrast = effect?.contrastBoost ?? 1.05;
  const sat = effect?.saturationBoost ?? 1.06;
  switch (effect?.colorGrade) {
    case 'warm_film':
      return `contrast(${contrast.toFixed(2)}) saturate(${sat.toFixed(2)}) sepia(0.14) brightness(${(
        bright * 1.02
      ).toFixed(2)})`;
    case 'teal_orange':
      return `contrast(${Math.max(1.08, contrast).toFixed(2)}) saturate(${Math.max(1.14, sat).toFixed(
        2
      )}) brightness(${bright.toFixed(2)})`;
    case 'high_contrast':
      return `contrast(${Math.max(1.2, contrast).toFixed(2)}) saturate(0.85) brightness(${(
        bright * 0.98
      ).toFixed(2)})`;
    case 'moody_dark':
      return `contrast(${Math.max(1.12, contrast).toFixed(2)}) saturate(0.88) brightness(${(
        bright * 0.92
      ).toFixed(2)})`;
    case 'vibrant_pop':
      return `contrast(${contrast.toFixed(2)}) saturate(${Math.max(1.24, sat).toFixed(
        2
      )}) brightness(${(bright * 1.04).toFixed(2)})`;
    case 'neon_cyber':
      return `contrast(${Math.max(1.16, contrast).toFixed(2)}) saturate(${Math.max(1.26, sat).toFixed(
        2
      )}) brightness(${bright.toFixed(2)}) hue-rotate(-6deg)`;
    default:
      return `contrast(${contrast.toFixed(2)}) saturate(${sat.toFixed(2)}) brightness(${bright.toFixed(2)})`;
  }
}

/**
 * Renders active CapCut Overlay Track Items (text labels, badges, stickers) onto Canvas 2D
 * so MP4 export matches React/Remotion OverlayTrackLayer pixel-for-pixel.
 */
export function drawOverlayTrackItemsToCanvas(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  currentSec: number;
  items?: OverlayTrackItem[];
}): void {
  const { ctx, width, height, currentSec, items } = params;
  if (!Array.isArray(items) || items.length === 0) return;

  const scale = width / 1080;
  for (const item of items) {
    if (currentSec < item.startSec || currentSec > item.endSec) continue;
    const progress = Math.max(0, Math.min(1, (currentSec - item.startSec) / 0.16));
    const pop = 0.85 + 0.15 * (1 - Math.pow(1 - progress, 3));
    const cx = (Math.max(8, Math.min(92, item.xPct)) / 100) * width;
    const cy = (Math.max(8, Math.min(92, item.yPct)) / 100) * height;
    const fontSize = Math.round((item.fontSizePx || 44) * scale * (item.scale ?? 1));

    ctx.save();
    ctx.globalAlpha = Math.min(1, progress * 1.2);
    ctx.translate(cx, cy);
    if (item.rotationDeg) ctx.rotate((item.rotationDeg * Math.PI) / 180);
    ctx.scale(pop, pop);

    ctx.font =
      item.kind === 'sticker'
        ? `700 ${Math.round(fontSize * 1.4)}px 'Apple Color Emoji', 'Segoe UI Emoji', sans-serif`
        : `900 ${fontSize}px 'Montserrat', 'Inter', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const label = (item.text || '').trim();
    if (item.kind === 'text' && item.bgColor) {
      const m = ctx.measureText(label);
      const pw = m.width + 36 * scale;
      const ph = fontSize * 1.5;
      const r = 16 * scale;
      ctx.fillStyle = item.bgColor;
      ctx.shadowColor = 'rgba(0,0,0,0.3)';
      ctx.shadowBlur = 14 * scale;
      ctx.beginPath();
      ctx.roundRect(-pw / 2, -ph / 2, pw, ph, r);
      ctx.fill();
      ctx.shadowColor = 'transparent';
    } else if (item.kind === 'text') {
      ctx.shadowColor = 'rgba(0,0,0,0.65)';
      ctx.shadowBlur = 12 * scale;
    }

    ctx.fillStyle = item.color || '#FFFFFF';
    ctx.fillText(label, 0, 2 * scale);
    ctx.restore();
  }
}

export function computeColorGradeTint(
  colorGrade?: ColorGradeProfile
): { overlayColor: string; blend: GlobalCompositeOperation; alpha: number } | null {
  switch (colorGrade) {
    case 'warm_film':
      return { overlayColor: '#FF9E5E', blend: 'soft-light', alpha: 0.16 };
    case 'teal_orange':
      return { overlayColor: '#13A8B8', blend: 'soft-light', alpha: 0.18 };
    case 'moody_dark':
      return { overlayColor: '#121836', blend: 'multiply', alpha: 0.22 };
    case 'neon_cyber':
      return { overlayColor: '#6B2CF5', blend: 'screen', alpha: 0.12 };
    case 'vibrant_pop':
      return { overlayColor: '#FF4CA5', blend: 'soft-light', alpha: 0.1 };
    case 'high_contrast':
      return { overlayColor: '#0A0A0C', blend: 'soft-light', alpha: 0.18 };
    default:
      return null;
  }
}

/**
 * Draws reference-matched color wash, edge glow & subtle vignette onto Canvas 2D
 * (used cleanly in both Browser WebCodecs MP4 export & Remotion effect overlay).
 */
export function drawRuntimeVisualEffectOverlay(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  effect?: RuntimeVisualEffectSpec;
  skipTint?: boolean;
}): void {
  const { ctx, width, height, effect, skipTint = false } = params;
  if (!effect) return;

  ctx.save();

  if (!skipTint) {
    const tint = computeColorGradeTint(effect.colorGrade);
    if (tint) {
      ctx.globalAlpha = tint.alpha;
      ctx.globalCompositeOperation = tint.blend;
      ctx.fillStyle = tint.overlayColor;
      ctx.fillRect(0, 0, width, height);
    }
  }

  ctx.globalCompositeOperation = 'source-over';

  const vig = Math.max(0, Math.min(0.6, effect.vignetteStrength ?? 0.2));
  if (vig > 0.02) {
    const rOuter = Math.max(width, height) * 0.72;
    const g = ctx.createRadialGradient(
      width / 2,
      height / 2,
      rOuter * 0.36,
      width / 2,
      height / 2,
      rOuter
    );
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(6,6,12,${vig.toFixed(3)})`);
    ctx.globalAlpha = 1;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
  }

  if (effect.edgeGlowColor) {
    const glow = ctx.createLinearGradient(0, 0, 0, height);
    glow.addColorStop(0, `${effect.edgeGlowColor}38`);
    glow.addColorStop(0.14, 'transparent');
    glow.addColorStop(0.86, 'transparent');
    glow.addColorStop(1, `${effect.edgeGlowColor}38`);
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
  }

  ctx.restore();
}

/**
 * Renders AI-created / Reference-cloned runtime transition & visual impact overlays
 * frame-accurately at the entry of any segment.
 */
export function drawRuntimeTransitionEffect(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  localFrame: number;
  transition?: RuntimeTransitionSpec;
  fallbackType?: TransitionType;
  primaryAccent?: string;
  secondaryAccent?: string;
}): void {
  const {
    ctx,
    width,
    height,
    localFrame,
    transition,
    fallbackType = 'none',
    primaryAccent = '#6B2CF5',
    secondaryAccent = '#BFFF0A',
  } = params;

  const kind = transition?.kind || fallbackType;
  if (!kind || kind === 'none') return;

  const dur = Math.max(4, Math.min(8, Math.round(transition?.durationFrames ?? 6)));
  if (localFrame < 0 || localFrame > dur) return;

  const t = Math.max(0, Math.min(1, localFrame / dur));
  const eased = 1 - Math.pow(1 - t, 3);
  const intensity = Math.max(0.2, Math.min(0.75, transition?.intensity ?? 0.5));
  const c1 = transition?.primaryColor || primaryAccent;
  const c2 = transition?.secondaryColor || secondaryAccent;
  const dir = transition?.direction || 'right';

  ctx.save();

  switch (kind) {
    case 'whip_pan_blur': {
      const sign = dir === 'left' ? -1 : 1;
      const offset = (1 - eased) * width * 0.55 * sign;
      const alpha = (1 - eased) * 0.42 * intensity;
      ctx.globalAlpha = alpha;
      const streaks = 3;
      for (let i = 0; i < streaks; i++) {
        const y = (height / streaks) * i;
        const h = height / streaks + 12;
        const grad = ctx.createLinearGradient(offset - width * 0.35, y, offset + width * 1.15, y);
        grad.addColorStop(0, 'transparent');
        grad.addColorStop(0.42, i % 2 === 0 ? c1 : 'rgba(255,255,255,0.65)');
        grad.addColorStop(0.65, c2);
        grad.addColorStop(1, 'transparent');
        ctx.fillStyle = grad;
        ctx.fillRect(0, y, width, h);
      }
      break;
    }

    case 'iris_wipe': {
      const radius = Math.max(width, height) * (1 - eased) * 0.85;
      if (radius > 2) {
        ctx.globalAlpha = (1 - t) * 0.72 * intensity;
        ctx.fillStyle = c1;
        ctx.beginPath();
        ctx.rect(0, 0, width, height);
        ctx.arc(width / 2, height / 2, radius, 0, Math.PI * 2, true);
        ctx.fill('evenodd');

        ctx.strokeStyle = c2;
        ctx.lineWidth = Math.max(4, 14 * (1 - t) * (width / 1080));
        ctx.beginPath();
        ctx.arc(width / 2, height / 2, radius, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }

    case 'film_burn_sweep': {
      const alpha = Math.sin(t * Math.PI) * 0.72 * intensity;
      ctx.globalAlpha = alpha;
      ctx.globalCompositeOperation = 'screen';
      const cx = dir === 'left' ? width * (1 - eased) : width * eased;
      const r = Math.max(width, height) * 0.75;
      const g = ctx.createRadialGradient(cx, height * 0.38, r * 0.05, cx, height * 0.38, r);
      g.addColorStop(0, '#FFF5C0');
      g.addColorStop(0.35, c2 || '#FF7A2F');
      g.addColorStop(0.7, c1 || '#D90429');
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);
      break;
    }

    case 'chromatic_shift': {
      const shift = Math.round((1 - eased) * (transition?.chromaticOffsetPx ?? 16) * (width / 1080));
      const alpha = (1 - eased) * 0.58 * intensity;
      ctx.globalAlpha = alpha;
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = '#00F0FF';
      ctx.fillRect(-shift, 0, shift * 2.5, height);
      ctx.fillStyle = '#FF006E';
      ctx.fillRect(width - shift * 1.5, 0, shift * 2.5, height);
      ctx.fillStyle = c2;
      ctx.fillRect(0, height * 0.35 - shift, width, Math.max(6, shift * 0.9));
      break;
    }

    case 'shutter_blink': {
      const blade = (1 - eased) * (height * 0.42);
      ctx.globalAlpha = (1 - t) * 0.85 * intensity;
      ctx.fillStyle = '#0A0A0E';
      ctx.fillRect(0, 0, width, blade);
      ctx.fillRect(0, height - blade, width, blade);
      ctx.fillStyle = c2;
      ctx.fillRect(0, blade, width, 4);
      ctx.fillRect(0, height - blade - 4, width, 4);
      break;
    }

    case 'slide_up_card': {
      const yOffset = interpolateClamp(localFrame, [0, dur], [0, -height * 1.05]);
      ctx.globalAlpha = interpolateClamp(localFrame, [0, dur], [0.55 * intensity, 0]);
      ctx.fillStyle = c1;
      ctx.fillRect(0, yOffset, width, height);
      break;
    }

    case 'zoom_burst': {
      const scale = interpolateClamp(localFrame, [0, dur], [0.45, 2.05]);
      ctx.globalAlpha = (1 - eased) * 0.52 * intensity;
      ctx.globalCompositeOperation = 'screen';
      ctx.translate(width / 2, height / 2);
      ctx.scale(scale, scale);
      const r = Math.max(width, height) * 0.72;
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, 'rgba(255,255,255,0.9)');
      g.addColorStop(0.45, `${c1}88`);
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.fillRect(-r, -r, r * 2, r * 2);
      break;
    }

    case 'glitch_cut': {
      const shift = localFrame % 2 === 0 ? 22 : -18;
      ctx.globalAlpha = (1 - t) * 0.62 * intensity;
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = c2;
      ctx.fillRect(shift, height * 0.22, width, (64 * width) / 1080);
      ctx.fillStyle = c1;
      ctx.fillRect(-shift * 1.4, height * 0.58, width, (54 * width) / 1080);
      break;
    }

    case 'accent_wipe': {
      const xPct =
        t <= 0.45
          ? interpolateClamp(t, [0, 0.45], [-1.2, 0])
          : interpolateClamp(t, [0.45, 1], [0, 1.3]);
      ctx.globalAlpha = 0.55 * intensity;
      ctx.translate(width * xPct, 0);
      ctx.transform(1, 0, -0.21, 1, 0, 0);
      const g = ctx.createLinearGradient(-width * 0.1, 0, width * 1.1, 0);
      g.addColorStop(0, 'transparent');
      g.addColorStop(0.25, `${c1}BB`);
      g.addColorStop(0.75, `${c2}DD`);
      g.addColorStop(0.92, 'rgba(255,255,255,0.7)');
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.fillRect(-width * 0.2, -height * 0.1, width * 1.4, height * 1.2);
      break;
    }

    case 'flash_cut': {
      ctx.globalAlpha = (1 - eased) * 0.42 * intensity;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      break;
    }

    case 'whip_zoom':
    case 'light_sweep':
    default: {
      const sweepX = -0.35 + eased * 1.45;
      ctx.globalAlpha = (1 - eased) * 0.48 * intensity;
      ctx.globalCompositeOperation = 'screen';
      const g = ctx.createLinearGradient(
        width * (sweepX - 0.35),
        0,
        width * (sweepX + 0.35),
        height
      );
      g.addColorStop(0, 'transparent');
      g.addColorStop(0.45, 'rgba(255,255,255,0.8)');
      g.addColorStop(0.55, `${c1}CC`);
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);
      break;
    }
  }

  ctx.restore();
}
