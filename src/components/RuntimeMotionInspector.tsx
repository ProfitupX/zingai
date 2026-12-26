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
  { id: 'photo_spotlight', label: 'Photo Card (1 or 2)', tag: 'Image' },
  { id: 'broll_footage', label: 'Stock B-Roll Video', tag: 'Video' },
  { id: 'collage_triptych', label: '3-Frame Collage', tag: 'Cinema' },
  { id: 'split_comparison_vs', label: 'Dual VS Split', tag: 'Compare' },
  { id: 'red_marker_statement', label: 'Grid + Red Marker', tag: 'Bold' },
  { id: 'grid_stat_card', label: 'Stat & Bar Chart', tag: 'Number' },
  { id: 'progress_checklist', label: 'Takeaway Steps Card', tag: 'Steps' },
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
  const [secondaryQuery, setSecondaryQuery] = useState(
    segment.runtimeMotion?.secondaryMediaQuery || ''
  );
  const [searching, setSearching] = useState<'primary' | 'secondary' | 'broll' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const localMediaInputRef = useRef<HTMLInputElement>(null);
  const localSecondaryInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setHeadline(
      segment.runtimeMotion?.headline ||
        segment.runtimeMotion?.label ||
        segment.words.slice(0, 4).map((w) => w.text).join(' ') ||
        'Key Highlight'
    );
    setMediaQuery(segment.runtimeMotion?.mediaQuery || '');
    setSecondaryQuery(segment.runtimeMotion?.secondaryMediaQuery || '');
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
    targetSlot: 'primary' | 'secondary' | 'broll',
    forcedTemplate?: VisualTemplateId
  ) => {
    const query =
      targetSlot === 'secondary'
        ? (secondaryQuery || mediaQuery || headline).trim()
        : (mediaQuery || headline).trim();
    if (!query) return;

    setSearching(targetSlot);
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
          imageUrl: undefined,
          videoBrollUrl: undefined,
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

      if (targetSlot === 'secondary') {
        const pickedImg = data.runtimeMotion.imageUrl;
        if (!pickedImg) {
          throw new Error('No clear 2nd photo found for that query. Try a more specific search.');
        }
        updateMotion({
          secondaryImageUrl: pickedImg,
          secondaryMediaQuery: query,
          templateId:
            motion.templateId === 'split_comparison_vs' ||
            motion.templateId === 'collage_triptych' ||
            motion.templateId === 'photo_spotlight'
              ? motion.templateId
              : 'photo_spotlight',
        });
      } else {
        onChange({
          ...segment,
          type: 'motion_highlight',
          runtimeMotion: {
            ...data.runtimeMotion,
            secondaryImageUrl: motion.secondaryImageUrl,
            secondaryMediaQuery: motion.secondaryMediaQuery,
          },
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Media lookup failed');
    } finally {
      setSearching(null);
    }
  };

  const handleLocalFileAttach = async (file: File, slot: 'primary' | 'secondary') => {
    setErrorMsg(null);
    const mime = (file.type || '').toLowerCase();
    if (slot === 'primary' && mime.startsWith('video/')) {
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
          if (slot === 'secondary') {
            updateMotion({
              templateId:
                motion.templateId === 'collage_triptych' ||
                motion.templateId === 'split_comparison_vs' ||
                motion.templateId === 'photo_spotlight'
                  ? motion.templateId
                  : 'photo_spotlight',
              secondaryImageUrl: reader.result,
            });
          } else {
            updateMotion({
              templateId:
                motion.templateId === 'collage_triptych' ||
                motion.templateId === 'red_marker_statement' ||
                motion.templateId === 'split_comparison_vs'
                  ? motion.templateId
                  : 'photo_spotlight',
              imageUrl: reader.result,
              videoBrollUrl: undefined,
            });
          }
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

      {/* Built-in Motion + Photo + Video Templates */}
      <div>
        <label className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-[#17143A] mb-1.5">
          <LayoutGrid className="h-3.5 w-3.5 text-[#5546FF]" />
          Visual Template Preset
        </label>
        <div className="grid grid-cols-2 gap-1.5">
          {TEMPLATE_CHOICES.map((tpl) => {
            const active = (motion.templateId || 'photo_spotlight') === tpl.id;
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

      {/* Real Images (Single or Dual) & Video Footage Search */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleFetchRealMedia('primary');
        }}
        className="rounded-2xl border border-[#5546FF]/35 bg-[#F4F2FF] p-3 space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-[#5546FF]">
            <ImageIcon className="h-3 w-3" />
            Google / Web Photo &amp; Footage
          </span>
          <span className="rounded-full bg-white border border-[#17143A]/20 px-2 py-0.5 text-[9px] font-bold text-[#17143A]">
            Single / Dual
          </span>
        </div>

        <input
          type="text"
          value={mediaQuery}
          onChange={(e) => setMediaQuery(e.target.value)}
          placeholder="Primary photo or B-roll (e.g. startup growth chart)"
          className="w-full rounded-xl border border-[#17143A]/20 bg-white px-2.5 py-1.5 text-xs text-[#17143A] focus:border-[#5546FF] focus:outline-none"
        />

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={searching !== null}
            onClick={() => void handleFetchRealMedia('primary', 'photo_spotlight')}
            className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#17143A] px-2.5 py-1.5 text-[10px] font-black text-[#BFFF0A] hover:bg-[#5546FF] hover:text-white disabled:opacity-50 cursor-pointer"
          >
            {searching === 'primary' ? <Loader2 className="h-3 w-3 animate-spin" /> : <Search className="h-3 w-3" />}
            Find Photo 1
          </button>
          <button
            type="button"
            disabled={searching !== null}
            onClick={() => void handleFetchRealMedia('broll', 'broll_footage')}
            className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#17143A] bg-white px-2.5 py-1.5 text-[10px] font-black text-[#17143A] hover:bg-[#BFFF0A] disabled:opacity-50 cursor-pointer"
          >
            {searching === 'broll' ? <Loader2 className="h-3 w-3 animate-spin" /> : <Film className="h-3 w-3" />}
            Find Video Clip
          </button>
        </div>

        {/* Dual Image 2nd Photo Controls */}
        <div className="pt-1 border-t border-[#17143A]/10 space-y-1.5">
          <div className="flex gap-1.5">
            <input
              type="text"
              value={secondaryQuery}
              onChange={(e) => setSecondaryQuery(e.target.value)}
              placeholder="Optional 2nd photo (for dual / VS split)"
              className="flex-1 rounded-xl border border-[#17143A]/20 bg-white px-2.5 py-1 text-[11px] text-[#17143A] focus:border-[#5546FF] focus:outline-none"
            />
            <button
              type="button"
              disabled={searching !== null}
              onClick={() => void handleFetchRealMedia('secondary')}
              className="rounded-xl border border-[#17143A] bg-[#BFFF0A] px-2.5 py-1 text-[10px] font-black text-[#17143A] hover:bg-[#5546FF] hover:text-white disabled:opacity-50 cursor-pointer shrink-0"
            >
              {searching === 'secondary' ? '...' : '2nd Photo'}
            </button>
          </div>
        </div>

        <input
          ref={localMediaInputRef}
          type="file"
          accept="image/*,video/mp4,video/quicktime,video/webm"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.[0]) void handleLocalFileAttach(e.target.files[0], 'primary');
          }}
        />
        <input
          ref={localSecondaryInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.[0]) void handleLocalFileAttach(e.target.files[0], 'secondary');
          }}
        />
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => localMediaInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-1 rounded-xl border border-dashed border-[#17143A]/35 bg-white/80 py-1.5 text-[10px] font-bold text-[#17143A] hover:bg-white cursor-pointer"
          >
            <Upload className="h-3 w-3" />
            Upload Clip / Img 1
          </button>
          <button
            type="button"
            onClick={() => localSecondaryInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-1 rounded-xl border border-dashed border-[#17143A]/35 bg-white/80 py-1.5 text-[10px] font-bold text-[#17143A] hover:bg-white cursor-pointer"
          >
            <Upload className="h-3 w-3" />
            Upload Img 2
          </button>
        </div>

        {(motion.imageUrl || motion.secondaryImageUrl || motion.videoBrollUrl) && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-bold text-emerald-700 pt-0.5">
            <span>
              {motion.videoBrollUrl
                ? '✓ Video clip linked'
                : motion.imageUrl && motion.secondaryImageUrl
                  ? '✓ 2 Photos linked (Dual)'
                  : '✓ Photo 1 attached'}
            </span>
            <button
              type="button"
              onClick={() =>
                updateMotion({
                  imageUrl: undefined,
                  secondaryImageUrl: undefined,
                  videoBrollUrl: undefined,
                })
              }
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
              Subline / Spoken Metric
            </label>
            <input
              type="text"
              value={motion.metricValue || motion.subline || ''}
              onChange={(e) =>
                updateMotion({
                  metricValue: e.target.value.trim().length <= 12 && /\d/.test(e.target.value)
                    ? e.target.value.trim()
                    : undefined,
                  subline: e.target.value,
                })
              }
              placeholder="Optional subline or spoken number"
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
