import React, { useEffect, useRef, useState } from 'react';
import { Film, Image as ImageIcon, LayoutGrid, Loader2, Search, Upload } from 'lucide-react';
import { apiUrl, parseApiJson } from '../lib/apiClient';
import { buildStyledVectorFallback } from '../lib/motionFallback';
import {
  DEFAULT_STYLE_DNA,
  RuntimeMotionCode,
  StyleDNA,
  TimelineSegment,
  VisualTemplateId,
} from '../types/timeline';

interface RuntimeMotionInspectorProps {
  segment: TimelineSegment;
  style?: StyleDNA;
  onChange: (updated: TimelineSegment) => void;
}

const TEMPLATE_CHOICES: Array<{ id: VisualTemplateId; label: string; tag: string }> = [
  { id: 'photo_spotlight', label: 'Real Photo Card', tag: 'Image' },
  { id: 'broll_footage', label: 'Stock B-Roll Video', tag: 'Video' },
  { id: 'collage_triptych', label: '3-Frame Collage', tag: 'Cinema' },
  { id: 'red_marker_statement', label: 'Grid + Red Marker', tag: 'Bold' },
  { id: 'grid_stat_card', label: 'Metric & Bar Chart', tag: 'Stat' },
  { id: 'progress_checklist', label: 'Progress Window UI', tag: 'Step' },
  { id: 'split_comparison_vs', label: 'Dual VS Split', tag: 'Compare' },
  { id: 'minimal_typographic_cut', label: 'Minimal Quote Cut', tag: 'Clean' },
];

export const RuntimeMotionInspector: React.FC<RuntimeMotionInspectorProps> = ({
  segment,
  style = DEFAULT_STYLE_DNA,
  onChange,
}) => {
  const defaultHeadline =
    segment.runtimeMotion?.headline ||
    segment.runtimeMotion?.label ||
    segment.words.slice(0, 4).map((w) => w.text).join(' ') ||
    'Key Highlight';

  const [headline, setHeadline] = useState(defaultHeadline);
  const [mediaQuery, setMediaQuery] = useState(segment.runtimeMotion?.mediaQuery || '');
  const [searching, setSearching] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const localMediaInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setHeadline(
      segment.runtimeMotion?.headline ||
        segment.runtimeMotion?.label ||
        segment.words.slice(0, 4).map((w) => w.text).join(' ') ||
        'Key Highlight'
    );
    setMediaQuery(segment.runtimeMotion?.mediaQuery || '');
    setErrorMsg(null);
  }, [segment.id, segment.runtimeMotion?.headline, segment.runtimeMotion?.label]);

  const motion: RuntimeMotionCode =
    segment.runtimeMotion ||
    buildStyledVectorFallback({
      label: defaultHeadline,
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

  const handleFetchRealMedia = async (
    e?: React.FormEvent,
    forcedTemplate?: VisualTemplateId
  ) => {
    e?.preventDefault();
    const query = (mediaQuery || headline).trim();
    if (!query) return;

    setSearching(true);
    setErrorMsg(null);
    try {
      const segForFetch: TimelineSegment = {
        ...segment,
        type: 'motion_highlight',
        runtimeMotion: {
          ...motion,
          headline: headline.trim() || motion.headline,
          label: headline.trim() || motion.label,
          templateId: forcedTemplate || motion.templateId || 'photo_spotlight',
          mediaQuery: query,
        },
      };

      const res = await fetch(apiUrl('/api/motion/regenerate'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          segment: segForFetch,
          brief: headline.trim() || query,
          imageQuery: query,
          style,
        }),
      });
      const data = await parseApiJson<{ runtimeMotion?: RuntimeMotionCode }>(
        res,
        'Media search failed'
      );
      if (!data.runtimeMotion) {
        throw new Error('Could not find matching media for this beat');
      }
      onChange({
        ...segment,
        type: 'motion_highlight',
        runtimeMotion: data.runtimeMotion,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Media lookup failed');
    } finally {
      setSearching(false);
    }
  };

  const handleLocalFileAttach = async (file: File) => {
    setErrorMsg(null);
    const mime = (file.type || '').toLowerCase();
    if (mime.startsWith('video/')) {
      const blobUrl = URL.createObjectURL(file);
      updateMotion({
        templateId: 'broll_footage',
        videoBrollUrl: blobUrl,
        badgeText: 'CUSTOM CLIP',
      });
      return;
    }

    if (mime.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          updateMotion({
            templateId:
              motion.templateId === 'collage_triptych' ||
              motion.templateId === 'red_marker_statement' ||
              motion.templateId === 'split_comparison_vs'
                ? motion.templateId
                : 'photo_spotlight',
            imageUrl: reader.result,
            videoBrollUrl: undefined,
            badgeText: motion.badgeText || 'CUSTOM PHOTO',
          });
        }
      };
      reader.readAsDataURL(file);
      return;
    }

    setErrorMsg('Please select an Image (PNG/JPG/WebP) or Video (MP4/MOV) file.');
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

      {/* Built-in Motion + Photo + Video Templates (No Code Required) */}
      <div>
        <label className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-[#17143A] mb-1.5">
          <LayoutGrid className="h-3.5 w-3.5 text-[#5546FF]" />
          Visual Template Preset
        </label>
        <div className="grid grid-cols-2 gap-1.5">
          {TEMPLATE_CHOICES.map((tpl) => {
            const active = (motion.templateId || 'grid_stat_card') === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => updateMotion({ templateId: tpl.id })}
                className={`rounded-xl border px-2.5 py-2 text-left transition cursor-pointer ${
                  active
                    ? 'border-[#17143A] bg-[#BFFF0A] text-[#17143A] font-black shadow-[2px_2px_0px_#17143A]'
                    : 'border-[#17143A]/15 bg-white text-[#17143A] hover:bg-[#F4F2FF]'
                }`}
              >
                <div className="text-[10px] font-extrabold leading-tight">{tpl.label}</div>
                <div className="text-[9px] font-semibold opacity-65">{tpl.tag}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Fetch Real Image / Video Footage OR Upload From Device */}
      <form
        onSubmit={(e) => handleFetchRealMedia(e)}
        className="rounded-2xl border border-[#5546FF]/35 bg-[#F4F2FF] p-3 space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-[#5546FF]">
            <ImageIcon className="h-3 w-3" />
            Real Image / Video Footage
          </span>
          <span className="rounded-full bg-white border border-[#17143A]/20 px-2 py-0.5 text-[9px] font-bold text-[#17143A]">
            Exact Match
          </span>
        </div>

        <input
          type="text"
          value={mediaQuery}
          onChange={(e) => setMediaQuery(e.target.value)}
          placeholder="Search photo or B-roll (e.g. OnePlus 13, coding laptop)"
          className="w-full rounded-xl border border-[#17143A]/20 bg-white px-2.5 py-1.5 text-xs text-[#17143A] focus:border-[#5546FF] focus:outline-none"
        />

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={searching}
            onClick={() => handleFetchRealMedia(undefined, 'photo_spotlight')}
            className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#17143A] px-2.5 py-1.5 text-[10px] font-black text-[#BFFF0A] hover:bg-[#5546FF] hover:text-white disabled:opacity-50 cursor-pointer"
          >
            {searching ? <Loader2 className="h-3 w-3 animate-spin" /> : <Search className="h-3 w-3" />}
            Find Photo
          </button>
          <button
            type="button"
            disabled={searching}
            onClick={() => handleFetchRealMedia(undefined, 'broll_footage')}
            className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#17143A] bg-white px-2.5 py-1.5 text-[10px] font-black text-[#17143A] hover:bg-[#BFFF0A] disabled:opacity-50 cursor-pointer"
          >
            <Film className="h-3 w-3" />
            Find B-Roll Video
          </button>
        </div>

        <input
          ref={localMediaInputRef}
          type="file"
          accept="image/*,video/mp4,video/quicktime,video/webm"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.[0]) void handleLocalFileAttach(e.target.files[0]);
          }}
        />
        <button
          type="button"
          onClick={() => localMediaInputRef.current?.click()}
          className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#17143A]/35 bg-white/80 py-1.5 text-[10px] font-bold text-[#17143A] hover:bg-white cursor-pointer"
        >
          <Upload className="h-3 w-3" />
          Upload Your Own Photo / Cutaway Clip
        </button>

        {(motion.imageUrl || motion.videoBrollUrl) && (
          <div className="flex items-center justify-between text-[10px] font-bold text-emerald-700 pt-0.5">
            <span>{motion.videoBrollUrl ? '✓ Video clip linked' : '✓ Real photo attached'}</span>
            <button
              type="button"
              onClick={() => updateMotion({ imageUrl: undefined, videoBrollUrl: undefined })}
              className="text-[#FF5A3C] underline cursor-pointer"
            >
              Clear Media
            </button>
          </div>
        )}

        {errorMsg && <p className="text-[10px] font-bold text-[#FF5A3C]">{errorMsg}</p>}
      </form>

      {/* Clean Visual Card Text Controls */}
      <div className="space-y-2 rounded-2xl border border-[#17143A]/15 bg-white p-3">
        <div>
          <label className="block text-[10px] font-semibold text-[#6B645C] mb-1">
            Card Headline
          </label>
          <input
            type="text"
            value={headline}
            onChange={(e) => {
              setHeadline(e.target.value);
              updateMotion({ headline: e.target.value, label: e.target.value });
            }}
            className="w-full rounded-xl border border-[#D5C9BC] bg-[#FAF6F0] px-2.5 py-1.5 text-xs font-bold text-[#121114]"
          />
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="col-span-2">
            <label className="block text-[10px] font-semibold text-[#6B645C] mb-1">
              Subline / Metric
            </label>
            <input
              type="text"
              value={motion.metricValue || motion.subline || ''}
              onChange={(e) =>
                updateMotion({
                  metricValue: e.target.value.slice(0, 14),
                  subline: e.target.value,
                })
              }
              placeholder="e.g. 10K+ or Key insight"
              className="w-full rounded-xl border border-[#D5C9BC] bg-[#FAF6F0] px-2.5 py-1.5 text-xs text-[#121114]"
            />
          </div>
          <div>
            <label className="block text-[10px] font-semibold text-[#6B645C] mb-1">
              Card Bg
            </label>
            <input
              type="color"
              value={motion.bgColor || '#EFECE6'}
              onChange={(e) => updateMotion({ bgColor: e.target.value })}
              className="h-8 w-full cursor-pointer rounded-xl border border-[#D5C9BC] bg-white p-0.5"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
