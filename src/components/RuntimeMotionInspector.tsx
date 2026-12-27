import React, { useEffect, useRef, useState } from 'react';
import { Film, Image as ImageIcon, Loader2, Sparkles, Trash2, Upload } from 'lucide-react';
import { apiUrl, parseApiJson } from '../lib/apiClient';
import { buildStyledVectorFallback } from '../lib/motionFallback';
import { DEFAULT_STYLE_DNA, RuntimeMotionCode, StyleDNA, TimelineSegment } from '../types/timeline';

type PixabayTypeChoice = 'all' | 'photo' | 'illustration' | 'vector';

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

  const initialImgType: PixabayTypeChoice =
    segment.runtimeMotion?.mediaType === 'photo' ||
    segment.runtimeMotion?.mediaType === 'illustration' ||
    segment.runtimeMotion?.mediaType === 'vector'
      ? segment.runtimeMotion.mediaType
      : 'all';

  const [aiBrief, setAiBrief] = useState(defaultBrief);
  const [imageQuery, setImageQuery] = useState(
    segment.runtimeMotion?.mediaType === 'video' ? '' : segment.runtimeMotion?.mediaQuery || ''
  );
  const [imageType, setImageType] = useState<PixabayTypeChoice>(initialImgType);
  const [videoQuery, setVideoQuery] = useState(
    segment.runtimeMotion?.mediaType === 'video' ? segment.runtimeMotion?.mediaQuery || '' : ''
  );
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const uploadImgRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t: PixabayTypeChoice =
      segment.runtimeMotion?.mediaType === 'photo' ||
      segment.runtimeMotion?.mediaType === 'illustration' ||
      segment.runtimeMotion?.mediaType === 'vector'
        ? segment.runtimeMotion.mediaType
        : 'all';
    setAiBrief(
      segment.runtimeMotion?.headline ||
        segment.runtimeMotion?.label ||
        segment.words.slice(0, 4).map((w) => w.text).join(' ') ||
        'Animated motion illustration'
    );
    setImageType(t);
    setImageQuery(
      segment.runtimeMotion?.mediaType === 'video' ? '' : segment.runtimeMotion?.mediaQuery || ''
    );
    setVideoQuery(
      segment.runtimeMotion?.mediaType === 'video' ? segment.runtimeMotion?.mediaQuery || '' : ''
    );
    setGenError(null);
  }, [
    segment.id,
    segment.runtimeMotion?.headline,
    segment.runtimeMotion?.label,
    segment.runtimeMotion?.mediaQuery,
    segment.runtimeMotion?.mediaType,
  ]);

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
          imageType,
          videoQuery: videoQuery.trim() || undefined,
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

      {/* CapCut 1-Click Motion Card Template Presets */}
      <div className="rounded-2xl border border-[#E5DDD3] bg-[#FAF6F0] p-2.5 space-y-2">
        <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-[#17143A]">
          <span>Motion Card Presets</span>
          <span className="text-[9px] font-bold text-[#6B645C]">Instant Layout</span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {[
            {
              id: 'red_grid',
              label: 'Red Grid Marker',
              apply: () => ({
                bgColor: '#F3F2EE',
                headline: motion.headline || defaultBrief,
                aiScene: {
                  bgStyle: 'editorial_grid' as const,
                  bgColor: '#F3F2EE',
                  accentColor: '#D90429',
                  secondaryAccent: '#17143A',
                  entrance: 'pop_spring' as const,
                  headline: motion.headline || defaultBrief,
                  headlineStyle: 'red_marker' as const,
                  subline: motion.subline,
                  kickerBadge: motion.badgeText || motion.metricValue,
                  photoLayout: motion.imageUrl ? ('floating_card' as const) : ('none' as const),
                  vectors: [
                    {
                      kind: 'orbit_ring' as const,
                      slot: 'top_right_accent' as const,
                      fillColor: '#D90429',
                      strokeColor: '#17143A',
                      anim: 'spin_slow' as const,
                      delayMs: 80,
                    },
                    {
                      kind: 'arrow_pointer' as const,
                      slot: 'top_left_accent' as const,
                      pathD: 'M14 78 Q42 22 86 24 M68 12 L88 24 L72 40',
                      strokeColor: '#D90429',
                      strokeWidth: 5,
                      anim: 'draw_stroke' as const,
                      delayMs: 140,
                    },
                  ],
                },
              }),
            },
            {
              id: 'stat_bars',
              label: 'Stat Bar Chart',
              apply: () => ({
                bgColor: motion.bgColor || style.cardBgColor || '#F3F2EE',
                aiScene: {
                  bgStyle:
                    (motion.bgColor || style.cardBgColor).toUpperCase() === '#F3F2EE'
                      ? ('editorial_grid' as const)
                      : ('radial_glow' as const),
                  bgColor: motion.bgColor || style.cardBgColor || '#F3F2EE',
                  accentColor: style.primaryAccent || '#5546FF',
                  secondaryAccent: style.secondaryAccent || '#BFFF0A',
                  entrance: 'pop_spring' as const,
                  headline: motion.headline || defaultBrief,
                  headlineStyle:
                    (style.primaryAccent || '').toUpperCase() === '#D90429'
                      ? ('red_marker' as const)
                      : ('sans_bold' as const),
                  subline: motion.subline,
                  photoLayout: 'none' as const,
                  vectors: [
                    {
                      kind: 'chart_bars' as const,
                      slot: 'center_hero' as const,
                      bars: [
                        { label: 'Before', pct: 34 },
                        { label: 'Shift', pct: 68 },
                        { label: 'After', pct: 94 },
                      ],
                      fillColor: style.primaryAccent || '#5546FF',
                      strokeColor: style.secondaryAccent || '#BFFF0A',
                      anim: 'pop_in' as const,
                      delayMs: 80,
                    },
                  ],
                },
              }),
            },
            {
              id: 'progress_ring',
              label: 'Progress Ring',
              apply: () => ({
                bgColor: motion.bgColor || style.cardBgColor || '#17143A',
                aiScene: {
                  bgStyle: 'radial_glow' as const,
                  bgColor: motion.bgColor || style.cardBgColor || '#17143A',
                  accentColor: style.primaryAccent || '#5546FF',
                  secondaryAccent: style.secondaryAccent || '#BFFF0A',
                  entrance: 'pop_spring' as const,
                  headline: motion.headline || defaultBrief,
                  headlineStyle: 'sans_bold' as const,
                  subline: motion.subline,
                  photoLayout: 'none' as const,
                  vectors: [
                    {
                      kind: 'progress_ring' as const,
                      slot: 'center_hero' as const,
                      ringPct: 86,
                      centerLabel: motion.metricValue || '86%',
                      fillColor: style.primaryAccent || '#5546FF',
                      strokeColor: style.secondaryAccent || '#BFFF0A',
                      anim: 'pop_in' as const,
                      delayMs: 90,
                    },
                  ],
                },
              }),
            },
            {
              id: 'checklist_card',
              label: 'Step Checklist',
              apply: () => ({
                bgColor: motion.bgColor || style.cardBgColor || '#F3F2EE',
                aiScene: {
                  bgStyle: 'editorial_grid' as const,
                  bgColor: motion.bgColor || style.cardBgColor || '#F3F2EE',
                  accentColor: style.primaryAccent || '#D90429',
                  secondaryAccent: style.secondaryAccent || '#BFFF0A',
                  entrance: 'pop_spring' as const,
                  headline: motion.headline || defaultBrief,
                  headlineStyle: 'red_marker' as const,
                  photoLayout: 'none' as const,
                  vectors: [
                    {
                      kind: 'checklist_pills' as const,
                      slot: 'center_hero' as const,
                      items: [
                        motion.headline || defaultBrief,
                        motion.subline || 'Tight auto cuts',
                        'Kinetic mixed captions',
                      ].map((s) => s.slice(0, 22)),
                      fillColor: style.primaryAccent || '#D90429',
                      strokeColor: style.secondaryAccent || '#BFFF0A',
                      anim: 'pop_in' as const,
                      delayMs: 80,
                    },
                  ],
                },
              }),
            },
          ].map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => updateMotion(preset.apply())}
              className="rounded-xl border border-[#17143A]/20 bg-white px-2 py-1.5 text-[10px] font-extrabold text-[#17143A] hover:border-[#17143A] hover:bg-[#BFFF0A]/25 transition cursor-pointer"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Real AI Motion Graphics + Pixabay Photos / Illustrations / Vectors + Video */}
      <form
        onSubmit={handleRegenerateMotion}
        className="rounded-2xl border border-[#5546FF]/35 bg-[#F4F2FF] p-3 space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-[#5546FF]">
            <Sparkles className="h-3 w-3" />
            AI Motion • Pixabay Visuals &amp; Video
          </span>
          <span className="rounded-full bg-[#BFFF0A] border border-[#17143A] px-2 py-0.5 text-[9px] font-black text-[#17143A]">
            Pixabay HD
          </span>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-1">
            <label className="flex items-center gap-1 text-[9px] font-extrabold uppercase text-[#6B645C]">
              <ImageIcon className="h-2.5 w-2.5 text-[#5546FF]" />
              Pixabay Visual Search
            </label>
            <div className="flex items-center gap-1">
              {(['all', 'photo', 'illustration', 'vector'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setImageType(t)}
                  className={`rounded-full px-1.5 py-0.5 text-[8px] font-black uppercase transition cursor-pointer ${
                    imageType === t
                      ? 'bg-[#17143A] text-[#BFFF0A]'
                      : 'bg-white border border-[#17143A]/15 text-[#6B645C]'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
          <input
            type="text"
            value={imageQuery}
            onChange={(e) => setImageQuery(e.target.value)}
            placeholder="e.g. rocket launch, startup workspace, coins icon"
            className="w-full rounded-xl border border-[#17143A]/15 bg-white/90 px-2.5 py-1.5 text-[11px] text-[#17143A] focus:border-[#5546FF] focus:outline-none"
          />
        </div>

        <div className="space-y-1">
          <label className="flex items-center gap-1 text-[9px] font-extrabold uppercase text-[#6B645C]">
            <Film className="h-2.5 w-2.5 text-[#5546FF]" />
            Pixabay Stock Video B-Roll (Optional)
          </label>
          <input
            type="text"
            value={videoQuery}
            onChange={(e) => setVideoQuery(e.target.value)}
            placeholder="e.g. ocean waves, city timelapse, tech circuit"
            className="w-full rounded-xl border border-[#17143A]/15 bg-white/90 px-2.5 py-1.5 text-[11px] text-[#17143A] focus:border-[#5546FF] focus:outline-none"
          />
        </div>

        <div className="flex gap-1.5 pt-0.5">
          <input
            type="text"
            value={aiBrief}
            onChange={(e) => setAiBrief(e.target.value)}
            placeholder="Motion brief (e.g. rising growth chart, kinetic badge)"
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

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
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
            {motion.imageUrl ? 'Swap Custom Image' : 'Upload Own Image'}
          </button>
          <div className="flex items-center gap-2">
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
                Remove Image
              </button>
            )}
            {motion.videoBrollUrl && (
              <button
                type="button"
                onClick={() =>
                  updateMotion({
                    videoBrollUrl: undefined,
                  })
                }
                className="inline-flex items-center gap-1 text-[10px] font-bold text-[#FF5A3C] hover:underline cursor-pointer"
              >
                <Trash2 className="h-3 w-3" />
                Remove B-Roll
              </button>
            )}
          </div>
        </div>

        {(motion.imageUrl || motion.videoBrollUrl) && (
          <div className="flex flex-wrap gap-1 pt-0.5 text-[9px] font-bold">
            {motion.imageUrl && (
              <span className="rounded-full bg-[#FF7BCA]/25 border border-[#17143A]/20 px-2 py-0.5 text-[#17143A]">
                Pixabay {motion.mediaType && motion.mediaType !== 'all' ? motion.mediaType : 'visual'} Ready
              </span>
            )}
            {motion.videoBrollUrl && (
              <span className="rounded-full bg-[#7FE3FF]/40 border border-[#17143A]/20 px-2 py-0.5 text-[#17143A]">
                Pixabay Video Ready
              </span>
            )}
          </div>
        )}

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
