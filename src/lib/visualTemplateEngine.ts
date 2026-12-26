import { ReelProject, RuntimeMotionCode, StyleDNA, VisualTemplateId } from '../types/timeline';
import { computeSpring, interpolateClamp } from './canvasCaptionRenderer';

export interface DrawVisualTemplateParams {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  progress: number;
  durationSec: number;
  motion: RuntimeMotionCode;
  style: StyleDNA;
  primaryMedia?: CanvasImageSource | null;
  primaryMediaW?: number;
  primaryMediaH?: number;
  secondaryMedia?: CanvasImageSource | null;
  secondaryMediaW?: number;
  secondaryMediaH?: number;
}

export function resolveEffectiveTemplateId(
  motion: RuntimeMotionCode,
  style: StyleDNA
): VisualTemplateId {
  if (motion.templateId) {
    if (motion.templateId === 'broll_footage' && !motion.videoBrollUrl && !motion.imageUrl) {
      return 'grid_stat_card';
    }
    return motion.templateId;
  }
  if (motion.videoBrollUrl) return 'broll_footage';
  if (motion.imageUrl) return 'photo_spotlight';
  if (style.id === 'sample_3_grid_redbox') return 'red_marker_statement';
  if (style.id === 'sample_1_cream_split') return 'progress_checklist';
  if (style.id === 'sample_4_cinema_broll') return 'minimal_typographic_cut';
  return 'grid_stat_card';
}

function isLightHexColor(hex?: string): boolean {
  if (!hex || typeof hex !== 'string') return false;
  const clean = hex.trim().replace('#', '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return r * 0.299 + g * 0.587 + b * 0.114 > 155;
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return r * 0.299 + g * 0.587 + b * 0.114 > 155;
  }
  return false;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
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

function drawMediaCover(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  sw0: number,
  sh0: number,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  zoom = 1.0,
  offsetYRatio = 0.5
) {
  const vw = Math.max(1, sw0);
  const vh = Math.max(1, sh0);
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
    sy = (vh - sh) * Math.max(0, Math.min(1, offsetYRatio));
  }

  if (zoom > 1.001) {
    const zw = sw / zoom;
    const zh = sh / zoom;
    sx += (sw - zw) / 2;
    sy += (sh - zh) / 2;
    sw = zw;
    sh = zh;
  }

  ctx.drawImage(source, sx, sy, sw, sh, dx, dy, dw, dh);
}

function drawPaperGrid(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  lightSurface: boolean
) {
  ctx.save();
  ctx.strokeStyle = lightSurface ? 'rgba(23, 20, 58, 0.065)' : 'rgba(255, 255, 255, 0.055)';
  ctx.lineWidth = 1.5;
  const step = 64;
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

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3
): string[] {
  const words = (text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
      if (lines.length >= maxLines - 1) break;
    } else {
      line = test;
    }
  }
  if (line && lines.length < maxLines) {
    const usedCount = lines.join(' ').split(/\s+/).filter(Boolean).length;
    const rem = words.slice(usedCount);
    let finalLine = rem.join(' ');
    while (rem.length > 1 && ctx.measureText(finalLine).width > maxWidth) {
      rem.pop();
      finalLine = `${rem.join(' ')}...`;
    }
    lines.push(finalLine);
  }
  return lines.slice(0, maxLines);
}

function drawBadgePill(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  bgColor: string,
  fgColor: string,
  fontSize = 26
) {
  const label = (text || 'HIGHLIGHT').trim().toUpperCase().slice(0, 26);
  ctx.save();
  ctx.font = `800 ${fontSize}px 'JetBrains Mono', 'Montserrat', sans-serif`;
  const tw = ctx.measureText(label).width;
  const pw = tw + 40;
  const ph = fontSize + 24;
  ctx.shadowColor = 'rgba(0,0,0,0.28)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = bgColor;
  roundRect(ctx, cx - pw / 2, cy - ph / 2, pw, ph, ph / 2);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = fgColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, cx, cy + 1);
  ctx.restore();
}

export function drawVisualTemplateToCanvas(params: DrawVisualTemplateParams): void {
  const {
    ctx,
    width,
    height,
    progress,
    durationSec,
    motion,
    style,
    primaryMedia,
    primaryMediaW = 1080,
    primaryMediaH = 1920,
    secondaryMedia,
    secondaryMediaW = 720,
    secondaryMediaH = 720,
  } = params;

  const scale = width / 1080;
  const mode = motion.mode || 'split_pip';
  const isOverlay = mode === 'overlay';
  const isSplitPip = mode === 'split_pip';

  const templateId = resolveEffectiveTemplateId(motion, style);
  const frameNum = Math.round(progress * Math.max(15, durationSec * 30));
  const enterSpr = Math.min(
    1.04,
    computeSpring(frameNum, 30, { damping: 14, stiffness: 190, mass: 0.7 })
  );
  const enterAlpha = interpolateClamp(progress, [0, 0.14], [0, 1]);
  const enterY = 26 * (1 - Math.min(1, enterSpr));

  const accent = style.primaryAccent || '#5546FF';
  const secondary = style.secondaryAccent || '#FF7BCA';
  const neon = '#BFFF0A';
  const logicalW = 1080;
  const zoneTop = isOverlay ? 95 : isSplitPip ? 42 : 95;
  const zoneBottom = isOverlay ? 520 : isSplitPip ? 960 : 1290;
  const zoneH = zoneBottom - zoneTop;
  const zoneCenterY = (zoneTop + zoneBottom) / 2;

  const headline = (motion.headline || motion.label || 'Key Highlight').trim();
  const subline = (motion.subline || '').trim();
  const badge = (motion.badgeText || '').trim();
  const metric = (motion.metricValue || '').trim();

  const defaultBg =
    motion.bgColor ||
    style.cardBgColor ||
    (templateId === 'collage_triptych' || templateId === 'broll_footage'
      ? '#0D0D10'
      : '#EFECE6');
  const lightSurface = isLightHexColor(defaultBg);
  const fgText = lightSurface ? '#121114' : '#FFFFFF';
  const mutedText = lightSurface ? 'rgba(18, 17, 20, 0.68)' : 'rgba(255, 255, 255, 0.72)';

  ctx.save();
  ctx.scale(scale, scale);

  // Canvas Background Layer (fullscreen / split_pip fill)
  if (!isOverlay) {
    const bgH = isSplitPip ? 1120 : 1920;
    ctx.fillStyle = defaultBg;
    ctx.fillRect(0, 0, logicalW, bgH);

    if (
      templateId === 'grid_stat_card' ||
      templateId === 'red_marker_statement' ||
      templateId === 'progress_checklist'
    ) {
      drawPaperGrid(ctx, logicalW, bgH, lightSurface);
    }
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 1. REAL B-ROLL VIDEO FOOTAGE (Fullscreen / Split-PiP / Floating Overlay)
  // ───────────────────────────────────────────────────────────────────────────
  if (templateId === 'broll_footage' && primaryMedia) {
    const zoom = 1.0 + progress * 0.06;
    if (mode === 'fullscreen') {
      drawMediaCover(ctx, primaryMedia, primaryMediaW, primaryMediaH, 0, 0, logicalW, 1920, zoom);
      const vGrad = ctx.createLinearGradient(0, 0, 0, 1920);
      vGrad.addColorStop(0, 'rgba(0,0,0,0.22)');
      vGrad.addColorStop(0.5, 'rgba(0,0,0,0.08)');
      vGrad.addColorStop(0.85, 'rgba(0,0,0,0.58)');
      vGrad.addColorStop(1, 'rgba(0,0,0,0.72)');
      ctx.fillStyle = vGrad;
      ctx.fillRect(0, 0, logicalW, 1920);
      if (badge) {
        drawBadgePill(ctx, badge, 540, 185, accent, '#FFFFFF', 26);
      }
    } else if (isSplitPip) {
      ctx.save();
      ctx.globalAlpha = enterAlpha;
      const fx = 66;
      const fy = zoneTop + 26 + enterY;
      const fw = 948;
      const fh = zoneH - 52;
      ctx.shadowColor = 'rgba(0,0,0,0.28)';
      ctx.shadowBlur = 38;
      ctx.shadowOffsetY = 14;
      ctx.fillStyle = '#0D0D10';
      roundRect(ctx, fx, fy, fw, fh, 42);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = enterAlpha;
      roundRect(ctx, fx, fy, fw, fh, 42);
      ctx.clip();
      drawMediaCover(ctx, primaryMedia, primaryMediaW, primaryMediaH, fx, fy, fw, fh, zoom);
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = lightSurface ? '#121114' : accent;
      ctx.lineWidth = 4;
      roundRect(ctx, fx, fy, fw, fh, 42);
      ctx.stroke();
      if (badge) {
        drawBadgePill(ctx, badge, 540, fy + 44, accent, '#FFFFFF', 24);
      }
      ctx.restore();
    } else {
      // Overlay PiP card
      const fx = 210;
      const fy = zoneTop + enterY;
      const fw = 660;
      const fh = 390;
      ctx.save();
      ctx.globalAlpha = enterAlpha;
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 34;
      ctx.fillStyle = '#0D0D10';
      roundRect(ctx, fx, fy, fw, fh, 34);
      ctx.fill();
      roundRect(ctx, fx, fy, fw, fh, 34);
      ctx.clip();
      drawMediaCover(ctx, primaryMedia, primaryMediaW, primaryMediaH, fx, fy, fw, fh, zoom);
      ctx.restore();
      ctx.save();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 4;
      roundRect(ctx, fx, fy, fw, fh, 34);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 2. REAL EXACT PHOTO SPOTLIGHT CARD (Supports Single OR Dual Photo Collage)
  // ───────────────────────────────────────────────────────────────────────────
  if (templateId === 'photo_spotlight' && primaryMedia) {
    const imgZoom = 1.0 + progress * 0.055;

    if (secondaryMedia && !isOverlay) {
      const cardW = isSplitPip ? 426 : 440;
      const cardH = isSplitPip ? 530 : 650;
      const gap = 24;
      const yPos = (zoneCenterY - cardH / 2 - (isSplitPip ? 50 : 80)) + enterY;
      const leftX = 540 - cardW - gap / 2;
      const rightX = 540 + gap / 2;

      [
        { x: leftX, m: primaryMedia, w: primaryMediaW, h: primaryMediaH, border: lightSurface ? '#17143A' : accent, offsetY: enterY * 0.8 },
        { x: rightX, m: secondaryMedia, w: secondaryMediaW, h: secondaryMediaH, border: lightSurface ? accent : neon, offsetY: -enterY * 0.4 },
      ].forEach((panel) => {
        ctx.save();
        ctx.globalAlpha = enterAlpha;
        ctx.shadowColor = 'rgba(0,0,0,0.28)';
        ctx.shadowBlur = 32;
        ctx.shadowOffsetY = 12;
        ctx.fillStyle = '#121114';
        roundRect(ctx, panel.x, yPos + panel.offsetY, cardW, cardH, 30);
        ctx.fill();
        roundRect(ctx, panel.x, yPos + panel.offsetY, cardW, cardH, 30);
        ctx.clip();
        drawMediaCover(ctx, panel.m, panel.w, panel.h, panel.x, yPos + panel.offsetY, cardW, cardH, imgZoom);
        ctx.restore();
        ctx.save();
        ctx.globalAlpha = enterAlpha;
        ctx.strokeStyle = panel.border;
        ctx.lineWidth = 4.5;
        roundRect(ctx, panel.x, yPos + panel.offsetY, cardW, cardH, 30);
        ctx.stroke();
        ctx.restore();
      });

      if (badge) {
        drawBadgePill(ctx, badge, 540, yPos - 10, accent, '#FFFFFF', 24);
      }
      ctx.save();
      ctx.globalAlpha = enterAlpha;
      ctx.font = `900 ${isSplitPip ? 44 : 50}px 'Montserrat', 'Inter', sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = fgText;
      const lines = wrapLines(ctx, headline, 880, 2);
      lines.forEach((line, i) => {
        ctx.fillText(line, 540, yPos + cardH + 28 + i * 54);
      });
      ctx.restore();
      ctx.restore();
      return;
    }

    const fw = isOverlay ? 620 : isSplitPip ? 880 : 900;
    const fh = isOverlay ? 360 : isSplitPip ? 620 : 760;
    const fx = (logicalW - fw) / 2;
    const fy = (isOverlay ? zoneTop : zoneCenterY - fh / 2 - (isSplitPip ? 70 : 100)) + enterY;

    ctx.save();
    ctx.globalAlpha = enterAlpha;
    ctx.shadowColor = 'rgba(0,0,0,0.32)';
    ctx.shadowBlur = 40;
    ctx.shadowOffsetY = 16;
    ctx.fillStyle = '#121114';
    roundRect(ctx, fx, fy, fw, fh, 36);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = enterAlpha;
    roundRect(ctx, fx, fy, fw, fh, 36);
    ctx.clip();
    drawMediaCover(ctx, primaryMedia, primaryMediaW, primaryMediaH, fx, fy, fw, fh, imgZoom);
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = enterAlpha;
    ctx.strokeStyle = lightSurface ? '#17143A' : accent;
    ctx.lineWidth = 5;
    roundRect(ctx, fx, fy, fw, fh, 36);
    ctx.stroke();

    if (badge) {
      drawBadgePill(ctx, badge, 540, fy, accent, '#FFFFFF', 24);
    }

    if (!isOverlay) {
      ctx.font = `900 ${isSplitPip ? 46 : 52}px 'Montserrat', 'Inter', sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = fgText;
      const lines = wrapLines(ctx, headline, 880, 2);
      lines.forEach((line, i) => {
        ctx.fillText(line, 540, fy + fh + 32 + i * 56);
      });
    }
    ctx.restore();
    ctx.restore();
    return;
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 3. 3-FRAME STACKED CINEMA COLLAGE (samples (4) look!)
  // ───────────────────────────────────────────────────────────────────────────
  if (templateId === 'collage_triptych') {
    ctx.save();
    ctx.globalAlpha = enterAlpha;
    const stripCount = 3;
    const gap = 14;
    const containerH = isOverlay ? 390 : isSplitPip ? 820 : 1120;
    const stripH = (containerH - gap * (stripCount - 1)) / stripCount;
    const fw = isOverlay ? 720 : 940;
    const fx = (logicalW - fw) / 2;
    const startY = (isOverlay ? zoneTop : zoneCenterY - containerH / 2) + enterY;

    const offsets = [0.22, 0.5, 0.78];
    const imgs = [
      primaryMedia,
      secondaryMedia || primaryMedia,
      primaryMedia || secondaryMedia,
    ];
    const dims = [
      [primaryMediaW, primaryMediaH],
      secondaryMedia ? [secondaryMediaW, secondaryMediaH] : [primaryMediaW, primaryMediaH],
      [primaryMediaW, primaryMediaH],
    ];

    for (let i = 0; i < stripCount; i++) {
      const sy = startY + i * (stripH + gap);
      const slideOffset = (1 - Math.min(1, enterSpr)) * (i % 2 === 0 ? -40 : 40);
      ctx.save();
      roundRect(ctx, fx + slideOffset, sy, fw, stripH, 24);
      ctx.clip();
      const src = imgs[i];
      if (src) {
        drawMediaCover(
          ctx,
          src,
          dims[i][0],
          dims[i][1],
          fx + slideOffset,
          sy,
          fw,
          stripH,
          1.06 + progress * 0.05,
          offsets[i]
        );
      } else {
        const g = ctx.createLinearGradient(fx, sy, fx + fw, sy + stripH);
        g.addColorStop(0, i === 1 ? accent : '#1C1838');
        g.addColorStop(1, '#0B0B0D');
        ctx.fillStyle = g;
        ctx.fillRect(fx + slideOffset, sy, fw, stripH);
      }
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.fillRect(fx + slideOffset, sy, fw, stripH);
      ctx.restore();
    }

    // Center bold + serif italic typography across the collage
    ctx.shadowColor = 'rgba(0,0,0,0.85)';
    ctx.shadowBlur = 24;
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `italic 700 ${isOverlay ? 44 : 58}px 'Playfair Display', Georgia, serif`;
    const lines = wrapLines(ctx, headline, fw - 80, 2);
    const totalH = lines.length * 66;
    lines.forEach((line, idx) => {
      ctx.fillText(line, 540, startY + containerH / 2 - totalH / 2 + idx * 68 + 26);
    });
    ctx.restore();
    ctx.restore();
    return;
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 4. WHITE / CREAM GRID + CRIMSON / ACCENT MARKER STATEMENT (samples (3) look!)
  // ───────────────────────────────────────────────────────────────────────────
  if (templateId === 'red_marker_statement') {
    const markerColor = accent === '#BFFF0A' ? '#D90429' : accent;
    const cardW = isOverlay ? 760 : 920;
    const cardH = isOverlay ? 320 : isSplitPip ? 660 : 820;
    const cx = 540;
    const cy = (isOverlay ? zoneTop + 170 : zoneCenterY) + enterY;

    ctx.save();
    ctx.globalAlpha = enterAlpha;

    if (isOverlay) {
      ctx.shadowColor = 'rgba(0,0,0,0.22)';
      ctx.shadowBlur = 26;
      ctx.fillStyle = '#F7F5F0';
      roundRect(ctx, cx - cardW / 2, cy - cardH / 2, cardW, cardH, 32);
      ctx.fill();
      ctx.shadowColor = 'transparent';
    }

    // Optional real photo thumbnail badge at top if fetched
    let textAnchorY = cy;
    if (primaryMedia && !isOverlay) {
      const pw = 360;
      const ph = 220;
      const px = cx - pw / 2;
      const py = cy - cardH / 2 + 28;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.18)';
      ctx.shadowBlur = 22;
      ctx.fillStyle = '#FFFFFF';
      roundRect(ctx, px, py, pw, ph, 24);
      ctx.fill();
      roundRect(ctx, px, py, pw, ph, 24);
      ctx.clip();
      drawMediaCover(ctx, primaryMedia, primaryMediaW, primaryMediaH, px, py, pw, ph, 1.04);
      ctx.restore();
      ctx.strokeStyle = markerColor;
      ctx.lineWidth = 4;
      roundRect(ctx, px, py, pw, ph, 24);
      ctx.stroke();
      textAnchorY = cy + 95;
    }

    // Top italic setup phrase
    const setupLine = subline || badge || 'key takeaway';
    ctx.font = `italic 600 ${isOverlay ? 36 : 44}px 'Playfair Display', Georgia, serif`;
    ctx.fillStyle = isOverlay ? '#17143A' : fgText;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(setupLine.slice(0, 32), cx, textAnchorY - 64);

    // Highlighted marker box animating left -> right
    const wipeRatio = interpolateClamp(progress, [0.02, 0.25], [0.15, 1.0]);
    const mainFont = `900 ${isOverlay ? 46 : 62}px 'Montserrat', 'Inter', sans-serif`;
    ctx.font = mainFont;
    const displayLine = headline.slice(0, 26);
    const boxW = Math.min(cardW - 60, ctx.measureText(displayLine).width + 64);
    const boxH = isOverlay ? 76 : 96;

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.22)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 10;
    ctx.fillStyle = markerColor;
    roundRect(ctx, cx - boxW / 2, textAnchorY + 8 - boxH / 2, boxW * wipeRatio, boxH, 12);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(displayLine, cx, textAnchorY + 10);
    ctx.restore();
    ctx.restore();
    return;
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 5. GRID STAT / RISING BAR CHART CARD (samples (1) + (3) look!)
  // ───────────────────────────────────────────────────────────────────────────
  if (templateId === 'grid_stat_card') {
    const cw = isOverlay ? 760 : 880;
    const ch = isOverlay ? 340 : isSplitPip ? 660 : 780;
    const left = (logicalW - cw) / 2;
    const top = (isOverlay ? zoneTop : zoneCenterY - ch / 2) + enterY;

    ctx.save();
    ctx.globalAlpha = enterAlpha;
    ctx.shadowColor = 'rgba(0,0,0,0.2)';
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 12;
    ctx.fillStyle = lightSurface ? '#FFFFFF' : '#1E1A46';
    roundRect(ctx, left, top, cw, ch, 36);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = lightSurface ? '#17143A' : accent;
    ctx.lineWidth = 4;
    roundRect(ctx, left, top, cw, ch, 36);
    ctx.stroke();

    // Only draw a prominent numeric metric when the speaker actually used a real number/stat
    if (metric) {
      ctx.font = `900 ${isOverlay ? 74 : 110}px 'Syne', 'Montserrat', sans-serif`;
      ctx.fillStyle = accent === '#BFFF0A' && lightSurface ? '#5546FF' : accent;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(metric.slice(0, 12), left + 54, top + (isOverlay ? 110 : 160));

      ctx.font = `800 ${isOverlay ? 34 : 44}px 'Montserrat', sans-serif`;
      ctx.fillStyle = lightSurface ? '#121114' : '#FFFFFF';
      const lines = wrapLines(ctx, headline, cw - 360, 2);
      lines.forEach((l, i) => {
        ctx.fillText(l, left + 54, top + (isOverlay ? 190 : 275) + i * 50);
      });
    } else {
      ctx.font = `900 ${isOverlay ? 44 : 56}px 'Syne', 'Montserrat', sans-serif`;
      ctx.fillStyle = lightSurface ? '#121114' : '#FFFFFF';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const lines = wrapLines(ctx, headline, cw - 350, 3);
      lines.forEach((l, i) => {
        ctx.fillText(l, left + 54, top + (isOverlay ? 110 : 165) + i * 62);
      });
    }

    // Animated rising bars on the right side
    const barProgress = interpolateClamp(progress, [0.05, 0.42], [0.1, 1.0]);
    const baseLineY = top + ch - 76;
    const barHeights = [90, 145, 215].map((bh) => bh * (isOverlay ? 0.65 : 1) * barProgress);
    const barColors = [secondary, accent, neon];
    const barStartX = left + cw - 270;
    for (let b = 0; b < 3; b++) {
      const bx = barStartX + b * 74;
      const bh = barHeights[b];
      ctx.fillStyle = barColors[b];
      roundRect(ctx, bx, baseLineY - bh, 52, bh, 14);
      ctx.fill();
    }

    if (subline && !isOverlay) {
      ctx.font = `600 28px 'Inter', sans-serif`;
      ctx.fillStyle = lightSurface ? '#555166' : 'rgba(255,255,255,0.72)';
      ctx.fillText(subline.slice(0, 40), left + 54, top + ch - 78);
    }

    ctx.restore();
    ctx.restore();
    return;
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 6. CLEAN SPOKEN TAKEAWAY & STEPS CARD (Zero fake loading percentages)
  // ───────────────────────────────────────────────────────────────────────────
  if (templateId === 'progress_checklist') {
    const cw = isOverlay ? 780 : 900;
    const ch = isOverlay ? 320 : isSplitPip ? 620 : 720;
    const left = (logicalW - cw) / 2;
    const top = (isOverlay ? zoneTop : zoneCenterY - ch / 2) + enterY;

    ctx.save();
    ctx.globalAlpha = enterAlpha;
    ctx.shadowColor = 'rgba(0,0,0,0.22)';
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 14;
    ctx.fillStyle = lightSurface ? '#FFFFFF' : '#181533';
    roundRect(ctx, left, top, cw, ch, 34);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = lightSurface ? '#17143A' : accent;
    ctx.lineWidth = 3.5;
    roundRect(ctx, left, top, cw, ch, 34);
    ctx.stroke();

    // Window dots header
    const dotColors = ['#FF5F56', '#FFBD2E', '#27C93F'];
    dotColors.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(left + 46 + i * 32, top + 44, 10, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.font = `900 ${isOverlay ? 36 : 48}px 'Montserrat', sans-serif`;
    ctx.fillStyle = lightSurface ? '#121114' : '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const lines = wrapLines(ctx, headline, cw - 110, 2);
    lines.forEach((l, i) => ctx.fillText(l, left + 54, top + 96 + i * 56));

    // Animated horizontal highlight line + crisp spoken caption rows
    const fillRatio = interpolateClamp(progress, [0.05, 0.75], [0.2, 1.0]);
    const barY = top + (isOverlay ? 210 : 250);
    const barW = cw - 108;
    ctx.fillStyle = lightSurface ? '#ECE8DF' : 'rgba(255,255,255,0.12)';
    roundRect(ctx, left + 54, barY, barW, 12, 6);
    ctx.fill();
    ctx.fillStyle = accent;
    roundRect(ctx, left + 54, barY, Math.max(24, barW * fillRatio), 12, 6);
    ctx.fill();

    if (!isOverlay) {
      const displaySub = subline || headline;
      const chunks = displaySub.split(/[,.;]+/).map((s) => s.trim()).filter(Boolean);
      const bullets =
        chunks.length >= 2
          ? chunks.slice(0, 2)
          : [displaySub.slice(0, 38), metric ? `${metric} key benchmark` : headline.slice(0, 36)].filter(Boolean);

      bullets.forEach((itemText, idx) => {
        const rowY = barY + 56 + idx * 92;
        const rowAlpha = interpolateClamp(progress, [idx * 0.14, idx * 0.14 + 0.18], [0, 1]);
        ctx.save();
        ctx.globalAlpha = rowAlpha * enterAlpha;
        ctx.fillStyle = lightSurface ? '#F4F2FF' : 'rgba(255,255,255,0.08)';
        roundRect(ctx, left + 54, rowY, barW, 72, 18);
        ctx.fill();

        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(left + 94, rowY + 36, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(left + 86, rowY + 36);
        ctx.lineTo(left + 92, rowY + 42);
        ctx.lineTo(left + 103, rowY + 29);
        ctx.stroke();

        ctx.font = `700 28px 'Inter', sans-serif`;
        ctx.fillStyle = lightSurface ? '#17143A' : '#FFFFFF';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(itemText.slice(0, 36), left + 128, rowY + 36);
        ctx.restore();
      });
    }

    ctx.restore();
    ctx.restore();
    return;
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 7. SPLIT COMPARISON VS CARD
  // ───────────────────────────────────────────────────────────────────────────
  if (templateId === 'split_comparison_vs') {
    const fw = isOverlay ? 330 : 420;
    const fh = isOverlay ? 280 : isSplitPip ? 500 : 580;
    const gap = 36;
    const leftX = 540 - fw - gap / 2;
    const rightX = 540 + gap / 2;
    const fy = (isOverlay ? zoneTop + 20 : zoneCenterY - fh / 2) + enterY;

    ctx.save();
    ctx.globalAlpha = enterAlpha;
    [
      { x: leftX, media: primaryMedia, mw: primaryMediaW, mh: primaryMediaH, border: accent, title: subline || 'Before' },
      { x: rightX, media: secondaryMedia || primaryMedia, mw: secondaryMedia ? secondaryMediaW : primaryMediaW, mh: secondaryMedia ? secondaryMediaH : primaryMediaH, border: neon, title: headline || 'After' },
    ].forEach((side) => {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.28)';
      ctx.shadowBlur = 24;
      ctx.fillStyle = '#17143A';
      roundRect(ctx, side.x, fy, fw, fh, 30);
      ctx.fill();
      roundRect(ctx, side.x, fy, fw, fh, 30);
      ctx.clip();
      if (side.media) {
        drawMediaCover(ctx, side.media, side.mw, side.mh, side.x, fy, fw, fh, 1.04);
      }
      ctx.restore();
      ctx.strokeStyle = side.border;
      ctx.lineWidth = 4.5;
      roundRect(ctx, side.x, fy, fw, fh, 30);
      ctx.stroke();

      drawBadgePill(ctx, side.title.slice(0, 14), side.x + fw / 2, fy + fh - 44, '#17143A', '#FFFFFF', 22);
    });

    drawBadgePill(ctx, 'VS', 540, fy + fh / 2, accent, '#FFFFFF', 30);
    ctx.restore();
    ctx.restore();
    return;
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 8. MINIMAL TYPOGRAPHIC CUTAWAY (samples (4) & (2) look!)
  // ───────────────────────────────────────────────────────────────────────────
  ctx.save();
  ctx.globalAlpha = enterAlpha;
  const typoSize = isOverlay ? 52 : 76;
  const centerY = (isOverlay ? zoneTop + 170 : zoneCenterY) + enterY;

  if (isOverlay) {
    ctx.fillStyle = 'rgba(18, 17, 20, 0.86)';
    roundRect(ctx, 160, centerY - 110, 760, 220, 32);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    roundRect(ctx, 160, centerY - 110, 760, 220, 32);
    ctx.stroke();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = isOverlay ? '#FFFFFF' : fgText;
  ctx.font = `italic 700 ${typoSize}px 'Playfair Display', Georgia, serif`;
  const lines = wrapLines(ctx, headline, 860, 3);
  const totalH = lines.length * (typoSize * 1.15);
  lines.forEach((l, i) => {
    ctx.fillText(l, 540, centerY - totalH / 2 + i * (typoSize * 1.15) + typoSize * 0.5);
  });

  if (subline && !isOverlay) {
    ctx.font = `600 32px 'Inter', sans-serif`;
    ctx.fillStyle = mutedText;
    ctx.fillText(subline.slice(0, 44), 540, centerY + totalH / 2 + 44);
  }
  ctx.restore();
  ctx.restore();
}

export type _UnusedProjectCheck = ReelProject;
