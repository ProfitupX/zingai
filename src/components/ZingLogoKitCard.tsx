import { Player } from '@remotion/player';
import { Download, Film, Image as ImageIcon, Loader2, Palette, Sparkles } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { apiUrl } from '../lib/apiClient';
import { ZingLogoMotionComposition } from '../remotion/ZingLogoMotionComposition';
import { ZingLogoMark, buildZingIconSvgString } from './ZingLogoMark';

function triggerDownloadUrl(url: string, filename: string) {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function downloadSvgString(svgContent: string, filename: string) {
  const blob = new Blob([svgContent], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  triggerDownloadUrl(url, filename);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function downloadPngFromSvg(svgText: string, filename: string, px = 1024) {
  const svgBlob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('SVG rasterize failed'));
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = px;
    canvas.height = px;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, 0, 0, px, px);
      const pngUrl = canvas.toDataURL('image/png');
      triggerDownloadUrl(pngUrl, filename);
    }
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const ZingLogoKitCard: React.FC = () => {
  const [motionVariant, setMotionVariant] = useState<'dark' | 'electric'>('dark');
  const [logoJobId, setLogoJobId] = useState<string | null>(null);
  const [logoProgress, setLogoProgress] = useState(0);
  const [logoStatus, setLogoStatus] = useState<'idle' | 'rendering' | 'done' | 'error'>('idle');
  const [logoMp4Url, setLogoMp4Url] = useState<string | null>(null);
  const [logoErr, setLogoErr] = useState<string | null>(null);

  useEffect(() => {
    if (!logoJobId) return;
    let active = true;
    const timer = setInterval(async () => {
      try {
        const res = await fetch(apiUrl(`/api/render/${logoJobId}`));
        const data = await res.json();
        if (!active) return;
        setLogoProgress(data.progress || 0);
        if (data.status === 'done') {
          setLogoStatus('done');
          setLogoMp4Url(data.outputUrl || null);
          clearInterval(timer);
        } else if (data.status === 'error') {
          setLogoStatus('error');
          setLogoErr(data.error || 'Logo MP4 export failed');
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
  }, [logoJobId]);

  const handleRenderLogoMp4 = async () => {
    setLogoErr(null);
    setLogoMp4Url(null);
    setLogoStatus('rendering');
    setLogoProgress(5);
    try {
      const res = await fetch(apiUrl('/api/promo/render-logo'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ variant: motionVariant, subtitle: 'AI REELS STUDIO' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to render logo motion MP4');
      setLogoJobId(data.jobId);
    } catch (err) {
      setLogoStatus('error');
      setLogoErr(err instanceof Error ? err.message : 'Logo render error');
    }
  };

  return (
    <section className="rounded-[28px] border-2 border-[#17143A] bg-white p-6 shadow-[7px_7px_0px_#5546FF] space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#17143A] bg-[#BFFF0A] px-3 py-1 text-[10px] font-black uppercase text-[#17143A] mb-2">
            <Sparkles className="w-3.5 h-3.5" />
            ZingAI Boxless Luxury Logo &amp; Motion Kit
          </span>
          <h2 className="font-varen-display text-2xl sm:text-3xl uppercase leading-none text-[#17143A]">
            TRANSPARENT EMBLEM • LUXURY{' '}
            <span className="font-editorial-serif italic text-[#5546FF]">Z</span> •{' '}
            <span className="font-editorial-serif italic text-[#5546FF] lowercase">
              motion intro
            </span>
          </h2>
        </div>

        <div className="flex items-center gap-2">
          {(['dark', 'electric'] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setMotionVariant(v)}
              className={`rounded-full border-2 border-[#17143A] px-3.5 py-1.5 text-xs font-extrabold capitalize cursor-pointer ${
                motionVariant === v
                  ? 'bg-[#17143A] text-[#BFFF0A]'
                  : 'bg-[#F4F2FF] text-[#17143A]'
              }`}
            >
              {v === 'dark' ? 'Midnight Neon' : 'Electric Violet'}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Boxless Transparent Emblem Showcase + Wordmarks + 1-Click Vector/PNG Downloads */}
        <div className="lg:col-span-7 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div
              className="rounded-2xl border-2 border-[#17143A] p-5 flex flex-col items-center gap-3"
              style={{
                backgroundImage:
                  'linear-gradient(45deg, #ece9ff 25%, transparent 25%), linear-gradient(-45deg, #ece9ff 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #ece9ff 75%), linear-gradient(-45deg, transparent 75%, #ece9ff 75%)',
                backgroundSize: '20px 20px',
                backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
              }}
            >
              <ZingLogoMark size={116} />
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#17143A] bg-white/90 px-3 py-0.5 rounded-full border border-[#17143A]/20">
                Transparent Emblem (No Box)
              </div>
              <div className="flex flex-wrap justify-center gap-1.5 w-full">
                <a
                  href="/brand/zingai-logo-transparent.png"
                  download="zingai-logo-transparent.png"
                  className="inline-flex items-center gap-1 rounded-full border-2 border-[#17143A] bg-[#17143A] px-3 py-1.5 text-[11px] font-black text-[#BFFF0A] hover:bg-[#5546FF] hover:text-white"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  2048px PNG
                </a>
                <a
                  href="/brand/zingai-logo-light.jpg"
                  download="zingai-logo-light.jpg"
                  className="inline-flex items-center gap-1 rounded-full border-2 border-[#17143A] bg-white px-3 py-1.5 text-[11px] font-black text-[#17143A] hover:bg-[#BFFF0A]"
                >
                  <Download className="w-3.5 h-3.5" />
                  Light JPG
                </a>
                <button
                  type="button"
                  onClick={() => downloadSvgString(buildZingIconSvgString(), 'zingai-logo-transparent.svg')}
                  className="inline-flex items-center gap-1 rounded-full border border-[#17143A] bg-white/80 px-2.5 py-1.5 text-[10px] font-extrabold text-[#17143A] hover:bg-[#C9C4FF] cursor-pointer"
                >
                  SVG
                </button>
              </div>
            </div>

            <div className="rounded-2xl border-2 border-[#17143A] bg-[#131126] p-5 flex flex-col items-center gap-3 text-white">
              <ZingLogoMark size={116} />
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#BFFF0A]">
                On Dark Canvas Preview
              </div>
              <div className="flex flex-wrap justify-center gap-1.5 w-full">
                <a
                  href="/brand/zingai-logo-dark.jpg"
                  download="zingai-logo-dark.jpg"
                  className="inline-flex items-center gap-1 rounded-full bg-[#BFFF0A] px-3 py-1.5 text-[11px] font-black text-[#17143A] hover:bg-white"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  Dark Profile JPG
                </a>
                <a
                  href="/brand/zingai-logo-reveal.png"
                  download="zingai-logo-reveal.png"
                  className="inline-flex items-center gap-1 rounded-full border border-white/30 bg-white/10 px-3 py-1.5 text-[11px] font-black text-white hover:bg-white/20"
                >
                  Lockup PNG
                </a>
                <a
                  href="/brand/zingai-logo-reveal.jpg"
                  download="zingai-logo-reveal.jpg"
                  className="inline-flex items-center gap-1 rounded-full border border-white/30 bg-white/10 px-3 py-1.5 text-[11px] font-black text-white hover:bg-white/20"
                >
                  Lockup JPG
                </a>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border-2 border-[#17143A] bg-[#F4F2FF] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase text-[#17143A]">
                <Palette className="w-4 h-4 text-[#5546FF]" />
                Luxury Wordmarks (PNG, JPG &amp; SVG)
              </span>
              <span className="text-[10px] font-bold text-[#17143A]/65">2460×720 Ultra-HD</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <img
                src="/brand/zingai-wordmark-dark.png"
                alt="ZingAI Dark Wordmark"
                className="w-full rounded-xl border-2 border-[#17143A] shadow-sm"
              />
              <img
                src="/brand/zingai-wordmark-light.png"
                alt="ZingAI Light Wordmark"
                className="w-full rounded-xl border-2 border-[#17143A] shadow-sm"
              />
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1">
              <a
                href="/brand/zingai-wordmark-dark.png"
                download="zingai-wordmark-dark.png"
                className="inline-flex items-center gap-1 rounded-full border-2 border-[#17143A] bg-[#17143A] px-3 py-1.5 text-[11px] font-extrabold text-[#BFFF0A] hover:bg-[#5546FF] hover:text-white"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                Dark PNG
              </a>
              <a
                href="/brand/zingai-wordmark-dark.jpg"
                download="zingai-wordmark-dark.jpg"
                className="inline-flex items-center gap-1 rounded-full border-2 border-[#17143A] bg-[#17143A] px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-[#5546FF]"
              >
                Dark JPG
              </a>
              <a
                href="/brand/zingai-wordmark-light.png"
                download="zingai-wordmark-light.png"
                className="inline-flex items-center gap-1 rounded-full border-2 border-[#17143A] bg-white px-3 py-1.5 text-[11px] font-extrabold text-[#17143A] hover:bg-[#BFFF0A]"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                Light PNG
              </a>
              <a
                href="/brand/zingai-wordmark-light.jpg"
                download="zingai-wordmark-light.jpg"
                className="inline-flex items-center gap-1 rounded-full border-2 border-[#17143A] bg-white px-3 py-1.5 text-[11px] font-extrabold text-[#17143A] hover:bg-[#BFFF0A]"
              >
                Light JPG
              </a>
              <a
                href="/brand/zingai-wordmark-dark.svg"
                download="zingai-wordmark-dark.svg"
                className="inline-flex items-center gap-1 rounded-full border border-[#17143A]/40 bg-white px-2.5 py-1.5 text-[10px] font-extrabold text-[#17143A] hover:bg-[#C9C4FF]"
              >
                Dark SVG
              </a>
              <a
                href="/brand/zingai-wordmark-light.svg"
                download="zingai-wordmark-light.svg"
                className="inline-flex items-center gap-1 rounded-full border border-[#17143A]/40 bg-white px-2.5 py-1.5 text-[10px] font-extrabold text-[#17143A] hover:bg-[#C9C4FF]"
              >
                Light SVG
              </a>
              <a
                href="/brand/zingai-logo-animated.svg"
                download="zingai-logo-animated.svg"
                className="inline-flex items-center gap-1 rounded-full border-2 border-[#17143A] bg-[#FF7BCA] px-3 py-1.5 text-[11px] font-extrabold text-[#17143A] hover:bg-[#ff96d5]"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Motion SVG
              </a>
            </div>
          </div>
        </div>

        {/* Right: Live 1080x1080 Motion Graphics Intro Player + MP4 Export */}
        <div className="lg:col-span-5 rounded-2xl border-2 border-[#17143A] bg-[#131126] p-4 text-white space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#BFFF0A] inline-flex items-center gap-1.5">
              <Film className="w-4 h-4" />
              1080×1080 Motion Intro
            </span>
            <span className="text-[10px] font-bold text-white/70">3.5s • 30fps MP4</span>
          </div>

          <div className="w-full max-w-[300px] mx-auto aspect-square rounded-2xl overflow-hidden border-2 border-[#BFFF0A]/70 shadow-[4px_4px_0px_#5546FF]">
            <Player
              component={ZingLogoMotionComposition as unknown as React.FC<Record<string, unknown>>}
              inputProps={{ variant: motionVariant, subtitle: 'AI REELS STUDIO' }}
              durationInFrames={105}
              compositionWidth={1080}
              compositionHeight={1080}
              fps={30}
              controls
              loop
              autoPlay
              style={{ width: '100%', height: '100%' }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              disabled={logoStatus === 'rendering'}
              onClick={handleRenderLogoMp4}
              className="inline-flex items-center gap-2 rounded-full border-2 border-[#17143A] bg-[#BFFF0A] px-4 py-2 text-xs font-black text-[#17143A] hover:bg-white disabled:opacity-50 cursor-pointer"
            >
              {logoStatus === 'rendering' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Film className="w-4 h-4" />
              )}
              {logoStatus === 'rendering' ? `Rendering (${logoProgress}%)` : 'Export Animated Logo MP4'}
            </button>

            <a
              href="/brand/zingai-logo-motion.mp4"
              download="zingai-logo-motion.mp4"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-white/10 px-3.5 py-2 text-[11px] font-bold text-white hover:bg-white/20"
            >
              <Download className="w-3.5 h-3.5 text-[#BFFF0A]" />
              Prebuilt MP4
            </a>
          </div>

          {logoStatus === 'done' && logoMp4Url && (
            <div className="rounded-xl bg-[#BFFF0A] p-2.5 text-center">
              <a
                href={apiUrl(logoMp4Url)}
                download={`zingai-logo-${motionVariant}.mp4`}
                className="inline-flex items-center gap-1.5 text-xs font-black text-[#17143A] underline"
              >
                <Download className="w-4 h-4" />
                Download Custom Rendered Logo MP4
              </a>
            </div>
          )}

          {logoErr && (
            <p className="text-[11px] font-bold text-[#FF7BCA] text-center">{logoErr}</p>
          )}
        </div>
      </div>
    </section>
  );
};
