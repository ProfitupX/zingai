import React from 'react';
import { Check, Layers, Sparkles, Type, Wand2 } from 'lucide-react';
import { CAPTION_TEMPLATES, CaptionTemplate } from '../types/captionTemplates';
import { SIX_STUDIO_STYLES, StudioStylePreset } from '../types/studioStyles';
import { CaptionAnimationStyle, StyleDNA, WordStyle } from '../types/timeline';

const CAPTION_ANIM_LABELS: Array<{ id: CaptionAnimationStyle; label: string }> = [
  { id: 'spring_pop', label: 'Spring Pop' },
  { id: 'slide_up', label: 'Slide Up' },
  { id: 'karaoke_glow', label: 'Karaoke Glow' },
  { id: 'bounce_drop', label: 'Bounce Drop' },
  { id: 'blur_reveal', label: 'Blur Reveal' },
  { id: 'type_snap', label: 'Type Snap' },
  { id: 'wave_float', label: 'Wave Float' },
  { id: 'rotate_tilt', label: 'Rotate Tilt' },
  { id: 'wipe_left', label: 'Wipe Reveal' },
  { id: 'slam_zoom', label: 'Slam Impact' },
];

function previewWordClass(style: WordStyle, accent: string, secondary: string): React.CSSProperties {
  switch (style) {
    case 'highlight_box':
      return {
        backgroundColor: accent,
        color: '#FFFFFF',
        padding: '1px 6px',
        borderRadius: '5px',
        fontWeight: 900,
      };
    case 'lime_sticker':
      return {
        backgroundColor: secondary,
        color: '#121114',
        padding: '1px 6px',
        borderRadius: '5px',
        fontWeight: 900,
        transform: 'rotate(-2deg)',
        display: 'inline-block',
      };
    case 'serif_italic':
      return {
        fontFamily: 'Playfair Display, Georgia, serif',
        fontStyle: 'italic',
        fontWeight: 700,
      };
    case 'outline_stroke':
      return {
        color: 'transparent',
        WebkitTextStroke: '1px currentColor',
        fontWeight: 900,
      };
    case 'underline':
      return {
        textDecoration: 'underline',
        textDecorationColor: accent,
        textDecorationThickness: '2.5px',
        fontWeight: 800,
      };
    case 'shadow_3d':
      return {
        fontWeight: 900,
        textShadow: `2px 2px 0px ${accent}`,
      };
    default:
      return {
        fontWeight: 800,
      };
  }
}

interface StudioTemplateGalleryProps {
  activeStyle: StyleDNA;
  activeAnimation: CaptionAnimationStyle;
  onApplyStudioStyle: (preset: StudioStylePreset) => void;
  onApplyCaptionTemplate: (template: CaptionTemplate) => void;
  onApplyCaptionAnimation: (anim: CaptionAnimationStyle) => void;
}

export const StudioTemplateGallery: React.FC<StudioTemplateGalleryProps> = ({
  activeStyle,
  activeAnimation,
  onApplyStudioStyle,
  onApplyCaptionTemplate,
  onApplyCaptionAnimation,
}) => {
  return (
    <div className="space-y-4">
      {/* Section 1: 6 Signature Creator Styles */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#17143A]">
            <Layers className="h-3.5 w-3.5 text-[#D90429]" />
            6 Signature Editing Looks
          </div>
          <span className="rounded-full bg-[#17143A] px-2 py-0.5 text-[9px] font-bold text-[#BFFF0A]">
            1-Click Apply
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2">
          {SIX_STUDIO_STYLES.map((preset) => {
            const isActive = activeStyle.id === preset.id;
            const isPaperGrid = preset.cardBgHex.toUpperCase() === '#F3F2EE';
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onApplyStudioStyle(preset)}
                className={`group rounded-2xl border-2 p-2.5 text-left transition cursor-pointer ${
                  isActive
                    ? 'border-[#17143A] bg-[#F4F2FF] shadow-[3px_3px_0px_#17143A]'
                    : 'border-[#E5DDD3] bg-white hover:border-[#17143A]'
                }`}
              >
                <div className="flex items-stretch gap-2.5">
                  {/* Live Visual Mini Thumbnail */}
                  <div
                    className="w-20 shrink-0 rounded-xl border border-[#17143A]/20 p-1.5 flex flex-col justify-between overflow-hidden"
                    style={{
                      backgroundColor: preset.cardBgHex,
                      color: preset.inkHex,
                      backgroundImage: isPaperGrid
                        ? 'linear-gradient(rgba(23,20,58,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(23,20,58,0.08) 1px, transparent 1px)'
                        : undefined,
                      backgroundSize: isPaperGrid ? '10px 10px' : undefined,
                    }}
                  >
                    <div
                      className="rounded px-1 py-0.5 text-[7px] font-black uppercase text-white truncate"
                      style={{ backgroundColor: preset.accentHex }}
                    >
                      {preset.motionPreviewLabel}
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-0.5 text-[9px] leading-tight">
                      {preset.previewWords.map((pw, idx) => (
                        <span
                          key={idx}
                          style={previewWordClass(pw.style, preset.accentHex, preset.secondaryHex)}
                        >
                          {pw.text}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Metadata */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate text-xs font-black text-[#17143A]">
                        {preset.name}
                      </span>
                      {isActive ? (
                        <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#17143A] text-[#BFFF0A]">
                          <Check className="h-2.5 w-2.5" />
                        </span>
                      ) : (
                        <span className="rounded-full bg-[#FAF6F0] border border-[#E5DDD3] px-1.5 py-0.5 text-[8px] font-bold text-[#6B645C] shrink-0">
                          {preset.badge}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[10px] leading-snug text-[#57524C] line-clamp-2">
                      {preset.description}
                    </p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Section 2: Mixed Caption Style Recipes */}
      <div className="space-y-2 pt-2 border-t border-[#E5DDD3]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#17143A]">
            <Type className="h-3.5 w-3.5 text-[#5546FF]" />
            Mixed Caption Recipes ({CAPTION_TEMPLATES.length})
          </div>
          <span className="text-[9px] font-bold text-[#6B645C]">Applies to All Cuts</span>
        </div>

        <div className="grid grid-cols-1 gap-2 max-h-72 overflow-y-auto pr-1">
          {CAPTION_TEMPLATES.map((tpl) => {
            const pAccent = tpl.patch.primaryAccent || '#5546FF';
            const sAccent = tpl.patch.secondaryAccent || '#BFFF0A';
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => onApplyCaptionTemplate(tpl)}
                className="rounded-2xl border border-[#E5DDD3] bg-[#FAF6F0] hover:border-[#17143A] hover:bg-white p-2.5 text-left transition cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#17143A]">{tpl.name}</span>
                  <span className="rounded-full bg-[#17143A] px-2 py-0.5 text-[8px] font-black uppercase text-[#BFFF0A]">
                    {tpl.tag}
                  </span>
                </div>
                <div className="mt-1.5 rounded-xl bg-[#17143A] px-2.5 py-2 flex flex-wrap items-center gap-1.5 text-white text-xs">
                  {tpl.previewWords.map((pw, idx) => (
                    <span key={idx} style={previewWordClass(pw.style, pAccent, sAccent)}>
                      {pw.text}
                    </span>
                  ))}
                </div>
                <p className="mt-1 text-[10px] text-[#6B645C] leading-snug">{tpl.description}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Section 3: Caption Entrance Animation */}
      <div className="space-y-2 pt-2 border-t border-[#E5DDD3]">
        <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#17143A]">
          <Wand2 className="h-3.5 w-3.5 text-[#FF5A3C]" />
          Caption Kinetic Animation
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {CAPTION_ANIM_LABELS.map((anim) => (
            <button
              key={anim.id}
              type="button"
              onClick={() => onApplyCaptionAnimation(anim.id)}
              className={`rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer flex items-center justify-between ${
                activeAnimation === anim.id
                  ? 'border-[#17143A] bg-[#17143A] text-[#BFFF0A]'
                  : 'border-[#E5DDD3] bg-[#FAF6F0] text-[#17143A] hover:border-[#17143A]'
              }`}
            >
              <span>{anim.label}</span>
              {activeAnimation === anim.id && <Sparkles className="h-3 w-3 shrink-0" />}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
