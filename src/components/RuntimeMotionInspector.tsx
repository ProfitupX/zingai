import React, { useEffect, useState } from 'react';
import { Code2, Loader2, Sparkles } from 'lucide-react';
import { apiUrl, parseApiJson } from '../lib/apiClient';
import { buildStyledVectorFallback } from '../lib/motionFallback';
import { DEFAULT_STYLE_DNA, RuntimeMotionCode, StyleDNA, TimelineSegment } from '../types/timeline';

interface RuntimeMotionInspectorProps {
  segment: TimelineSegment;
  style?: StyleDNA;
  onChange: (updated: TimelineSegment) => void;
}

export const RuntimeMotionInspector: React.FC<RuntimeMotionInspectorProps> = ({
  segment,
  style = DEFAULT_STYLE_DNA,
  onChange,
}) => {
  const defaultBrief =
    segment.runtimeMotion?.label ||
    segment.words.slice(0, 4).map((w) => w.text).join(' ') ||
    'Animated motion illustration';

  const [aiBrief, setAiBrief] = useState(defaultBrief);
  const [imageQuery, setImageQuery] = useState(segment.runtimeMotion?.mediaQuery || '');
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  useEffect(() => {
    setAiBrief(
      segment.runtimeMotion?.label ||
        segment.words.slice(0, 4).map((w) => w.text).join(' ') ||
        'Animated motion illustration'
    );
    setImageQuery(segment.runtimeMotion?.mediaQuery || '');
    setGenError(null);
  }, [segment.id, segment.runtimeMotion?.label]);

  const motion: RuntimeMotionCode =
    segment.runtimeMotion ||
    buildStyledVectorFallback({
      label: defaultBrief,
      spokenText: segment.words.map((w) => w.text).join(' '),
      mode: 'split_pip',
      style,
    });

  const updateMotion = (patch: Partial<RuntimeMotionCode>) => {
    onChange({
      ...segment,
      type: 'motion_highlight',
      runtimeMotion: { ...motion, ...patch },
    });
  };

  const handleRegenerateMotion = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setGenerating(true);
    setGenError(null);
    try {
      const res = await fetch(apiUrl('/api/motion/regenerate'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          segment,
          brief: aiBrief.trim(),
          imageQuery: imageQuery.trim() || undefined,
          style,
        }),
      });
      const data = await parseApiJson<{ runtimeMotion?: RuntimeMotionCode }>(
        res,
        'Failed to regenerate AI motion graphic'
      );
      if (!data.runtimeMotion) {
        throw new Error('Failed to regenerate AI motion graphic');
      }
      onChange({
        ...segment,
        type: 'motion_highlight',
        runtimeMotion: data.runtimeMotion,
      });
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Motion generation failed');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-3.5">
      {/* Placement Mode */}
      <div>
        <label className="block text-[10px] font-bold uppercase text-[#6B645C] mb-1.5">
          Placement Mode
        </label>
        <div className="grid grid-cols-2 gap-1.5 mb-1.5">
          {(['split_pip', 'fullscreen'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => updateMotion({ mode: m })}
              className={`rounded-full py-2 text-[11px] font-bold transition cursor-pointer ${
                motion.mode === m
                  ? 'bg-[#5546FF] text-white shadow-xs'
                  : 'bg-[#F3ECE4] text-[#17143A] hover:bg-[#E7DDD2]'
              }`}
            >
              {m === 'split_pip' ? 'Split PiP (Speaker + Top)' : 'Fullscreen Card'}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => updateMotion({ mode: 'overlay' })}
          className={`w-full rounded-full py-1.5 text-[10px] font-bold transition cursor-pointer ${
            motion.mode === 'overlay'
              ? 'bg-[#17143A] text-[#BFFF0A]'
              : 'bg-[#FAF6F0] border border-[#E5DDD3] text-[#6B645C]'
          }`}
        >
          Floating Top Overlay
        </button>
      </div>

      {/* Bespoke AI Motion Graphics + Blended Photo Generator */}
      <form
        onSubmit={handleRegenerateMotion}
        className="rounded-2xl border border-[#5546FF]/35 bg-[#F4F2FF] p-3 space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-[#5546FF]">
            <Sparkles className="h-3 w-3" />
            AI Motion Graphics + Photo
          </span>
          <span className="rounded-full bg-[#BFFF0A] border border-[#17143A] px-2 py-0.5 text-[9px] font-black text-[#17143A]">
            Motion FX
          </span>
        </div>

        <input
          type="text"
          value={imageQuery}
          onChange={(e) => setImageQuery(e.target.value)}
          placeholder="Optional photo inside motion (e.g. startup laptop, sunset)"
          className="w-full rounded-xl border border-[#17143A]/15 bg-white/90 px-2.5 py-1.5 text-[11px] text-[#17143A] focus:border-[#5546FF] focus:outline-none"
        />

        <div className="flex gap-1.5">
          <input
            type="text"
            value={aiBrief}
            onChange={(e) => setAiBrief(e.target.value)}
            placeholder="Describe motion graphic (e.g. rising growth graph, shield)"
            className="flex-1 rounded-xl border border-[#17143A]/20 bg-white px-2.5 py-1.5 text-xs text-[#17143A] focus:border-[#5546FF] focus:outline-none"
          />
          <button
            type="submit"
            disabled={generating}
            className="inline-flex items-center gap-1 rounded-xl bg-[#17143A] px-3 py-1.5 text-[10px] font-black text-[#BFFF0A] hover:bg-[#5546FF] hover:text-white disabled:opacity-50 transition cursor-pointer shrink-0"
          >
            {generating ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Sparkles className="h-3 w-3" />
            )}
            Generate
          </button>
        </div>

        {genError && <p className="text-[10px] font-bold text-[#FF5A3C]">{genError}</p>}
      </form>

      {/* Scene Metadata + Direct Runtime HTML/SVG/CSS Editing */}
      <div className="grid grid-cols-3 gap-2">
        <div className="col-span-2">
          <label className="block text-[10px] font-semibold text-[#6B645C] mb-1">
            Scene Label
          </label>
          <input
            type="text"
            value={motion.label || ''}
            onChange={(e) => updateMotion({ label: e.target.value })}
            className="w-full rounded-xl border border-[#D5C9BC] bg-[#FAF6F0] px-2.5 py-1.5 text-xs font-bold text-[#121114]"
          />
        </div>
        <div>
          <label className="block text-[10px] font-semibold text-[#6B645C] mb-1">
            Canvas Bg
          </label>
          <input
            type="color"
            value={motion.bgColor || '#17143A'}
            onChange={(e) => updateMotion({ bgColor: e.target.value })}
            className="h-8 w-full cursor-pointer rounded-xl border border-[#D5C9BC] bg-white p-0.5"
          />
        </div>
      </div>

      <div className="space-y-2 rounded-2xl border border-[#17143A]/15 bg-white p-3">
        <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#17143A]">
          <Code2 className="h-3.5 w-3.5 text-[#5546FF]" />
          HTML + Inline SVG &amp; CSS Motion
        </div>

        <div>
          <label className="block text-[10px] font-semibold text-[#6B645C] mb-1">
            HTML + Inline SVG Illustration
          </label>
          <textarea
            rows={5}
            value={motion.html || ''}
            onChange={(e) => updateMotion({ html: e.target.value })}
            spellCheck={false}
            className="w-full rounded-xl border border-[#17143A]/20 bg-[#17143A] p-2.5 font-mono text-[10px] leading-relaxed text-[#BFFF0A] focus:border-[#5546FF] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-[10px] font-semibold text-[#6B645C] mb-1">
            CSS + @keyframes (Frame-Synced)
          </label>
          <textarea
            rows={4}
            value={motion.css || ''}
            onChange={(e) => updateMotion({ css: e.target.value })}
            spellCheck={false}
            className="w-full rounded-xl border border-[#17143A]/20 bg-[#17143A] p-2.5 font-mono text-[10px] leading-relaxed text-[#7FE3FF] focus:border-[#5546FF] focus:outline-none"
          />
        </div>
      </div>
    </div>
  );
};
