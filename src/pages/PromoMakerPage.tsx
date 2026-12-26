import { Player } from '@remotion/player';
import {
  CheckCircle2,
  Download,
  Film,
  Loader2,
  Palette,
  Sparkles,
  Upload,
  Wand2,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { VarenBurstIcon, VarenButton } from '../components/VarenMotifs';
import { ZingLogoKitCard } from '../components/ZingLogoKitCard';
import { apiUrl, getApiBaseUrl } from '../lib/apiClient';
import { PromoReelComposition } from '../remotion/PromoReelComposition';
import {
  DEFAULT_PROMO_PROJECT,
  PromoLayoutId,
  PromoProject,
  PromoThemeId,
} from '../types/promo';
import { ReelProject } from '../types/timeline';

interface PromoMakerPageProps {
  currentStudioProject: ReelProject | null;
}

export const PromoMakerPage: React.FC<PromoMakerPageProps> = ({ currentStudioProject }) => {
  const [promo, setPromo] = useState<PromoProject>(() => ({
    ...DEFAULT_PROMO_PROJECT,
    id: `promo-${Date.now()}`,
  }));
  const [uploadingBefore, setUploadingBefore] = useState(false);
  const [uploadingAfter, setUploadingAfter] = useState(false);
  const [renderJobId, setRenderJobId] = useState<string | null>(null);
  const [renderProgress, setRenderProgress] = useState(0);
  const [renderStatus, setRenderStatus] = useState<'idle' | 'rendering' | 'done' | 'error'>('idle');
  const [exportedUrl, setExportedUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const beforeRef = useRef<HTMLInputElement>(null);
  const afterRef = useRef<HTMLInputElement>(null);

  const uploadPromoClip = async (slot: 'before' | 'after', file: File) => {
    setErrorMsg(null);
    if (slot === 'before') setUploadingBefore(true);
    else setUploadingAfter(true);

    try {
      const fd = new FormData();
      fd.append('video', file);
      const res = await fetch(apiUrl('/api/promo/upload-clip'), { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Clip upload failed');

      setPromo((prev) => {
        const nextDur =
          data.durationSec > 1
            ? Math.min(45, Math.max(4, Number(data.durationSec.toFixed(1))))
            : prev.durationSec;
        return slot === 'before'
          ? {
              ...prev,
              beforeVideoUrl: data.url,
              beforeSourcePath: data.sourcePath,
              durationSec: prev.afterVideoUrl ? prev.durationSec : nextDur,
            }
          : {
              ...prev,
              afterVideoUrl: data.url,
              afterSourcePath: data.sourcePath,
              durationSec: nextDur,
            };
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploadingBefore(false);
      setUploadingAfter(false);
    }
  };

  useEffect(() => {
    if (!renderJobId) return;
    let active = true;
    const timer = setInterval(async () => {
      try {
        const res = await fetch(apiUrl(`/api/render/${renderJobId}`));
        const data = await res.json();
        if (!active) return;
        setRenderProgress(data.progress || 0);
        if (data.status === 'done') {
          setRenderStatus('done');
          setExportedUrl(data.outputUrl || null);
          clearInterval(timer);
        } else if (data.status === 'error') {
          setRenderStatus('error');
          setErrorMsg(data.error || 'Promo export failed');
          clearInterval(timer);
        }
      } catch {
        // ignore transient poll
      }
    }, 850);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [renderJobId]);

  const handleStartExport = async () => {
    setErrorMsg(null);
    setExportedUrl(null);
    setRenderStatus('rendering');
    setRenderProgress(5);
    try {
      const res = await fetch(apiUrl('/api/promo/render'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ promo }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to start marketing render');
      setRenderJobId(data.jobId);
    } catch (err) {
      setRenderStatus('error');
      setErrorMsg(err instanceof Error ? err.message : 'Render error');
    }
  };

  const durationInFrames = Math.max(60, Math.round((promo.durationSec || 10) * (promo.fps || 30)));

  return (
    <div className="flex-1 overflow-y-auto overflow-x-hidden bg-[#F4F2FF] text-[#17143A] px-4 sm:px-6 lg:px-8 py-6">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Top Owner Studio Header */}
        <div className="rounded-[28px] border-2 border-[#17143A] bg-[#5546FF] p-5 sm:p-6 text-white shadow-[6px_6px_0px_#17143A] flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#17143A] bg-[#BFFF0A] px-3 py-0.5 text-[10px] font-black uppercase text-[#17143A]">
              <VarenBurstIcon className="w-3 h-3" color="#17143A" /> Owner Local Marketing Studio
            </span>
            <h1 className="font-varen-display text-3xl sm:text-4xl uppercase leading-none">
              ZINGAI 9:16 BEFORE / AFTER PROMO REEL MAKER
            </h1>
            <p className="text-xs sm:text-sm text-white/85 font-medium">
              Drop your Raw (Before) video + ZingAI Edited (After) video → instant 1080×1920 ad reel with ZingAI watermark ready to post!
            </p>
          </div>

          <VarenButton
            variant="lime"
            size="md"
            disabled={renderStatus === 'rendering'}
            onClick={handleStartExport}
            className="shrink-0"
          >
            {renderStatus === 'rendering'
              ? `Rendering ${renderProgress}%...`
              : 'Export 9:16 Promo MP4'}
          </VarenButton>
        </div>

        {errorMsg && (
          <div className="rounded-2xl border-2 border-[#17143A] bg-[#FF5A3C]/20 px-4 py-3 text-xs font-extrabold text-[#17143A]">
            {errorMsg}
          </div>
        )}

        {exportedUrl && renderStatus === 'done' && (
          <div className="rounded-[24px] border-2 border-[#17143A] bg-[#BFFF0A] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-[5px_5px_0px_#17143A]">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-black">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>Your 1080×1920 ZingAI Marketing Reel is ready!</span>
            </div>
            <a
              href={exportedUrl}
              download={`zingai-promo-reel.mp4`}
              className="inline-flex items-center justify-center gap-2 rounded-full border-2 border-[#17143A] bg-[#17143A] px-5 py-2 text-xs font-extrabold text-[#BFFF0A] hover:bg-[#5546FF] hover:text-white transition"
            >
              <Download className="w-4 h-4" /> Download Marketing MP4
            </a>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Controls */}
          <div className="lg:col-span-6 space-y-4">
            {/* Step 1: Upload Before & After Clips */}
            <div className="rounded-[24px] border-2 border-[#17143A] bg-white p-5 shadow-[5px_5px_0px_#17143A] space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-varen-display text-xl uppercase flex items-center gap-2">
                  <Film className="w-5 h-5 text-[#5546FF]" />
                  1. Upload Before &amp; After Videos
                </h2>
                {currentStudioProject?.videoUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      setPromo((p) => ({
                        ...p,
                        beforeVideoUrl: currentStudioProject.videoUrl,
                        beforeSourcePath: currentStudioProject.sourceVideoPath,
                        durationSec: Number(
                          Math.min(45, currentStudioProject.sourceDurationSec || 10).toFixed(1)
                        ),
                      }))
                    }
                    className="rounded-full border border-[#17143A] bg-[#C9C4FF] px-3 py-1 text-[10px] font-black cursor-pointer hover:bg-[#BFFF0A]"
                  >
                    Use Studio Raw as Before
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <input
                    ref={beforeRef}
                    type="file"
                    accept="video/*"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files?.[0]) uploadPromoClip('before', e.target.files[0]);
                    }}
                  />
                  <button
                    type="button"
                    disabled={uploadingBefore}
                    onClick={() => beforeRef.current?.click()}
                    className="w-full rounded-2xl border-2 border-dashed border-[#17143A] bg-[#F4F2FF] p-4 text-center hover:bg-[#FFD426]/25 cursor-pointer space-y-1.5"
                  >
                    {uploadingBefore ? (
                      <Loader2 className="w-5 h-5 animate-spin mx-auto text-[#5546FF]" />
                    ) : (
                      <Upload className="w-5 h-5 mx-auto text-[#FF5A3C]" />
                    )}
                    <div className="text-xs font-extrabold">
                      {promo.beforeVideoUrl ? '✓ Before Video Loaded' : 'Upload BEFORE (Raw)'}
                    </div>
                    <div className="text-[10px] text-[#17143A]/65">Unedited raw clip (muted)</div>
                  </button>
                </div>

                <div>
                  <input
                    ref={afterRef}
                    type="file"
                    accept="video/*"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files?.[0]) uploadPromoClip('after', e.target.files[0]);
                    }}
                  />
                  <button
                    type="button"
                    disabled={uploadingAfter}
                    onClick={() => afterRef.current?.click()}
                    className="w-full rounded-2xl border-2 border-dashed border-[#17143A] bg-[#F4F2FF] p-4 text-center hover:bg-[#BFFF0A]/30 cursor-pointer space-y-1.5"
                  >
                    {uploadingAfter ? (
                      <Loader2 className="w-5 h-5 animate-spin mx-auto text-[#5546FF]" />
                    ) : (
                      <Sparkles className="w-5 h-5 mx-auto text-[#5546FF]" />
                    )}
                    <div className="text-xs font-extrabold">
                      {promo.afterVideoUrl ? '✓ After Video Loaded' : 'Upload AFTER (ZingAI)'}
                    </div>
                    <div className="text-[10px] text-[#17143A]/65">Edited MP4 output (with audio)</div>
                  </button>
                </div>
              </div>
            </div>

            {/* Step 2: Layout & Theme Presets */}
            <div className="rounded-[24px] border-2 border-[#17143A] bg-white p-5 shadow-[5px_5px_0px_#17143A] space-y-4">
              <h2 className="font-varen-display text-xl uppercase flex items-center gap-2">
                <Palette className="w-5 h-5 text-[#5546FF]" />
                2. Comparison Layout &amp; ZingAI Background
              </h2>

              <div className="space-y-1.5">
                <label className="block text-[10px] font-black uppercase text-[#17143A]/70">
                  9:16 Showcase Layout
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'layered_duet', label: 'Layered Duet (Ref)' },
                      { id: 'side_by_side', label: 'Side by Side' },
                      { id: 'before_to_after_wipe', label: 'Laser Reveal' },
                    ] as { id: PromoLayoutId; label: string }[]
                  ).map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => setPromo({ ...promo, layoutId: l.id })}
                      className={`rounded-xl border-2 border-[#17143A] py-2 px-2 text-[11px] font-extrabold transition cursor-pointer ${
                        promo.layoutId === l.id
                          ? 'bg-[#17143A] text-[#BFFF0A]'
                          : 'bg-[#F4F2FF] text-[#17143A]'
                      }`}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-[10px] font-black uppercase text-[#17143A]/70">
                  VAREN Aesthetic Backdrop
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'varen_lavender', label: 'Lavender + Blobs', swatch: '#F4F2FF' },
                      { id: 'varen_electric', label: 'Electric Grid', swatch: '#5546FF' },
                      { id: 'varen_ink_neon', label: 'Midnight Neon', swatch: '#17143A' },
                    ] as { id: PromoThemeId; label: string; swatch: string }[]
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setPromo({ ...promo, themeId: t.id })}
                      className={`flex items-center justify-center gap-1.5 rounded-xl border-2 border-[#17143A] py-2 px-2 text-[11px] font-extrabold transition cursor-pointer ${
                        promo.themeId === t.id
                          ? 'bg-[#BFFF0A] text-[#17143A]'
                          : 'bg-white text-[#17143A]'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-full border border-[#17143A] shrink-0"
                        style={{ backgroundColor: t.swatch }}
                      />
                      <span className="truncate">{t.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Step 3: ZingAI Watermark & Labels */}
            <div className="rounded-[24px] border-2 border-[#17143A] bg-white p-5 shadow-[5px_5px_0px_#17143A] space-y-3">
              <h2 className="font-varen-display text-xl uppercase flex items-center gap-2">
                <Wand2 className="w-5 h-5 text-[#5546FF]" />
                3. ZingAI Watermark &amp; Hook Copy
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#17143A]/70 mb-1">
                    Top Hook Banner
                  </label>
                  <input
                    type="text"
                    value={promo.topHookText}
                    onChange={(e) => setPromo({ ...promo, topHookText: e.target.value })}
                    className="w-full rounded-xl border border-[#17143A]/30 bg-[#F4F2FF] px-3 py-1.5 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#17143A]/70 mb-1">
                    ZingAI Social Handle
                  </label>
                  <input
                    type="text"
                    value={promo.watermarkHandle}
                    onChange={(e) => setPromo({ ...promo, watermarkHandle: e.target.value })}
                    className="w-full rounded-xl border border-[#17143A]/30 bg-[#F4F2FF] px-3 py-1.5 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#17143A]/70 mb-1">
                    Bottom CTA Tagline
                  </label>
                  <input
                    type="text"
                    value={promo.ctaTagline}
                    onChange={(e) => setPromo({ ...promo, ctaTagline: e.target.value })}
                    className="w-full rounded-xl border border-[#17143A]/30 bg-[#F4F2FF] px-3 py-1.5 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#17143A]/70 mb-1">
                    Promo Duration (Seconds)
                  </label>
                  <input
                    type="number"
                    min={4}
                    max={45}
                    step={0.5}
                    value={promo.durationSec}
                    onChange={(e) =>
                      setPromo({ ...promo, durationSec: Math.max(4, Number(e.target.value) || 10) })
                    }
                    className="w-full rounded-xl border border-[#17143A]/30 bg-[#F4F2FF] px-3 py-1.5 text-xs font-bold"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 pt-1 text-xs font-extrabold cursor-pointer">
                <input
                  type="checkbox"
                  checked={promo.showCornerWatermark}
                  onChange={(e) => setPromo({ ...promo, showCornerWatermark: e.target.checked })}
                  className="h-4 w-4 accent-[#5546FF]"
                />
                Show top-right ZingAI Watermark Badge inside &quot;After&quot; frame
              </label>
            </div>
          </div>

          {/* Right Live 9:16 Remotion Preview */}
          <div className="lg:col-span-6 flex flex-col items-center">
            <div className="w-full rounded-[28px] border-2 border-[#17143A] bg-[#C9C4FF]/65 p-4 flex flex-col items-center justify-center shadow-[6px_6px_0px_#17143A]">
              <div className="w-full max-w-[340px] aspect-[9/16] rounded-[26px] overflow-hidden border-[3px] border-[#17143A] shadow-[8px_8px_0px_#17143A] bg-black">
                <Player
                  component={PromoReelComposition as unknown as React.FC<Record<string, unknown>>}
                  inputProps={{ promo, mediaBaseUrl: getApiBaseUrl() || undefined }}
                  durationInFrames={durationInFrames}
                  compositionWidth={1080}
                  compositionHeight={1920}
                  fps={promo.fps}
                  controls
                  loop
                  style={{ width: '100%', height: '100%' }}
                />
              </div>
              <p className="mt-3 text-[11px] font-bold text-[#17143A]/75 text-center">
                1080×1920 (`9:16`) Live Marketing Preview • Ready for Reels / Shorts / Ads
              </p>
            </div>
          </div>
        </div>

        {/* Brand Kit & Logo Downloads */}
        <ZingLogoKitCard />
      </div>
    </div>
  );
};
