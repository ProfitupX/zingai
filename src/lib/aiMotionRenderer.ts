import {
  AiMotionScene,
  AiMotionVectorLayer,
  RuntimeMotionCode,
  StyleDNA,
} from '../types/timeline.js';

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function springEase(t: number): number {
  const x = clamp01(t);
  if (x === 0 || x === 1) return x;
  return 1 - Math.pow(2, -10 * x) * Math.cos(((x * 10 - 0.75) * (2 * Math.PI)) / 3);
}

function cubicEaseOut(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

function isLightHex(hex: string): boolean {
  const clean = (hex || '').trim().replace('#', '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return (r * 299 + g * 587 + b * 114) / 1000 > 150;
  }
  if (clean.length >= 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return (r * 299 + g * 587 + b * 114) / 1000 > 150;
    }
  }
  return false;
}

function roundRectSafe(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3
): string[] {
  const words = (text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let curr = words[0];
  for (let i = 1; i < words.length; i++) {
    const test = `${curr} ${words[i]}`;
    if (ctx.measureText(test).width <= maxWidth) {
      curr = test;
    } else {
      lines.push(curr);
      curr = words[i];
      if (lines.length >= maxLines - 1) {
        if (i + 1 < words.length) {
          curr += ` ${words.slice(i + 1).join(' ')}`;
        }
        break;
      }
    }
  }
  if (curr) lines.push(curr);
  return lines.slice(0, maxLines);
}

function drawBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  scene: AiMotionScene,
  elapsedSec: number
) {
  const lightBg = isLightHex(scene.bgColor);
  ctx.fillStyle = scene.bgColor || '#17143A';
  ctx.fillRect(0, 0, w, h);

  if (scene.bgStyle === 'gradient_mesh' || scene.bgStyle === 'radial_glow') {
    const driftX = w * (0.5 + Math.sin(elapsedSec * 1.1) * 0.08);
    const driftY = h * (0.42 + Math.cos(elapsedSec * 0.9) * 0.06);
    const r = Math.max(w, h) * 0.62;
    const grad = ctx.createRadialGradient(driftX, driftY, r * 0.05, driftX, driftY, r);
    grad.addColorStop(0, lightBg ? `${scene.accentColor}2A` : `${scene.accentColor}4D`);
    grad.addColorStop(0.55, lightBg ? `${scene.secondaryAccent}16` : `${scene.secondaryAccent}22`);
    grad.addColorStop(1, 'transparent');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  if (scene.bgStyle === 'editorial_grid' || scene.bgStyle === 'gradient_mesh') {
    ctx.save();
    ctx.strokeStyle = lightBg ? 'rgba(23,20,58,0.065)' : 'rgba(255,255,255,0.065)';
    ctx.lineWidth = Math.max(1, (1.5 * w) / 1080);
    const step = (64 * w) / 1080;
    for (let x = 0; x <= w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageElementOrImg,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  zoom = 1.0
) {
  const iw =
    (img as HTMLImageElement).naturalWidth ||
    (img as HTMLVideoElement).videoWidth ||
    (img as HTMLCanvasElement).width ||
    720;
  const ih =
    (img as HTMLImageElement).naturalHeight ||
    (img as HTMLVideoElement).videoHeight ||
    (img as HTMLCanvasElement).height ||
    720;
  const srcRatio = iw / ih;
  const dstRatio = dw / dh;

  let sw = iw;
  let sh = ih;
  let sx = 0;
  let sy = 0;
  if (srcRatio > dstRatio) {
    sw = ih * dstRatio;
    sx = (iw - sw) / 2;
  } else {
    sh = iw / dstRatio;
    sy = (ih - sh) / 2;
  }
  const zw = sw / zoom;
  const zh = sh / zoom;
  sx += (sw - zw) / 2;
  sy += (sh - zh) / 2;

  ctx.drawImage(img, sx, sy, zw, zh, dx, dy, dw, dh);
}

type CanvasImageElementOrImg = HTMLImageElement | HTMLCanvasElement | HTMLVideoElement;

const SLOT_GEOMETRY = {
  center_hero: { x: 0.5, y: 0.35, w: 0.56, h: 0.34 },
  top_left_accent: { x: 0.16, y: 0.16, w: 0.13, h: 0.13 },
  top_right_accent: { x: 0.84, y: 0.16, w: 0.13, h: 0.13 },
  left_wing: { x: 0.17, y: 0.38, w: 0.16, h: 0.16 },
  right_wing: { x: 0.83, y: 0.38, w: 0.16, h: 0.16 },
} as const;

function resolveLayerBox(
  layer: AiMotionVectorLayer,
  hasPhoto: boolean,
  fallbackIndex: number
): { xPct: number; yPct: number; wPct: number; hPct: number } {
  const defaultSlots: Array<keyof typeof SLOT_GEOMETRY> = hasPhoto
    ? ['top_right_accent', 'top_left_accent', 'right_wing', 'left_wing']
    : ['center_hero', 'top_right_accent', 'top_left_accent', 'right_wing', 'left_wing'];

  const slotKey =
    layer.slot && SLOT_GEOMETRY[layer.slot]
      ? layer.slot
      : defaultSlots[fallbackIndex % defaultSlots.length];

  const base = SLOT_GEOMETRY[hasPhoto && slotKey === 'center_hero' ? 'top_right_accent' : slotKey];
  const isAccent = slotKey !== 'center_hero' || hasPhoto;
  const xPct =
    typeof layer.xPct === 'number'
      ? Math.max(0.12, Math.min(0.88, layer.xPct))
      : base.x;
  const yPct =
    typeof layer.yPct === 'number'
      ? Math.max(0.14, Math.min(0.56, layer.yPct))
      : base.y;
  const wPct =
    typeof layer.wPct === 'number'
      ? Math.max(0.1, Math.min(isAccent ? 0.22 : 0.68, layer.wPct))
      : base.w;
  const hPct =
    typeof layer.hPct === 'number'
      ? Math.max(0.1, Math.min(isAccent ? 0.22 : 0.42, layer.hPct))
      : base.h;

  // Prefer deterministic slot geometry when slot is specified so AI elements never overlap edges
  if (layer.slot && SLOT_GEOMETRY[layer.slot]) {
    if ((layer.kind === 'checklist_pills' || layer.kind === 'chart_bars') && slotKey !== 'center_hero') {
      const nudgedX = base.x > 0.5 ? 0.72 : 0.28;
      return { xPct: nudgedX, yPct: Math.max(0.28, base.y), wPct: 0.4, hPct: 0.24 };
    }
    return { xPct: base.x, yPct: base.y, wPct: base.w, hPct: base.h };
  }
  return { xPct, yPct, wPct, hPct };
}

function drawVectorLayer(
  ctx: CanvasRenderingContext2D,
  layer: AiMotionVectorLayer,
  hasPhoto: boolean,
  layerIdx: number,
  stageX: number,
  stageY: number,
  stageW: number,
  stageH: number,
  elapsedSec: number,
  durationSec: number,
  scene: AiMotionScene
) {
  const delaySec = (layer.delayMs ?? 80) / 1000;
  const localT = clamp01((elapsedSec - delaySec) / Math.max(0.32, Math.min(0.85, durationSec * 0.45)));
  const enter = springEase(localT);
  if (enter <= 0.01) return;

  const box = resolveLayerBox(layer, hasPhoto, layerIdx);
  const lx = stageX + clamp01(box.xPct) * stageW;
  const ly = stageY + clamp01(box.yPct) * stageH;
  const lw = Math.max(38, Math.min(stageW * 0.88, box.wPct * stageW));
  const lh = Math.max(38, Math.min(stageH * 0.68, box.hPct * stageH));

  let animScale = 0.72 + enter * 0.28;
  let animY = (1 - enter) * ((28 * stageW) / 1080);
  let rotRad = 0;

  if (layer.anim === 'float_y') {
    animY += Math.sin(elapsedSec * 2.6 + delaySec * 3) * ((10 * stageW) / 1080);
  } else if (layer.anim === 'pulse_scale') {
    animScale *= 1 + Math.sin(elapsedSec * 3.8 + delaySec) * 0.06;
  } else if (layer.anim === 'spin_slow') {
    rotRad = elapsedSec * 1.15;
  }

  const lightBg = isLightHex(scene.bgColor);
  const ink = lightBg ? '#17143A' : '#FFFFFF';
  const fill = layer.fillColor || scene.accentColor || '#5546FF';
  const stroke = layer.strokeColor || scene.secondaryAccent || '#BFFF0A';
  const sw = Math.max(2, ((layer.strokeWidth || 4) * stageW) / 1080);

  ctx.save();
  ctx.globalAlpha = clamp01(enter * 1.15);
  ctx.translate(lx, ly + animY);
  if (rotRad !== 0) ctx.rotate(rotRad);
  ctx.scale(animScale, animScale);

  if (layer.kind === 'svg_path' || layer.kind === 'arrow_pointer') {
    const rawD =
      layer.pathD && layer.pathD.trim()
        ? layer.pathD.trim()
        : layer.kind === 'arrow_pointer'
          ? 'M18 76 Q46 28 84 26 M68 14 L86 26 L70 42'
          : 'M50 12 L61 36 L88 40 L68 58 L73 85 L50 72 L27 85 L32 58 L12 40 L39 36 Z';
    if (typeof Path2D !== 'undefined') {
      try {
        ctx.save();
        ctx.translate(-lw / 2, -lh / 2);
        ctx.scale(lw / 100, lh / 100);
        const p2d = new Path2D(rawD);
        if (fill && fill !== 'none' && layer.kind !== 'arrow_pointer') {
          ctx.fillStyle = fill;
          ctx.globalAlpha = clamp01(enter * (layer.anim === 'draw_stroke' ? enter : 1));
          ctx.fill(p2d);
        }
        ctx.strokeStyle = stroke;
        ctx.lineWidth = Math.max(2.5, layer.strokeWidth || 5);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        if (layer.anim === 'draw_stroke') {
          const dashProg = cubicEaseOut(localT);
          ctx.setLineDash([420, 420]);
          ctx.lineDashOffset = 420 * (1 - dashProg);
        }
        ctx.stroke(p2d);
        ctx.restore();
      } catch {
        // Fallback crisp diamond badge if custom SVG path malformed
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.arc(0, 0, Math.min(lw, lh) * 0.36, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (layer.kind === 'spark_star') {
    const r = Math.min(lw, lh) * 0.45;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      const rad = i % 2 === 0 ? r : r * 0.36;
      const px = Math.cos(ang) * rad;
      const py = Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = stroke;
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = sw * 0.7;
    ctx.stroke();
  } else if (layer.kind === 'orbit_ring') {
    const rx = lw * 0.46;
    const ry = lh * 0.46;
    ctx.strokeStyle = fill;
    ctx.lineWidth = sw;
    ctx.setLineDash([sw * 3, sw * 2]);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = stroke;
    ctx.beginPath();
    ctx.arc(rx, 0, sw * 2.1, 0, Math.PI * 2);
    ctx.fill();
  } else if (layer.kind === 'progress_ring') {
    const rad = Math.min(lw, lh) * 0.4;
    const pct = clamp01((layer.ringPct ?? 78) / 100) * cubicEaseOut(localT);
    ctx.strokeStyle = lightBg ? 'rgba(23,20,58,0.12)' : 'rgba(255,255,255,0.16)';
    ctx.lineWidth = sw * 2.8;
    ctx.beginPath();
    ctx.arc(0, 0, rad, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = fill;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, rad, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
    ctx.stroke();

    if (layer.centerLabel) {
      ctx.fillStyle = ink;
      ctx.font = `900 ${Math.round(rad * 0.56)}px 'Montserrat', sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(layer.centerLabel.slice(0, 8), 0, 2);
    }
  } else if (layer.kind === 'chart_bars') {
    const bars =
      layer.bars && layer.bars.length > 0
        ? layer.bars.slice(0, 4)
        : [
            { label: 'Step 1', pct: 38 },
            { label: 'Step 2', pct: 64 },
            { label: 'Goal', pct: 95 },
          ];
    const padX = lw * 0.08;
    const padY = lh * 0.14;
    const innerW = lw - padX * 2;
    const innerH = lh - padY * 2;

    roundRectSafe(ctx, -lw / 2, -lh / 2, lw, lh, (26 * stageW) / 1080);
    ctx.fillStyle = lightBg ? '#FFFFFF' : 'rgba(255,255,255,0.08)';
    ctx.fill();
    ctx.strokeStyle = lightBg ? '#17143A' : `${stroke}88`;
    ctx.lineWidth = sw * 0.7;
    ctx.stroke();

    const gap = innerW * 0.08;
    const bw = (innerW - gap * (bars.length - 1)) / bars.length;
    const barColors = [scene.secondaryAccent || '#7FE3FF', fill, '#FF7BCA', stroke];

    bars.forEach((b, idx) => {
      const barEnter = cubicEaseOut(clamp01((localT - idx * 0.12) / 0.7));
      const bh = Math.max(8, innerH * 0.78 * clamp01(b.pct / 100) * barEnter);
      const bx = -lw / 2 + padX + idx * (bw + gap);
      const by = lh / 2 - padY - bh - (20 * stageW) / 1080;

      roundRectSafe(ctx, bx, by, bw, bh, (10 * stageW) / 1080);
      ctx.fillStyle = barColors[idx % barColors.length];
      ctx.fill();

      ctx.fillStyle = ink;
      ctx.font = `700 ${Math.max(11, Math.round((20 * stageW) / 1080))}px 'Inter', sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText((b.label || '').slice(0, 8), bx + bw / 2, lh / 2 - padY - (14 * stageW) / 1080);
    });
  } else if (layer.kind === 'trend_line') {
    const pts = [
      [0.08, 0.8],
      [0.32, 0.65],
      [0.58, 0.45],
      [0.9, 0.16],
    ];
    const prog = cubicEaseOut(localT);
    ctx.strokeStyle = fill;
    ctx.lineWidth = sw * 1.9;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const px = -lw / 2 + pts[i][0] * lw;
      const py = -lh / 2 + pts[i][1] * lh;
      if (i === 0) ctx.moveTo(px, py);
      else {
        const segT = clamp01((prog * (pts.length - 1) - (i - 1)));
        if (segT <= 0) break;
        const prevX = -lw / 2 + pts[i - 1][0] * lw;
        const prevY = -lh / 2 + pts[i - 1][1] * lh;
        ctx.lineTo(prevX + (px - prevX) * segT, prevY + (py - prevY) * segT);
      }
    }
    ctx.stroke();

    if (prog > 0.78) {
      const lastX = -lw / 2 + pts[3][0] * lw;
      const lastY = -lh / 2 + pts[3][1] * lh;
      ctx.fillStyle = stroke;
      ctx.beginPath();
      ctx.arc(lastX, lastY, sw * 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (layer.kind === 'checklist_pills') {
    const items = (layer.items || []).filter(Boolean).slice(0, 3);
    const pillH = (56 * stageW) / 1080;
    const gapY = (14 * stageW) / 1080;
    items.forEach((txt, idx) => {
      const rowEnter = springEase(clamp01((localT - idx * 0.14) / 0.75));
      if (rowEnter <= 0.02) return;
      const ry = -((items.length * (pillH + gapY)) / 2) + idx * (pillH + gapY);
      ctx.save();
      ctx.globalAlpha = rowEnter;
      ctx.translate(0, (1 - rowEnter) * ((18 * stageW) / 1080));
      roundRectSafe(ctx, -lw / 2, ry, lw, pillH, pillH / 2);
      ctx.fillStyle = lightBg ? '#FFFFFF' : 'rgba(255,255,255,0.12)';
      ctx.fill();
      ctx.strokeStyle = fill;
      ctx.lineWidth = sw * 0.75;
      ctx.stroke();

      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(-lw / 2 + pillH * 0.52, ry + pillH / 2, pillH * 0.25, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = ink;
      ctx.font = `800 ${Math.max(14, Math.round((25 * stageW) / 1080))}px 'Montserrat', sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt.slice(0, 28), -lw / 2 + pillH * 0.92, ry + pillH / 2 + 1);
      ctx.restore();
    });
  }

  ctx.restore();
}

/**
 * Pixel-identical Canvas 2D renderer for AI-generated Motion Graphics (vectors + kinetic typography +
 * blended subject photo) used identically by Remotion AND mobile/laptop WebCodecs/MediaRecorder exports.
 */
export function drawAiMotionSceneToCanvas(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  progress: number;
  durationSec: number;
  motion: RuntimeMotionCode;
  style: StyleDNA;
  primaryMedia?: CanvasImageElementOrImg | null;
  transparentBg?: boolean;
}) {
  const {
    ctx,
    width,
    height,
    progress,
    durationSec,
    motion,
    style,
    primaryMedia,
    transparentBg = false,
  } = params;
  const elapsedSec = clamp01(progress) * Math.max(0.4, durationSec);
  const scale = width / 1080;

  const isEditorialGridAccent =
    (style.primaryAccent || '').toUpperCase() === '#D90429';
  const scene: AiMotionScene = motion.aiScene || {
    bgStyle: isEditorialGridAccent ? 'editorial_grid' : 'radial_glow',
    bgColor: motion.bgColor || style.cardBgColor || '#17143A',
    accentColor: style.primaryAccent || '#5546FF',
    secondaryAccent: style.secondaryAccent || '#BFFF0A',
    entrance: 'pop_spring',
    headline: motion.headline || motion.label || 'Key Insight',
    headlineStyle: isEditorialGridAccent ? 'red_marker' : 'sans_bold',
    subline: motion.subline,
    kickerBadge: motion.metricValue || motion.badgeText || undefined,
    photoLayout: primaryMedia ? 'floating_card' : 'none',
    vectors: primaryMedia
      ? [
          {
            kind: 'spark_star',
            xPct: 0.84,
            yPct: 0.24,
            wPct: 0.11,
            hPct: 0.11,
            anim: 'spin_slow',
            delayMs: 120,
          },
          {
            kind: 'arrow_pointer',
            xPct: 0.18,
            yPct: 0.28,
            wPct: 0.15,
            hPct: 0.15,
            anim: 'draw_stroke',
            delayMs: 180,
          },
        ]
      : [
          {
            kind: 'chart_bars',
            xPct: 0.5,
            yPct: 0.36,
            wPct: 0.56,
            hPct: 0.3,
            anim: 'grow_up',
            delayMs: 80,
          },
          {
            kind: 'orbit_ring',
            xPct: 0.5,
            yPct: 0.36,
            wPct: 0.68,
            hPct: 0.38,
            anim: 'spin_slow',
            delayMs: 60,
          },
        ],
  };

  const isOverlay = motion.mode === 'overlay';
  const splitPip = motion.mode === 'split_pip';

  const stageW = width;
  const stageH = isOverlay ? Math.round(height * 0.32) : splitPip ? Math.round(height * 0.55) : height;
  const stageY = isOverlay ? Math.round(height * 0.08) : 0;

  if (!isOverlay && !transparentBg) {
    drawBackdrop(ctx, stageW, stageH, scene, elapsedSec);
  }

  // Draw AI-designed animated vectors first
  const hasPhoto = Boolean(primaryMedia && scene.photoLayout !== 'none');
  const visibleVectors = (scene.vectors || []).slice(0, 4);
  for (let vi = 0; vi < visibleVectors.length; vi++) {
    drawVectorLayer(
      ctx,
      visibleVectors[vi],
      hasPhoto,
      vi,
      0,
      stageY,
      stageW,
      stageH,
      elapsedSec,
      durationSec,
      scene
    );
  }

  // Draw blended single content-matched photo with Ken Burns zoom + offset border card
  const enterT = springEase(clamp01(elapsedSec / 0.45));
  const lightBg = isLightHex(scene.bgColor);
  const ink = lightBg ? '#17143A' : '#FFFFFF';

  if (hasPhoto && primaryMedia) {
    const pW = splitPip ? stageW * 0.62 : stageW * 0.72;
    const pH = splitPip ? stageH * 0.48 : stageH * 0.36;
    const px = (stageW - pW) / 2;
    const py = stageY + (splitPip ? stageH * 0.14 : stageH * 0.21);
    const tilt =
      scene.photoLayout === 'tilted_badge'
        ? -0.03 + Math.sin(elapsedSec * 2) * 0.012
        : 0;
    const pScale = 0.88 + enterT * 0.12;
    const rad = Math.round(32 * scale);

    ctx.save();
    ctx.globalAlpha = clamp01(enterT * 1.1);
    ctx.translate(px + pW / 2, py + pH / 2 + (1 - enterT) * (26 * scale));
    if (tilt !== 0) ctx.rotate(tilt);
    ctx.scale(pScale, pScale);

    // Offset editorial drop shadow
    ctx.fillStyle = scene.accentColor || '#5546FF';
    roundRectSafe(ctx, -pW / 2 + 12 * scale, -pH / 2 + 12 * scale, pW, pH, rad);
    ctx.fill();

    // Clipped photo frame with subtle Ken Burns zoom
    ctx.save();
    roundRectSafe(ctx, -pW / 2, -pH / 2, pW, pH, rad);
    ctx.clip();
    drawCoverImage(ctx, primaryMedia, -pW / 2, -pH / 2, pW, pH, 1 + clamp01(progress) * 0.08);
    ctx.restore();

    // Crisp rim border
    roundRectSafe(ctx, -pW / 2, -pH / 2, pW, pH, rad);
    ctx.strokeStyle = lightBg ? '#17143A' : scene.secondaryAccent || '#BFFF0A';
    ctx.lineWidth = Math.max(3, 4.5 * scale);
    ctx.stroke();

    ctx.restore();
  }

  // Draw kinetic typography block (Headline + Kicker Badge + Subline)
  const headline = (scene.headline || motion.headline || motion.label || '').trim();
  const titleEnter = springEase(clamp01((elapsedSec - 0.06) / 0.48));
  if (headline && titleEnter > 0.01) {
    const targetY = isOverlay
      ? stageY + stageH * 0.48
      : splitPip
        ? hasPhoto
          ? stageY + stageH * 0.77
          : stageY + stageH * 0.68
        : hasPhoto
          ? stageY + stageH * 0.66
          : stageY + stageH * 0.6;

    ctx.save();
    ctx.globalAlpha = clamp01(titleEnter * 1.15);
    ctx.translate(stageW / 2, targetY + (1 - titleEnter) * (24 * scale));

    // Optional Kicker Pill above Headline
    if (scene.kickerBadge) {
      const kTxt = scene.kickerBadge.trim().toUpperCase().slice(0, 22);
      ctx.font = `900 ${Math.round(24 * scale)}px 'Montserrat', sans-serif`;
      const kw = ctx.measureText(kTxt).width + 38 * scale;
      const kh = 42 * scale;
      roundRectSafe(ctx, -kw / 2, -kh - 48 * scale, kw, kh, kh / 2);
      ctx.fillStyle = scene.secondaryAccent || '#BFFF0A';
      ctx.fill();
      ctx.strokeStyle = '#17143A';
      ctx.lineWidth = 2.5 * scale;
      ctx.stroke();
      ctx.fillStyle = '#17143A';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(kTxt, 0, -kh / 2 - 48 * scale + 1);
    }

    const fontPx = Math.round((splitPip ? 50 : 58) * scale);
    const isItalic = scene.headlineStyle === 'serif_italic';
    ctx.font = isItalic
      ? `italic 700 ${Math.round(fontPx * 1.06)}px 'Playfair Display', Georgia, serif`
      : `900 ${fontPx}px 'Montserrat', 'Syne', sans-serif`;
    const lines = wrapTextLines(ctx, headline, stageW * 0.82, 2);
    const lineH = fontPx * 1.2;

    if (scene.headlineStyle === 'red_marker' || scene.headlineStyle === 'pill_badge') {
      const maxLineW = Math.max(...lines.map((l) => ctx.measureText(l).width), 120);
      const boxW = Math.min(stageW * 0.88, maxLineW + 58 * scale);
      const boxH = lines.length * lineH + 26 * scale;
      ctx.save();
      if (scene.headlineStyle === 'red_marker') {
        ctx.rotate(-0.018);
      }
      roundRectSafe(ctx, -boxW / 2, -boxH / 2, boxW, boxH, 18 * scale);
      ctx.fillStyle =
        scene.headlineStyle === 'red_marker' ? '#D90429' : scene.accentColor || '#5546FF';
      ctx.fill();
      if (scene.headlineStyle === 'pill_badge') {
        ctx.strokeStyle = ink;
        ctx.lineWidth = 3 * scale;
        ctx.stroke();
      }
      ctx.restore();

      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      lines.forEach((line, idx) => {
        const yOff = (idx - (lines.length - 1) / 2) * lineH;
        ctx.fillText(line, 0, yOff);
      });
    } else {
      ctx.fillStyle = ink;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      lines.forEach((line, idx) => {
        const yOff = (idx - (lines.length - 1) / 2) * lineH;
        ctx.fillText(line, 0, yOff);
      });
    }

    if (scene.subline && !isOverlay) {
      const subFont = Math.round(27 * scale);
      ctx.font = `600 ${subFont}px 'Inter', sans-serif`;
      ctx.fillStyle = lightBg ? 'rgba(23,20,58,0.72)' : 'rgba(255,255,255,0.76)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(scene.subline.trim().slice(0, 52), 0, (lines.length * lineH) / 2 + 16 * scale);
    }

    ctx.restore();
  }
}
