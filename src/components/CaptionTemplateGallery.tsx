import React from 'react';
import { Sparkles } from 'lucide-react';
import { CAPTION_TEMPLATES, CaptionTemplate } from '../types/captionTemplates';
import { CaptionAnimationStyle, StyleDNA, WordStyle } from '../types/timeline';

interface CaptionTemplateGalleryProps {
  currentStyle: StyleDNA;
  onApplyTemplate: (template: CaptionTemplate) => void;
  onChangeAnimation: (anim: CaptionAnimationStyle) => void;
}

const ANIMATION_OPTIONS: Array<{ id: CaptionAnimationStyle; label: string }> = [
  { id: 'spring_pop', label: 'Spring Pop' },
  { id: 'slam_zoom', label: 'Slam Zoom' },
  { id: 'karaoke_glow', label: 'Karaoke Glow' },
  { id: 'bounce_drop', label: 'Bounce Drop' },
  { id: 'blur_reveal', label: 'Blur Reveal' },
  { id: 'slide_up', label: 'Slide Up' },
  { id: 'wave_float', label: 'Wave Float' },
  { id: 'rotate_tilt', label: 'Tilt Snap' },
  { id: 'wipe_left', label: 'Wipe Left' },
  { id: 'type_snap', label: 'Type Snap' },
];

const ANIMATION_LABEL_MAP = new Map(ANIMATION_OPTIONS.map((a) => [a.id, a.label]));

function getMiniWordStyle(
  wStyle: WordStyle,
  accent: string,
  secondary: string,
  highlightText: string
): React.CSSProperties {
  const base: React.CSSProperties = {
    fontFamily: "'Montserrat', sans-serif",
    fontWeight: 800,
    fontSize: '12px',
    lineHeight: 1.15,
    color: '#FFFFFF',
    padding: '1px 4px',
    borderRadius: '5px',
    display: 'inline-block',
  };

  switch (wStyle) {
    case 'regular':
      return { ...base, fontFamily: "'Inter', sans-serif", fontWeight: 500, color: '#EAEAEA' };
    case 'bold':
      return { ...base, fontWeight: 900 };
    case 'highlight_box':
      return { ...base, backgroundColor: accent, color: highlightText, padding: '2px 6px' };
    case 'lime_sticker':
      return {
        ...base,
        backgroundColor: '#D4F458',
        color: '#121114',
        fontWeight: 900,
        padding: '2px 6px',
        transform: 'rotate(-2deg)',
      };
    case 'pink_glow':
      return {
        ...base,
        color: '#FF70BA',
        textShadow: `0 0 8px ${secondary}, 0 0 14px ${secondary}`,
      };
    case 'serif_italic':
      return {
        ...base,
        fontFamily: "'Playfair Display', serif",
        fontStyle: 'italic',
        fontWeight: 700,
        fontSize: '13px',
      };
    case 'script':
      return {
        ...base,
        fontFamily: "'Caveat', cursive",
        fontWeight: 700,
        fontSize: '15px',
        color: '#D4F458',
      };
    case 'underline':
      return {
        ...base,
        borderBottom: `2.5px solid ${accent}`,
        borderRadius: 0,
        paddingBottom: '1px',
      };
    case 'circle_sketch':
      return {
        ...base,
        border: `1.5px solid ${secondary}`,
        borderRadius: '999px',
        padding: '1px 6px',
      };
    case 'outline_stroke':
      return {
        ...base,
        color: 'transparent',
        WebkitTextStroke: '1.2px #FFFFFF',
        fontWeight: 900,
      };
    case 'gradient_text':
      return {
        ...base,
        backgroundImage: `linear-gradient(110deg, #FFFFFF 0%, ${secondary} 55%, #D4F458 100%)`,
        WebkitBackgroundClip: 'text',
        WebkitTextFillColor: 'transparent',
        fontWeight: 900,
      };
    case 'mono_badge':
      return {
        ...base,
        fontFamily: "'JetBrains Mono', monospace",
        backgroundColor: 'rgba(18,17,20,0.9)',
        border: '1px solid rgba(255,255,255,0.28)',
        color: '#D4F458',
        fontSize: '11px',
        padding: '2px 5px',
      };
    case 'marker_highlight':
      return {
        ...base,
        backgroundColor: 'rgba(212,244,88,0.88)',
        color: '#121114',
        transform: 'skewX(-8deg)',
        padding: '1px 5px',
      };
    case 'shadow_3d':
      return {
        ...base,
        fontWeight: 900,
        textShadow: `1.5px 1.5px 0 ${accent}, 3px 3px 0 #121114`,
      };
  }
}

export const CaptionTemplateGallery: React.FC<CaptionTemplateGalleryProps> = ({
  currentStyle,
  onApplyTemplate,
  onChangeAnimation,
}) => {
  return (
    <div className="space-y-4">
      <div>
        <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#121114] mb-2">
          <Sparkles className="h-3.5 w-3.5 text-[#6B2CF5]" />
          Caption Animation Style (10)
        </span>
        <div className="grid grid-cols-2 gap-1.5">
          {ANIMATION_OPTIONS.map((anim) => {
            const active = currentStyle.captionAnimation === anim.id;
            return (
              <button
                key={anim.id}
                type="button"
                onClick={() => onChangeAnimation(anim.id)}
                className={`rounded-full px-2.5 py-1.5 text-[11px] font-semibold transition ${
                  active
                    ? 'bg-[#6B2CF5] text-white'
                    : 'bg-[#FAF6F0] border border-[#E5DDD3] text-[#121114] hover:border-[#6B2CF5]'
                }`}
              >
                {anim.label}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <span className="block text-[11px] font-bold uppercase tracking-wider text-[#121114] mb-2">
          Mixed Typography Templates ({CAPTION_TEMPLATES.length})
        </span>
        <div className="grid grid-cols-1 gap-2 max-h-[420px] overflow-y-auto pr-1">
          {CAPTION_TEMPLATES.map((tpl) => {
            const accent = tpl.patch.primaryAccent || '#6B2CF5';
            const secondary = tpl.patch.secondaryAccent || '#FA4CA5';
            const highlightText = tpl.patch.highlightTextColor || '#FFFFFF';
            const animLabel = ANIMATION_LABEL_MAP.get(tpl.patch.captionAnimation) || 'Spring Pop';

            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => onApplyTemplate(tpl)}
                className="group rounded-2xl border border-[#E5DDD3] bg-[#121114] p-3 text-left text-white hover:border-[#6B2CF5] hover:ring-2 hover:ring-[#6B2CF5]/40 transition"
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-bold text-white group-hover:text-[#D4F458] transition">
                    {tpl.name}
                  </span>
                  <span className="rounded-full bg-white/15 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#D4F458]">
                    {tpl.tag}
                  </span>
                </div>

                {/* Live 4-Word Multi-Style Typography Mix Preview */}
                <div className="flex flex-wrap items-center justify-center gap-1.5 rounded-xl bg-black/55 py-2.5 px-2 mb-2">
                  {tpl.previewWords.map((pw, idx) => (
                    <span
                      key={`${tpl.id}-pw-${idx}`}
                      style={getMiniWordStyle(pw.style, accent, secondary, highlightText)}
                    >
                      {pw.text}
                    </span>
                  ))}
                </div>

                <div className="flex items-center justify-between gap-2 mb-1 text-[9px] font-bold uppercase tracking-wider text-white/55">
                  <span>{tpl.mixStyles.length} style mix</span>
                  <span>{animLabel}</span>
                </div>

                <p className="text-[10px] text-white/75 leading-snug">{tpl.description}</p>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
