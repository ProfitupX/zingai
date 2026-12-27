import {
  CaptionAnimationStyle,
  CaptionWord,
  StyleDNA,
  TransitionType,
  WordStyle,
} from '../types/timeline';

export interface WordPhrase {
  words: CaptionWord[];
  startSec: number;
  endSec: number;
}

/**
 * Exact Remotion-compatible damped harmonic spring curve (frames -> 0..1+ overshoot).
 */
export function computeSpring(
  frame: number,
  fps: number,
  config: { damping: number; stiffness: number; mass: number }
): number {
  const f = Math.max(0, frame);
  if (f === 0) return 0;
  const t = f / Math.max(1, fps);
  const { damping, stiffness, mass } = config;
  const omega0 = Math.sqrt(stiffness / mass);
  const zeta = damping / (2 * Math.sqrt(stiffness * mass));

  if (zeta < 1) {
    const omegaD = omega0 * Math.sqrt(1 - zeta * zeta);
    const val =
      1 -
      Math.exp(-zeta * omega0 * t) *
        (Math.cos(omegaD * t) + (zeta / Math.sqrt(1 - zeta * zeta)) * Math.sin(omegaD * t));
    return val;
  }
  const val = 1 - Math.exp(-omega0 * t) * (1 + omega0 * t);
  return val;
}

export function interpolateClamp(
  value: number,
  inRange: [number, number],
  outRange: [number, number]
): number {
  const [inMin, inMax] = inRange;
  const [outMin, outMax] = outRange;
  if (Math.abs(inMax - inMin) < 1e-6) return outMax;
  const raw = (value - inMin) / (inMax - inMin);
  const t = Math.max(0, Math.min(1, raw));
  return outMin + t * (outMax - outMin);
}

/**
 * Shared eased camera zoom & pan curve used identically by Remotion AND mobile/desktop MP4 exports
 * so punch-ins and pull-backs glide organically instead of stiff linear drift.
 */
export function computeSegmentCameraTransform(
  localFrame: number,
  totalFrames: number,
  zoomFrom = 1.0,
  zoomTo = 1.07,
  panFrom = 0,
  panTo = 0,
  isSplitPip = false,
  panYFrom = 0,
  panYTo = 0,
  rotateDegFrom = 0,
  rotateDegTo = 0
): { scale: number; panX: number; panY: number; rotateDeg: number } {
  const t = Math.max(0, Math.min(1, localFrame / Math.max(1, totalFrames)));
  const eased = 1 - Math.pow(1 - t, 3);
  if (isSplitPip) {
    const pipScale = 1.0 + eased * 0.045;
    const pipPanX = (panFrom + eased * (panTo - panFrom)) * 0.35;
    return {
      scale: pipScale,
      panX: pipPanX,
      panY: -eased * 4,
      rotateDeg: (rotateDegFrom + eased * (rotateDegTo - rotateDegFrom)) * 0.25,
    };
  }
  const scale = zoomFrom + eased * (zoomTo - zoomFrom);
  const panX = panFrom + eased * (panTo - panFrom);
  const panY = panYFrom + eased * (panYTo - panYFrom) + Math.sin(t * Math.PI) * -4;
  const rotateDeg = rotateDegFrom + eased * (rotateDegTo - rotateDegFrom);
  return { scale, panX, panY, rotateDeg };
}

export function groupIntoPhrases(words: CaptionWord[], wordsPerBeat = 3): WordPhrase[] {
  const maxWords = Math.max(1, Math.min(3, Math.round(wordsPerBeat)));
  const maxChars = maxWords === 1 ? 12 : maxWords === 2 ? 15 : 18;
  const phrases: WordPhrase[] = [];
  let current: CaptionWord[] = [];
  let currentChars = 0;

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const wordLen = w.text.length;

    if (
      current.length > 0 &&
      (current.length >= maxWords || currentChars + 1 + wordLen > maxChars)
    ) {
      phrases.push({
        words: current,
        startSec: current[0].startSec,
        endSec: current[current.length - 1].endSec + 0.14,
      });
      current = [];
      currentChars = 0;
    }

    current.push(w);
    currentChars += (current.length > 1 ? 1 : 0) + wordLen;

    const forceBreakAfter =
      w.lineBreakAfter || /[,.!?]$/.test(w.text) || i === words.length - 1;

    if (forceBreakAfter && current.length > 0) {
      phrases.push({
        words: current,
        startSec: current[0].startSec,
        endSec: current[current.length - 1].endSec + 0.08,
      });
      current = [];
      currentChars = 0;
    }
  }

  for (let i = 0; i < phrases.length - 1; i++) {
    const nextStart = phrases[i + 1].startSec;
    if (phrases[i].endSec > nextStart - 0.01) {
      phrases[i].endSec = Math.max(
        phrases[i].words[phrases[i].words.length - 1].endSec,
        nextStart - 0.01
      );
    }
  }
  return phrases;
}

interface WordMotionTransform {
  visible: boolean;
  opacity: number;
  scale: number;
  translateX: number;
  translateY: number;
  rotateRad: number;
  blurPx: number;
  wipeRightRatio: number; // 0 = full, 1 = clipped away
}

function computeCanvasWordMotion(
  anim: CaptionAnimationStyle,
  localFrame: number,
  isActiveNow: boolean,
  fps: number
): WordMotionTransform {
  if (anim === 'karaoke_glow') {
    const pop = computeSpring(localFrame, fps, { damping: 14, stiffness: 220, mass: 0.6 });
    const isSpoken = localFrame >= 0;
    const targetScale = isActiveNow ? 1.1 : isSpoken ? 1.0 : 0.96;
    const opacity = isActiveNow ? 1 : isSpoken ? 0.92 : 0.42;
    return {
      visible: true,
      opacity,
      scale: 0.96 + Math.min(1.15, Math.max(0, pop)) * (targetScale - 0.96),
      translateX: 0,
      translateY: 0,
      rotateRad: 0,
      blurPx: 0,
      wipeRightRatio: 0,
    };
  }

  if (localFrame < -2) {
    return {
      visible: false,
      opacity: 0,
      scale: 1,
      translateX: 0,
      translateY: 0,
      rotateRad: 0,
      blurPx: 0,
      wipeRightRatio: 0,
    };
  }

  const f = Math.max(0, localFrame + 1);
  const spr = computeSpring(
    f,
    fps,
    anim === 'bounce_drop'
      ? { damping: 11, stiffness: 280, mass: 0.5 }
      : { damping: 16, stiffness: 330, mass: 0.42 }
  );

  switch (anim) {
    case 'slide_up':
      return {
        visible: true,
        opacity: interpolateClamp(spr, [0, 0.25], [0.65, 1]),
        scale: 1,
        translateX: 0,
        translateY: 18 * (1 - spr),
        rotateRad: 0,
        blurPx: 0,
        wipeRightRatio: 0,
      };
    case 'bounce_drop':
      return {
        visible: true,
        opacity: interpolateClamp(spr, [0, 0.2], [0.65, 1]),
        scale: 0.92 + 0.08 * spr,
        translateX: 0,
        translateY: -28 * (1 - spr),
        rotateRad: 0,
        blurPx: 0,
        wipeRightRatio: 0,
      };
    case 'blur_reveal':
      return {
        visible: true,
        opacity: interpolateClamp(f, [0, 2], [0.65, 1]),
        scale: 0.95 + 0.05 * spr,
        translateX: 0,
        translateY: 0,
        rotateRad: 0,
        blurPx: interpolateClamp(f, [0, 3], [6, 0]),
        wipeRightRatio: 0,
      };
    case 'type_snap':
      return {
        visible: f >= 0,
        opacity: 1,
        scale: 1,
        translateX: 0,
        translateY: 0,
        rotateRad: 0,
        blurPx: 0,
        wipeRightRatio: 0,
      };
    case 'wave_float':
      return {
        visible: true,
        opacity: interpolateClamp(spr, [0, 0.25], [0.65, 1]),
        scale: 0.88 + 0.12 * spr,
        translateX: 0,
        translateY: Math.sin(f * 0.24) * 5,
        rotateRad: 0,
        blurPx: 0,
        wipeRightRatio: 0,
      };
    case 'rotate_tilt':
      return {
        visible: true,
        opacity: interpolateClamp(spr, [0, 0.25], [0.65, 1]),
        scale: 0.88 + 0.12 * spr,
        translateX: 0,
        translateY: 0,
        rotateRad: ((-5 * (1 - spr)) * Math.PI) / 180,
        blurPx: 0,
        wipeRightRatio: 0,
      };
    case 'wipe_left':
      return {
        visible: true,
        opacity: 1,
        scale: 1,
        translateX: 0,
        translateY: 0,
        rotateRad: 0,
        blurPx: 0,
        wipeRightRatio: interpolateClamp(f, [0, 4], [1, 0]),
      };
    case 'slam_zoom':
      return {
        visible: true,
        opacity: interpolateClamp(f, [0, 2], [0.7, 1]),
        scale: 1.35 - 0.35 * spr,
        translateX: 0,
        translateY: 0,
        rotateRad: 0,
        blurPx: 0,
        wipeRightRatio: 0,
      };
    case 'spring_pop':
    default:
      return {
        visible: true,
        opacity: interpolateClamp(spr, [0, 0.25], [0.68, 1]),
        scale: 0.86 + 0.14 * spr,
        translateX: 0,
        translateY: 0,
        rotateRad: 0,
        blurPx: 0,
        wipeRightRatio: 0,
      };
  }
}

interface MeasuredWordBox {
  word: CaptionWord;
  text: string;
  fontCss: string;
  fontSizePx: number;
  boxWidth: number;
  boxHeight: number;
  padX: number;
  padY: number;
  extraRotateRad: number;
}

function measureStyledWord(
  ctx: CanvasRenderingContext2D,
  word: CaptionWord,
  displayText: string,
  style: StyleDNA
): MeasuredWordBox {
  const baseSize = style.captionFontSizePx || 56;
  const clonedWeight = style.referenceClone?.enabled ? style.referenceClone.fontWeight : undefined;

  let fontCss = `600 ${baseSize - 2}px 'Inter', 'Poppins', sans-serif`;
  let fontSizePx = baseSize - 2;
  let padX = 0;
  let padY = 4;
  let extraRotateRad = 0;

  switch (word.style as WordStyle) {
    case 'highlight_box':
      fontSizePx = baseSize + 2;
      fontCss = `${clonedWeight || 900} ${fontSizePx}px 'Montserrat', 'Inter', sans-serif`;
      padX = 22;
      padY = 8;
      break;
    case 'lime_sticker':
      fontSizePx = baseSize;
      fontCss = `800 ${fontSizePx}px 'Syne', 'Montserrat', sans-serif`;
      padX = 24;
      padY = 8;
      extraRotateRad = (-2.5 * Math.PI) / 180;
      break;
    case 'pink_glow':
      fontSizePx = baseSize + 4;
      fontCss = `700 ${fontSizePx}px 'Space Grotesk', 'Montserrat', sans-serif`;
      break;
    case 'serif_italic':
      fontSizePx = baseSize + 12;
      fontCss = `italic 700 ${fontSizePx}px 'Playfair Display', Georgia, serif`;
      padX = 4;
      break;
    case 'script':
      fontSizePx = baseSize + 20;
      fontCss = `700 ${fontSizePx}px 'Caveat', 'Dancing Script', cursive`;
      padX = 4;
      extraRotateRad = (-2 * Math.PI) / 180;
      break;
    case 'underline':
      fontSizePx = baseSize + 6;
      fontCss = `900 ${fontSizePx}px 'Montserrat', 'Inter', sans-serif`;
      break;
    case 'circle_sketch':
      fontSizePx = baseSize + 2;
      fontCss = `900 ${fontSizePx}px 'Montserrat', 'Inter', sans-serif`;
      padX = 14;
      padY = 6;
      break;
    case 'outline_stroke':
      fontSizePx = baseSize + 10;
      fontCss = `900 ${fontSizePx}px 'Anton', 'Montserrat', sans-serif`;
      break;
    case 'gradient_text':
      fontSizePx = baseSize + 6;
      fontCss = `800 ${fontSizePx}px 'Syne', 'Montserrat', sans-serif`;
      break;
    case 'mono_badge':
      fontSizePx = baseSize - 6;
      fontCss = `700 ${fontSizePx}px 'JetBrains Mono', monospace`;
      padX = 18;
      padY = 8;
      break;
    case 'marker_highlight':
      fontSizePx = baseSize;
      fontCss = `800 ${fontSizePx}px 'Montserrat', 'Inter', sans-serif`;
      padX = 16;
      padY = 4;
      break;
    case 'shadow_3d':
      fontSizePx = baseSize + 10;
      fontCss = `900 ${fontSizePx}px 'Anton', 'Montserrat', sans-serif`;
      break;
    case 'bold':
      fontSizePx = baseSize + 4;
      fontCss = `${clonedWeight || 900} ${fontSizePx}px 'Montserrat', 'Inter', sans-serif`;
      break;
    case 'regular':
    default: {
      fontSizePx = baseSize - 2;
      const regularFam =
        style.captionFontPair === 'luxury_serif'
          ? "'Inter', sans-serif"
          : style.captionFontPair === 'tech_grotesk'
          ? "'Space Grotesk', 'Inter', sans-serif"
          : "'Inter', 'Poppins', sans-serif";
      const regWeight =
        clonedWeight || (style.captionFontPair === 'luxury_serif' ? 500 : 600);
      fontCss = `${regWeight} ${fontSizePx}px ${regularFam}`;
      break;
    }
  }

  ctx.font = fontCss;
  const textWidth = ctx.measureText(displayText).width;
  return {
    word,
    text: displayText,
    fontCss,
    fontSizePx,
    boxWidth: textWidth + padX * 2,
    boxHeight: fontSizePx * 1.12 + padY * 2,
    padX,
    padY,
    extraRotateRad,
  };
}

function roundRectPath(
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

export function drawCanvasCaptions(params: {
  ctx: CanvasRenderingContext2D;
  canvasWidth: number;
  canvasHeight: number;
  words: CaptionWord[];
  segmentStartSec: number;
  currentSec: number;
  fps: number;
  style: StyleDNA;
  splitPip: boolean;
  fullscreenMotion: boolean;
  fullscreenBgColor?: string;
  animationOverride?: CaptionAnimationStyle;
}): void {
  const {
    ctx,
    canvasWidth,
    words,
    segmentStartSec,
    currentSec,
    fps,
    style,
    splitPip,
    fullscreenMotion,
    fullscreenBgColor,
    animationOverride,
  } = params;

  if (!words.length) return;
  const phrases = groupIntoPhrases(words, style.wordsPerBeat ?? 3);
  const activePhrase =
    phrases.find((p) => currentSec >= p.startSec - 0.065 && currentSec <= p.endSec) ||
    phrases.find((p, idx) => {
      const next = phrases[idx + 1];
      return (
        next &&
        currentSec > p.endSec &&
        currentSec < next.startSec &&
        next.startSec - p.endSec <= 1.2
      );
    });

  if (!activePhrase) return;

  const isLightFullscreen =
    fullscreenMotion &&
    typeof fullscreenBgColor === 'string' &&
    /^#(?:F|E|D)[0-9A-F]{5}$/i.test(fullscreenBgColor.trim());

  const baseTextColor = splitPip
    ? style.cardTextColor || '#121114'
    : isLightFullscreen
    ? '#121114'
    : style.captionTextColor || '#FFFFFF';

  const lightSurface = splitPip || isLightFullscreen;
  const primary = style.primaryAccent || '#6B2CF5';
  const secondary = style.secondaryAccent || '#FA4CA5';
  const animStyle = animationOverride || style.captionAnimation || 'spring_pop';

  const baseScale = canvasWidth / 1080;
  const seqAlignedStartSec = Math.round(segmentStartSec * fps) / fps;
  const frameInSeg = Math.round((currentSec - seqAlignedStartSec) * fps);

  ctx.save();
  ctx.scale(baseScale, baseScale);

  const logicalW = 1080;
  const logicalH = 1920;
  const maxContainerW = logicalW * 0.88;
  const containerLeft = logicalW * (Math.max(6, Math.max(25, Math.min(75, style.captionXPct ?? 50)) - 44) / 100);
  const yPct = splitPip
    ? 51
    : fullscreenMotion
    ? 79
    : Math.max(20, Math.min(82, style.captionYPct ?? 62));
  const centerY = (logicalH * yPct) / 100;

  const measured: MeasuredWordBox[] = [];
  for (const w of activePhrase.words) {
    const displayText =
      style.captionCase === 'uppercase'
        ? w.text.toUpperCase()
        : style.captionCase === 'lowercase'
        ? w.text.toLowerCase()
        : w.text;
    measured.push(measureStyledWord(ctx, w, displayText, style));
  }

  // Flex-wrap into rows matching CSS gap: 10px 16px
  const gapX = 16;
  const gapY = 10;
  const rows: { items: MeasuredWordBox[]; rowWidth: number; rowHeight: number }[] = [];
  let rowItems: MeasuredWordBox[] = [];
  let rowW = 0;
  let rowH = 0;

  for (const item of measured) {
    const nextW = rowItems.length === 0 ? item.boxWidth : rowW + gapX + item.boxWidth;
    if (rowItems.length > 0 && nextW > maxContainerW) {
      rows.push({ items: rowItems, rowWidth: rowW, rowHeight: rowH });
      rowItems = [item];
      rowW = item.boxWidth;
      rowH = item.boxHeight;
    } else {
      rowItems.push(item);
      rowW = nextW;
      rowH = Math.max(rowH, item.boxHeight);
    }
  }
  if (rowItems.length > 0) {
    rows.push({ items: rowItems, rowWidth: rowW, rowHeight: rowH });
  }

  const totalHeight =
    rows.reduce((acc, r) => acc + r.rowHeight, 0) + Math.max(0, rows.length - 1) * gapY;
  let cursorY = centerY - totalHeight / 2;

  const cloneCfg = style.referenceClone?.enabled ? style.referenceClone : undefined;
  const pillRadius = cloneCfg?.pillBorderRadiusPx || 10;

  for (const row of rows) {
    let cursorX =
      style.captionAlign === 'left'
        ? containerLeft
        : style.captionAlign === 'right'
        ? containerLeft + maxContainerW - row.rowWidth
        : containerLeft + (maxContainerW - row.rowWidth) / 2;

    for (const item of row.items) {
      const { word } = item;
      const wordStartFrame = Math.max(
        0,
        Math.round((word.startSec - seqAlignedStartSec) * fps)
      );
      const localFrame = frameInSeg - wordStartFrame;
      const isActiveNow =
        currentSec >= word.startSec - 0.04 && currentSec <= word.endSec + 0.05;
      const motion = computeCanvasWordMotion(animStyle, localFrame, isActiveNow, fps);

      if (motion.visible) {
        const cx = cursorX + item.boxWidth / 2 + motion.translateX;
        const cy = cursorY + row.rowHeight / 2 + motion.translateY;
        const f = Math.max(0, localFrame);
        const drawProgress = interpolateClamp(f, [1, 10], [0, 1]);

        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, motion.opacity));
        if (motion.blurPx > 0.3) {
          ctx.filter = `blur(${motion.blurPx.toFixed(1)}px)`;
        }
        ctx.translate(cx, cy);
        const totalRot = motion.rotateRad + item.extraRotateRad;
        if (totalRot !== 0) ctx.rotate(totalRot);
        if (motion.scale !== 1) ctx.scale(motion.scale, motion.scale);

        if (motion.wipeRightRatio > 0.01) {
          const hw = item.boxWidth / 2 + 24;
          const hh = item.boxHeight / 2 + 24;
          ctx.beginPath();
          ctx.rect(-hw, -hh, (hw * 2) * (1 - motion.wipeRightRatio), hh * 2);
          ctx.clip();
        }

        ctx.font = item.fontCss;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        const bw = item.boxWidth;
        const bh = item.boxHeight;
        const bx = -bw / 2;
        const by = -bh / 2;

        const applyBaseShadow = () => {
          ctx.shadowColor = lightSurface ? 'rgba(0,0,0,0.14)' : 'rgba(0,0,0,0.88)';
          ctx.shadowBlur = lightSurface ? 10 : 20;
          ctx.shadowOffsetX = 0;
          ctx.shadowOffsetY = lightSurface ? 2 : 6;
        };

        switch (word.style) {
          case 'highlight_box': {
            ctx.save();
            ctx.shadowColor = 'rgba(0,0,0,0.45)';
            ctx.shadowBlur = 24;
            ctx.shadowOffsetY = 12;
            ctx.fillStyle = primary;
            roundRectPath(ctx, bx, by, bw, bh, pillRadius);
            ctx.fill();
            ctx.restore();
            ctx.fillStyle = style.highlightTextColor || '#FFFFFF';
            if (cloneCfg && (cloneCfg.strokeWidthPx ?? 0) > 0) {
              ctx.lineWidth = cloneCfg.strokeWidthPx!;
              ctx.strokeStyle = cloneCfg.strokeColor || '#000000';
              ctx.strokeText(item.text, 0, 1);
            }
            ctx.fillText(item.text, 0, 1);
            break;
          }

          case 'lime_sticker': {
            ctx.save();
            ctx.shadowColor = 'rgba(0,0,0,0.4)';
            ctx.shadowBlur = 20;
            ctx.shadowOffsetY = 10;
            ctx.fillStyle = '#D4F458';
            roundRectPath(ctx, bx, by, bw, bh, bh / 2);
            ctx.fill();
            ctx.restore();
            ctx.fillStyle = '#121114';
            ctx.fillText(item.text, 0, 1);
            break;
          }

          case 'pink_glow': {
            ctx.save();
            ctx.shadowColor = secondary;
            ctx.shadowBlur = 24;
            ctx.fillStyle = '#FFFFFF';
            ctx.fillText(item.text, 0, 1);
            ctx.shadowBlur = 12;
            ctx.fillText(item.text, 0, 1);
            ctx.restore();
            break;
          }

          case 'underline': {
            applyBaseShadow();
            ctx.fillStyle = baseTextColor;
            ctx.fillText(item.text, 0, 0);
            ctx.shadowColor = 'transparent';
            if (drawProgress > 0.02) {
              const ux1 = bx - bw * 0.04;
              const ux2 = bx + bw * 1.04;
              const uy = bh / 2 + 4;
              const curX = ux1 + (ux2 - ux1) * drawProgress;
              ctx.strokeStyle = primary;
              ctx.lineWidth = 7;
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(ux1, uy);
              ctx.quadraticCurveTo((ux1 + curX) / 2, uy - 9 * drawProgress, curX, uy - 1);
              ctx.stroke();
            }
            break;
          }

          case 'circle_sketch': {
            applyBaseShadow();
            ctx.fillStyle = baseTextColor;
            ctx.fillText(item.text, 0, 0);
            ctx.shadowColor = 'transparent';
            if (drawProgress > 0.02) {
              ctx.strokeStyle = primary;
              ctx.lineWidth = 6;
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.ellipse(
                0,
                0,
                bw * 0.56,
                bh * 0.62,
                0,
                -Math.PI * 0.85,
                -Math.PI * 0.85 + Math.PI * 2 * drawProgress
              );
              ctx.stroke();
            }
            break;
          }

          case 'outline_stroke': {
            ctx.save();
            ctx.shadowColor = 'rgba(0,0,0,0.85)';
            ctx.shadowBlur = 16;
            ctx.shadowOffsetY = 6;
            ctx.strokeStyle = baseTextColor;
            ctx.lineWidth = 5;
            ctx.lineJoin = 'round';
            ctx.strokeText(item.text, 0, 1);
            ctx.shadowColor = 'transparent';
            ctx.fillStyle = 'rgba(18, 17, 20, 0.34)';
            ctx.fillText(item.text, 0, 1);
            ctx.restore();
            break;
          }

          case 'gradient_text': {
            ctx.save();
            ctx.shadowColor = 'rgba(0,0,0,0.72)';
            ctx.shadowBlur = 16;
            ctx.shadowOffsetY = 6;
            const grad = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
            grad.addColorStop(0, primary);
            grad.addColorStop(0.55, secondary);
            grad.addColorStop(1, '#D4F458');
            ctx.fillStyle = grad;
            ctx.fillText(item.text, 0, 1);
            ctx.restore();
            break;
          }

          case 'mono_badge': {
            ctx.save();
            ctx.shadowColor = 'rgba(0,0,0,0.45)';
            ctx.shadowBlur = 20;
            ctx.shadowOffsetY = 8;
            ctx.fillStyle = 'rgba(18, 17, 20, 0.9)';
            roundRectPath(ctx, bx, by, bw, bh, 10);
            ctx.fill();
            ctx.strokeStyle = primary;
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.restore();
            ctx.fillStyle = '#D4F458';
            ctx.fillText(item.text, 0, 1);
            break;
          }

          case 'marker_highlight': {
            ctx.save();
            const grad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
            grad.addColorStop(0, `${primary}11`);
            grad.addColorStop(0.08, primary);
            grad.addColorStop(0.92, primary);
            grad.addColorStop(1, `${primary}11`);
            ctx.fillStyle = grad;
            roundRectPath(ctx, bx, by + 2, bw, bh - 4, 6);
            ctx.fill();
            ctx.restore();
            ctx.fillStyle = '#121114';
            ctx.fillText(item.text, 0, 1);
            break;
          }

          case 'shadow_3d': {
            ctx.save();
            ctx.fillStyle = primary;
            ctx.fillText(item.text, 3, 4);
            ctx.fillText(item.text, 6, 7);
            ctx.fillStyle = '#121114';
            ctx.fillText(item.text, 9, 10);
            ctx.shadowColor = 'rgba(0,0,0,0.85)';
            ctx.shadowBlur = 20;
            ctx.shadowOffsetY = 12;
            ctx.fillStyle = '#FFFFFF';
            ctx.fillText(item.text, 0, 1);
            ctx.restore();
            break;
          }

          default: {
            applyBaseShadow();
            if (cloneCfg && (cloneCfg.strokeWidthPx ?? 0) > 0) {
              ctx.lineWidth = cloneCfg.strokeWidthPx!;
              ctx.strokeStyle = cloneCfg.strokeColor || '#000000';
              ctx.strokeText(item.text, 0, 1);
            }
            ctx.fillStyle = baseTextColor;
            ctx.fillText(item.text, 0, 1);
            break;
          }
        }

        ctx.restore();
      }

      cursorX += item.boxWidth + gapX;
    }

    cursorY += row.rowHeight + gapY;
  }

  ctx.restore();
}

export function drawCanvasTransition(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  localFrame: number;
  type: TransitionType;
  accentColor?: string;
}): void {
  const { ctx, width, height, localFrame, type, accentColor = '#6B2CF5' } = params;
  if (type === 'none' || localFrame < 0 || localFrame > 11) return;

  ctx.save();

  if (type === 'slide_up_card') {
    if (localFrame <= 8) {
      const yOffset = interpolateClamp(localFrame, [0, 8], [0, -height * 1.05]);
      ctx.globalAlpha = interpolateClamp(localFrame, [0, 8], [0.42, 0]);
      ctx.fillStyle = accentColor;
      ctx.fillRect(0, yOffset, width, height);
    }
    ctx.restore();
    return;
  }

  if (type === 'zoom_burst') {
    if (localFrame <= 7) {
      const scale = interpolateClamp(localFrame, [0, 7], [0.45, 2.0]);
      const alpha =
        localFrame <= 2
          ? interpolateClamp(localFrame, [0, 2], [0.38, 0.22])
          : interpolateClamp(localFrame, [2, 7], [0.22, 0]);
      ctx.globalAlpha = alpha;
      ctx.translate(width / 2, height / 2);
      ctx.scale(scale, scale);
      const r = Math.max(width, height) * 0.72;
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, 'rgba(255,255,255,0.85)');
      g.addColorStop(0.45, `${accentColor}66`);
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.fillRect(-r, -r, r * 2, r * 2);
    }
    ctx.restore();
    return;
  }

  if (type === 'glitch_cut') {
    if (localFrame <= 5) {
      const alpha = interpolateClamp(localFrame, [0, 5], [0.38, 0]);
      const shift = localFrame % 2 === 0 ? 18 : -14;
      ctx.globalAlpha = alpha;
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = '#D4F458';
      ctx.fillRect(shift, height * 0.22, width, (64 * width) / 1080);
      ctx.fillStyle = '#FA4CA5';
      ctx.fillRect(-shift * 1.4, height * 0.58, width, (54 * width) / 1080);
    }
    ctx.restore();
    return;
  }

  if (type === 'accent_wipe') {
    const progress = interpolateClamp(localFrame, [0, 9], [0, 1]);
    const xPct = progress <= 0.45 ? interpolateClamp(progress, [0, 0.45], [-1.2, 0]) : interpolateClamp(progress, [0.45, 1], [0, 1.3]);
    ctx.globalAlpha = 0.45;
    ctx.translate(width * xPct, 0);
    ctx.transform(1, 0, -0.21, 1, 0, 0);
    const g = ctx.createLinearGradient(-width * 0.1, 0, width * 1.1, 0);
    g.addColorStop(0, 'transparent');
    g.addColorStop(0.25, `${accentColor}99`);
    g.addColorStop(0.75, `${accentColor}CC`);
    g.addColorStop(0.92, 'rgba(255,255,255,0.65)');
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.fillRect(-width * 0.2, -height * 0.1, width * 1.4, height * 1.2);
    ctx.restore();
    return;
  }

  if (type === 'flash_cut') {
    if (localFrame <= 6) {
      const alpha =
        localFrame <= 2
          ? interpolateClamp(localFrame, [0, 2], [0.28, 0.14])
          : interpolateClamp(localFrame, [2, 6], [0.14, 0]);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.restore();
    return;
  }

  if (type === 'whip_zoom') {
    if (localFrame <= 8) {
      const t = Math.max(0, Math.min(1, localFrame / 8));
      const eased = 1 - Math.pow(1 - t, 3);
      const alpha = (1 - eased) * 0.34;
      const sweepX = -0.35 + eased * 1.45;
      ctx.globalAlpha = alpha;
      const g = ctx.createLinearGradient(width * (sweepX - 0.35), 0, width * (sweepX + 0.35), height);
      g.addColorStop(0, 'transparent');
      g.addColorStop(0.45, 'rgba(255,255,255,0.72)');
      g.addColorStop(0.55, `${accentColor}AA`);
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.restore();
    return;
  }

  // Default: soft editorial light_sweep
  if (localFrame <= 8) {
    const progress = interpolateClamp(localFrame, [0, 7], [0, 1]);
    const sweepX = interpolateClamp(progress, [0, 1], [-1.2, 1.5]);
    const alpha =
      localFrame <= 2
        ? interpolateClamp(localFrame, [0, 2], [0.28, 0.16])
        : interpolateClamp(localFrame, [2, 7], [0.16, 0]);
    ctx.globalAlpha = alpha * 0.12;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);

    ctx.globalAlpha = alpha;
    ctx.translate(width * sweepX, 0);
    ctx.transform(1, 0, -0.32, 1, 0, 0);
    const g = ctx.createLinearGradient(0, 0, width * 1.4, 0);
    g.addColorStop(0, 'transparent');
    g.addColorStop(0.28, 'transparent');
    g.addColorStop(0.5, 'rgba(255,255,255,0.75)');
    g.addColorStop(0.72, 'transparent');
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.fillRect(-width * 0.3, -height * 0.3, width * 1.6, height * 1.6);
  }

  ctx.restore();
}
