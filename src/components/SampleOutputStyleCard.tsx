import React, { useEffect, useRef } from 'react';
import { WorldwideEditingPreset } from '../types/editingStyles';
import { CaptionWord, DEFAULT_STYLE_DNA, StyleDNA, VisualTemplateId } from '../types/timeline';
import { drawCanvasCaptions } from '../lib/canvasCaptionRenderer';
import { drawVisualTemplateToCanvas } from '../lib/visualTemplateEngine';

interface SampleOutputStyleCardProps {
  preset: WorldwideEditingPreset;
  isSelected: boolean;
  onSelect: () => void;
}

const PREVIEW_SAMPLE_DATA: Record<
  string,
  {
    templateId: VisualTemplateId;
    mode: 'split_pip' | 'fullscreen';
    headline: string;
    subline: string;
    badge: string;
    metric?: string;
    words: CaptionWord[];
    swatchA: string;
    swatchB: string;
  }
> = {
  sample_1_cream_split: {
    templateId: 'progress_checklist',
    mode: 'split_pip',
    headline: 'Your Hook Clarity',
    subline: 'Tight flow, clean visual pacing',
    badge: 'SPLIT PIP',
    words: [
      { id: 'w1', text: 'Simple', startSec: 0, endSec: 0.7, style: 'bold' },
      { id: 'w2', text: 'story', startSec: 0.7, endSec: 1.4, style: 'highlight_box' },
      { id: 'w3', text: 'wins', startSec: 1.4, endSec: 2.2, style: 'serif_italic' },
    ],
    swatchA: '#EFECE6',
    swatchB: '#E55B3C',
  },
  sample_2_minimal_talk: {
    templateId: 'minimal_typographic_cut',
    mode: 'fullscreen',
    headline: 'Pure Focus.',
    subline: 'Minimal typography + subtle zoom',
    badge: 'CLEAN TALK',
    words: [
      { id: 'w1', text: 'Your', startSec: 0, endSec: 0.7, style: 'regular' },
      { id: 'w2', text: 'voice', startSec: 0.7, endSec: 1.4, style: 'serif_italic' },
      { id: 'w3', text: 'stands out', startSec: 1.4, endSec: 2.2, style: 'bold' },
    ],
    swatchA: '#1F1B3A',
    swatchB: '#7FE3FF',
  },
  sample_3_grid_redbox: {
    templateId: 'red_marker_statement',
    mode: 'split_pip',
    headline: 'KEY POINT',
    subline: 'Highlight what matters',
    badge: 'GRID BOX',
    words: [
      { id: 'w1', text: 'Make', startSec: 0, endSec: 0.7, style: 'serif_italic' },
      { id: 'w2', text: 'every', startSec: 0.7, endSec: 1.4, style: 'bold' },
      { id: 'w3', text: 'cut', startSec: 1.4, endSec: 2.2, style: 'highlight_box' },
    ],
    swatchA: '#F3F2EE',
    swatchB: '#D90429',
  },
  sample_4_cinema_broll: {
    templateId: 'collage_triptych',
    mode: 'fullscreen',
    headline: 'Visual Flow',
    subline: 'Dual photo & collage stack',
    badge: 'COLLAGE',
    words: [
      { id: 'w1', text: 'Every', startSec: 0, endSec: 0.7, style: 'regular' },
      { id: 'w2', text: 'scene', startSec: 0.7, endSec: 1.4, style: 'highlight_box' },
      { id: 'w3', text: 'hits', startSec: 1.4, endSec: 2.2, style: 'serif_italic' },
    ],
    swatchA: '#0D0D10',
    swatchB: '#FFD426',
  },
};

/**
 * Generates an inline procedural gradient portrait backdrop so cards preview honest
 * Split-PiP / Fullscreen ZingAI output layouts directly via Canvas without misleading 3rd-party videos.
 */
function buildMiniSpeakerStageCanvas(bgA: string, bgB: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 270;
  c.height = 480;
  const g = c.getContext('2d');
  if (g) {
    const grad = g.createLinearGradient(0, 0, 270, 480);
    grad.addColorStop(0, bgA);
    grad.addColorStop(1, '#121118');
    g.fillStyle = grad;
    g.fillRect(0, 0, 270, 480);

    // Warm studio rim circle
    const aura = g.createRadialGradient(135, 310, 12, 135, 310, 140);
    aura.addColorStop(0, `${bgB}55`);
    aura.addColorStop(1, 'transparent');
    g.fillStyle = aura;
    g.fillRect(0, 0, 270, 480);

    // Subtle creator silhouette indicating speaker PiP position
    g.fillStyle = 'rgba(255,255,255,0.16)';
    g.beginPath();
    g.arc(135, 295, 34, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.ellipse(135, 420, 74, 88, 0, Math.PI, Math.PI * 2);
    g.fill();
  }
  return c;
}

export const SampleOutputStyleCard: React.FC<SampleOutputStyleCardProps> = ({
  preset,
  isSelected,
  onSelect,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cfg = PREVIEW_SAMPLE_DATA[preset.id] || PREVIEW_SAMPLE_DATA.sample_1_cream_split;
    const style: StyleDNA = { ...DEFAULT_STYLE_DNA, ...preset.stylePatch, id: preset.id };
    const backdropCanvas = buildMiniSpeakerStageCanvas(cfg.swatchA, cfg.swatchB);
    let animId = 0;
    let startTs = performance.now();

    const drawLoop = (now: number) => {
      const elapsed = ((now - startTs) / 1000) % 2.4;
      const progress = elapsed / 2.4;
      const w = canvas.width;
      const h = canvas.height;

      ctx.clearRect(0, 0, w, h);

      drawVisualTemplateToCanvas({
        ctx,
        width: w,
        height: h,
        progress,
        durationSec: 2.4,
        motion: {
          mode: cfg.mode,
          label: cfg.headline,
          bgColor: style.cardBgColor || cfg.swatchA,
          templateId: cfg.templateId,
          headline: cfg.headline,
          subline: cfg.subline,
          badgeText: cfg.badge,
          metricValue: cfg.metric,
        },
        style,
        primaryMedia: cfg.mode === 'fullscreen' ? backdropCanvas : null,
        primaryMediaW: 270,
        primaryMediaH: 480,
      });

      if (cfg.mode === 'split_pip') {
        const marginX = Math.round((40 * w) / 1080);
        const pipTop = Math.round(h * 0.55);
        const pipW = w - marginX * 2;
        const pipH = h - pipTop + 16;
        const r = Math.min(Math.round((54 * w) / 1080), pipW / 2, pipH);
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(marginX + r, pipTop);
        ctx.lineTo(marginX + pipW - r, pipTop);
        ctx.quadraticCurveTo(marginX + pipW, pipTop, marginX + pipW, pipTop + r);
        ctx.lineTo(marginX + pipW, pipTop + pipH);
        ctx.lineTo(marginX, pipTop + pipH);
        ctx.lineTo(marginX, pipTop + r);
        ctx.quadraticCurveTo(marginX, pipTop, marginX + r, pipTop);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(backdropCanvas, 0, 0, 270, 480, marginX, pipTop - 40, pipW, h - pipTop + 50);
        ctx.restore();
      }

      drawCanvasCaptions({
        ctx,
        canvasWidth: w,
        canvasHeight: h,
        words: cfg.words,
        segmentStartSec: 0,
        currentSec: elapsed,
        fps: 30,
        style,
        splitPip: cfg.mode === 'split_pip',
        fullscreenMotion: cfg.mode === 'fullscreen' && cfg.templateId !== 'minimal_typographic_cut',
        fullscreenBgColor: style.cardBgColor,
      });

      if (isSelected) {
        animId = window.requestAnimationFrame(drawLoop);
      }
    };

    animId = window.requestAnimationFrame(drawLoop);
    return () => window.cancelAnimationFrame(animId);
  }, [preset, isSelected]);

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`group relative overflow-hidden rounded-xl border-2 text-left transition cursor-pointer ${
        isSelected
          ? 'border-[#BFFF0A] ring-2 ring-[#BFFF0A] bg-[#17143A]'
          : 'border-white/25 bg-[#17143A]/75 hover:border-white/60'
      }`}
    >
      <div className="relative aspect-[9/11] w-full overflow-hidden bg-[#121118]">
        <canvas ref={canvasRef} width={270} height={480} className="h-full w-full object-cover" />
        <div className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />
        <span
          className="absolute top-1.5 left-1.5 rounded-full px-2 py-0.5 text-[8px] font-black uppercase text-[#17143A]"
          style={{ backgroundColor: preset.accentColor }}
        >
          {preset.badge}
        </span>
        {isSelected && (
          <span className="absolute top-1.5 right-1.5 rounded-full bg-[#BFFF0A] px-1.5 py-0.5 text-[8px] font-black text-[#17143A]">
            ACTIVE
          </span>
        )}
        <div className="absolute bottom-1.5 left-2 right-2 text-[10px] font-extrabold text-white leading-tight truncate">
          {preset.name.replace(/^Sample \d+ • /, '')}
        </div>
      </div>
    </button>
  );
};
