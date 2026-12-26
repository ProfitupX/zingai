import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Sparkles, Trash2, Upload } from 'lucide-react';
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
    segment.runtimeMotion?.headline ||
    segment.runtimeMotion?.label ||
    segment.words.slice(0, 4).map((w) => w.text).join(' ') ||
    'Animated motion illustration';

  const [aiBrief, setAiBrief] = useState(defaultBrief);
  const [imageQuery, setImageQuery] = useState(segment.runtimeMotion?.mediaQuery || '');
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const uploadImgRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setAiBrief(
      segment.runtimeMotion?.headline ||
        segment.runtimeMotion?.label ||
        segment.words.slice(0, 4).map((w) => w.text).join(' ') ||
        'Animated motion illustration'
    );
    setImageQuery(segment.runtimeMotion?.mediaQuery || '');
    setGenError(null);
  }, [segment.id, segment.runtimeMotion?.headline, segment.runtimeMotion?.label]);

  const motion: RuntimeMotionCode =
    segment.runtimeMotion ||
    buildStyledVectorFallback({
      label: defaultBrief,
      spokenText: segment.words.map((w) => w.text).join(' '),
      mode: 'split_pip',
      style,
    });

  const updateMotion = (patch: Partial<RuntimeMotionCode>) => {
    const nextMotion: RuntimeMotionCode = { ...motion, ...patch };
    if (nextMotion.aiScene) {
      nextMotion.aiScene = {
        ...nextMotion.aiScene,
        bgColor: nextMotion.bgColor || nextMotion.aiScene.bgColor,
        headline: nextMotion.headline || nextMotion.label || nextMotion.aiScene.headline,
        subline: nextMotion.subline,
      };
    }
    onChange({
      ...segment,
      type: 'motion_highlight',
      runtimeMotion: nextMotion,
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

  const handleCustomPhotoUpload = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setGenError('Please choose an image file (JPG, PNG, WebP).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateMotion({
          imageUrl: reader.result,
          aiScene: motion.aiScene
            ? { ...motion.aiScene, photoLayout: 'floating_card' }
            : undefined,
        });
      }
    };
    reader.readAsDataURL(file);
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
            AI Motion Graphics + Subject Photo
          </span>
          <span className="rounded-full bg-[#BFFF0A] border border-[#17143A] px-2 py-0.5 text-[9px] font-black text-[#17143A]">
            AI Custom
          </span>
        </div>

        <input
          type="text"
          value={imageQuery}
          onChange={(e) => setImageQuery(e.target.value)}
          placeholder="Optional photo keyword (e.g. macbook desk, coffee cup)"
          className="w-full rounded-xl border border-[#17143A]/15 bg-white/90 px-2.5 py-1.5 text-[11px] text-[#17143A] focus:border-[#5546FF] focus:outline-none"
        />

        <div className="flex gap-1.5">
          <input
            type="text"
            value={aiBrief}
            onChange={(e) => setAiBrief(e.target.value)}
            placeholder="Describe motion graphic (e.g. rising growth chart, rocket)"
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
            Regenerate
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 pt-0.5">
          <input
            ref={uploadImgRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.[0]) handleCustomPhotoUpload(e.target.files[0]);
            }}
          />
          <button
            type="button"
            onClick={() => uploadImgRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-lg border border-[#17143A]/20 bg-white px-2.5 py-1 text-[10px] font-bold text-[#17143A] hover:bg-[#BFFF0A] cursor-pointer"
          >
            <Upload className="h-3 w-3" />
            {motion.imageUrl ? 'Swap Photo' : 'Attach Photo'}
          </button>
          {motion.imageUrl && (
            <button
              type="button"
              onClick={() =>
                updateMotion({
                  imageUrl: undefined,
                  aiScene: motion.aiScene
                    ? { ...motion.aiScene, photoLayout: 'none' }
                    : undefined,
                })
              }
              className="inline-flex items-center gap-1 text-[10px] font-bold text-[#FF5A3C] hover:underline cursor-pointer"
            >
              <Trash2 className="h-3 w-3" />
              Remove Photo
            </button>
          )}
        </div>

        {genError && <p className="text-[10px] font-bold text-[#FF5A3C]">{genError}</p>}
      </form>

      {/* Clean Headline, Subline & Palette Controls */}
      <div className="space-y-2 rounded-2xl border border-[#17143A]/15 bg-white p-3">
        <div className="grid grid-cols-3 gap-2">
          <div className="col-span-2">
            <label className="block text-[10px] font-semibold text-[#6B645C] mb-1">
              Motion Headline
            </label>
            <input
              type="text"
              value={motion.headline || motion.label || ''}
              onChange={(e) => updateMotion({ headline: e.target.value, label: e.target.value })}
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

        <div>
          <label className="block text-[10px] font-semibold text-[#6B645C] mb-1">
            Subline (Optional)
          </label>
          <input
            type="text"
            value={motion.subline || ''}
            onChange={(e) => updateMotion({ subline: e.target.value })}
            placeholder="Optional supporting line"
            className="w-full rounded-xl border border-[#D5C9BC] bg-[#FAF6F0] px-2.5 py-1.5 text-xs text-[#121114]"
          />
        </div>
      </div>
    </div>
  );
};
