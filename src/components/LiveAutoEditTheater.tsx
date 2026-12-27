import { CheckCircle2, Film, Music, Scissors, Sparkles, Volume2, Wand2 } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { ReelProject } from '../types/timeline';
import { VarenBurstIcon } from './VarenMotifs';

interface LiveAutoEditTheaterProps {
  /** Present when replaying an existing project live ("Watch AI Edit"), null during initial upload analysis */
  replayProject?: ReelProject | null;
  activePresetName?: string;
  onFinishReplay?: () => void;
}

const ASSEMBLY_STEPS = [
  {
    key: 'clean',
    icon: Scissors,
    title: '01 • Scanning Waveform & Cutting Dead Pauses',
    desc: 'Razor-trimming silence gaps, "uhh/umm" fillers & repeated takes cleanly...',
    v1Count: 2,
    t1Count: 0,
    v2Count: 0,
    audioReady: false,
  },
  {
    key: 'cuts',
    icon: Film,
    title: '02 • Slicing Multi-Cut Pacing & Camera Angles',
    desc: 'Placing rhythm jump-cuts, subtle zoom punch-ins & angle tilts on Video Track V1...',
    v1Count: 5,
    t1Count: 2,
    v2Count: 0,
    audioReady: false,
  },
  {
    key: 'captions',
    icon: Sparkles,
    title: '03 • Syncing Mixed Typography Captions',
    desc: 'Locking Romanized words to speech onset onto Caption Track T1 with multi-weight styling...',
    v1Count: 6,
    t1Count: 7,
    v2Count: 1,
    audioReady: false,
  },
  {
    key: 'motion',
    icon: Wand2,
    title: '04 • Dropping Red-Grid Motion & Pixabay 3D/Vectors',
    desc: 'Assembling custom vector graphics, Pixabay 3D illustrations & B-roll onto Overlay Track V2...',
    v1Count: 6,
    t1Count: 8,
    v2Count: 3,
    audioReady: false,
  },
  {
    key: 'audio',
    icon: Music,
    title: '05 • Mixing Transitions, Beat SFX & Soundtrack',
    desc: 'Snapping open-source whoosh/pop SFX & background audio waves onto Tracks A1 & A2...',
    v1Count: 6,
    t1Count: 8,
    v2Count: 3,
    audioReady: true,
  },
];

export const LiveAutoEditTheater: React.FC<LiveAutoEditTheaterProps> = ({
  replayProject,
  activePresetName = 'Studio Editorial AI',
  onFinishReplay,
}) => {
  const [stepIdx, setStepIdx] = useState(0);
  const [scanPct, setScanPct] = useState(6);

  useEffect(() => {
    const intervalMs = replayProject ? 850 : 2100;
    const tSteps = setInterval(() => {
      setStepIdx((prev) => {
        if (prev < ASSEMBLY_STEPS.length - 1) return prev + 1;
        return prev;
      });
    }, intervalMs);

    const tScan = setInterval(() => {
      setScanPct((p) => (p >= 96 ? (replayProject ? 96 : 18) : p + 3));
    }, replayProject ? 110 : 180);

    let finishTimer: number | undefined;
    if (replayProject && onFinishReplay) {
      finishTimer = window.setTimeout(() => {
        onFinishReplay();
      }, 4800);
    }

    return () => {
      clearInterval(tSteps);
      clearInterval(tScan);
      if (finishTimer) clearTimeout(finishTimer);
    };
  }, [replayProject, onFinishReplay]);

  const current = ASSEMBLY_STEPS[stepIdx];
  const progressPct = Math.min(98, 16 + stepIdx * 20);
  const totalV1 = replayProject ? replayProject.segments.length : 6;
  const visibleV1 = Math.min(totalV1, Math.max(1, current.v1Count));

  return (
    <div className="flex-1 flex items-center justify-center p-3 sm:p-5">
      <div className="w-full max-w-4xl rounded-[28px] border-2 border-[#17143A] bg-[#141229] p-4 sm:p-6 text-white shadow-[8px_8px_0px_#5546FF] space-y-4">
        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#17143A] bg-[#BFFF0A] px-3 py-1 text-[10px] font-black uppercase text-[#17143A]">
              <VarenBurstIcon className="w-3.5 h-3.5" color="#17143A" spin />
              Live AI NLE Auto-Editor • {activePresetName}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-black text-[#BFFF0A]">{progressPct}%</span>
            {replayProject && onFinishReplay && (
              <button
                type="button"
                onClick={onFinishReplay}
                className="rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[10px] font-bold text-white hover:bg-white hover:text-[#17143A] cursor-pointer"
              >
                Open Editor Now →
              </button>
            )}
          </div>
        </div>

        {/* Split Live Monitor + Step Status */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          {/* Simulated Live 9:16 Director Monitor */}
          <div className="md:col-span-4 flex justify-center">
            <div className="relative w-44 aspect-[9/16] rounded-[22px] border-2 border-[#BFFF0A]/70 bg-gradient-to-br from-[#231E5C] via-[#17143A] to-[#0D0B1D] overflow-hidden p-3 flex flex-col justify-between shadow-[0_0_24px_rgba(85,70,255,0.4)]">
              {/* Top HUD */}
              <div className="flex items-center justify-between text-[8px] font-mono text-[#7FE3FF]">
                <span className="rounded bg-black/50 px-1.5 py-0.5 border border-[#7FE3FF]/30">
                  REC • 1080p
                </span>
                <span className="rounded bg-[#D90429] px-1.5 py-0.5 text-white font-black">
                  ZOOM 1.08×
                </span>
              </div>

              {/* Animated Red Grid / Vector Card Appearance in Phase >= 3 */}
              <div
                className={`rounded-xl border p-2 transition-all duration-500 ${
                  stepIdx >= 3
                    ? 'border-[#D90429] bg-[#F3F2EE] text-[#121114] scale-100 opacity-100'
                    : 'border-white/15 bg-white/5 text-white/60 scale-95 opacity-60'
                }`}
              >
                <div className="text-[7px] font-black uppercase tracking-wider text-[#D90429]">
                  {stepIdx >= 3 ? '✦ MOTION SCENE ACTIVE' : 'ANALYZING CUTS...'}
                </div>
                <div className="mt-1 font-varen-display text-xs leading-tight">
                  {replayProject?.segments.find((s) => s.type === 'motion_highlight')?.runtimeMotion
                    ?.headline || 'REAL-TIME AI EDIT'}
                </div>
                {/* Animated Waveform / Bars */}
                <div className="mt-1.5 flex items-end gap-1 h-6">
                  {[35, 65, 92, 55, 80].map((pct, bi) => (
                    <div
                      key={bi}
                      style={{ height: `${stepIdx >= 3 ? pct : 20}%` }}
                      className="flex-1 rounded-t bg-[#5546FF] transition-all duration-500"
                    />
                  ))}
                </div>
              </div>

              {/* Live Popping Mixed Caption Simulation */}
              <div className="space-y-1 text-center">
                {stepIdx >= 2 ? (
                  <div className="inline-flex flex-wrap items-center justify-center gap-1 text-[10px]">
                    <span className="rounded bg-[#D90429] px-1.5 py-0.5 font-black text-white">
                      LIVE
                    </span>
                    <span className="font-editorial-serif italic font-bold text-[#BFFF0A]">
                      auto
                    </span>
                    <span className="font-black text-white">CAPTIONS</span>
                  </div>
                ) : (
                  <div className="text-[9px] font-mono text-white/50">Syncing voice onset...</div>
                )}
              </div>
            </div>
          </div>

          {/* Right: Step-by-Step Telemetry Cards */}
          <div className="md:col-span-8 space-y-2">
            {ASSEMBLY_STEPS.map((st, idx) => {
              const Icon = st.icon;
              const done = idx < stepIdx;
              const active = idx === stepIdx;
              return (
                <div
                  key={st.key}
                  className={`rounded-xl border px-3.5 py-2.5 flex items-start gap-3 transition-all ${
                    active
                      ? 'border-[#BFFF0A] bg-[#5546FF]/35 text-white shadow-[0_0_14px_rgba(191,255,10,0.2)]'
                      : done
                        ? 'border-emerald-400/40 bg-emerald-500/10 text-white/90'
                        : 'border-white/10 bg-white/5 text-white/45'
                  }`}
                >
                  <div
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                      active
                        ? 'bg-[#BFFF0A] text-[#17143A]'
                        : done
                          ? 'bg-emerald-400 text-[#17143A]'
                          : 'bg-white/10'
                    }`}
                  >
                    {done ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Icon className="h-3 w-3" />}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-black uppercase tracking-wide">{st.title}</div>
                    <div className="text-[10px] text-white/75 truncate">{st.desc}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Live Animated 4-Track CapCut Assembly Timeline */}
        <div className="rounded-2xl border border-white/15 bg-[#0D0B1D] p-3 space-y-1.5 relative overflow-hidden">
          {/* Scanning Playhead */}
          <div
            style={{ left: `${scanPct}%` }}
            className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-[#BFFF0A] shadow-[0_0_10px_#BFFF0A] z-20 transition-all duration-150"
          />

          <div className="flex items-center gap-2 text-[9px] font-bold">
            <span className="w-16 text-[#FF7BCA] shrink-0">V2 MOTION</span>
            <div className="flex-1 flex gap-1.5 h-5">
              {Array.from({ length: 3 }).map((_, i) => (
                <div
                  key={i}
                  className={`flex-1 rounded px-2 flex items-center text-[8px] font-black transition-all duration-500 ${
                    i < current.v2Count
                      ? 'bg-[#5546FF] text-white border border-[#BFFF0A]/60 translate-y-0 opacity-100'
                      : 'bg-white/5 text-transparent opacity-30'
                  }`}
                >
                  {i < current.v2Count ? (i % 2 === 0 ? 'RED GRID' : '3D VECTOR') : ''}
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 text-[9px] font-bold">
            <span className="w-16 text-[#BFFF0A] shrink-0">V1 CUTS</span>
            <div className="flex-1 flex gap-1 h-6">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className={`flex-1 rounded px-1.5 flex items-center justify-between text-[8px] transition-all duration-300 ${
                    i < visibleV1
                      ? 'bg-[#2B2752] border border-[#7FE3FF]/50 text-white opacity-100'
                      : 'bg-white/5 text-transparent opacity-30'
                  }`}
                >
                  <span>#{i + 1}</span>
                  <Scissors className="h-2.5 w-2.5 text-[#BFFF0A]" />
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 text-[9px] font-bold">
            <span className="w-16 text-[#FFD426] shrink-0">T1 CAPTIONS</span>
            <div className="flex-1 flex gap-1 h-5">
              {Array.from({ length: 8 }).map((_, i) => (
                <div
                  key={i}
                  className={`flex-1 rounded px-1 flex items-center text-[8px] truncate transition-all duration-300 ${
                    i < current.t1Count
                      ? 'bg-[#FFD426]/25 border border-[#FFD426]/60 text-[#FFD426]'
                      : 'bg-white/5 opacity-25'
                  }`}
                >
                  {i < current.t1Count ? 'word' : ''}
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 text-[9px] font-bold">
            <span className="w-16 text-emerald-300 shrink-0">A1 SFX/BGM</span>
            <div
              className={`flex-1 h-4 rounded px-2 flex items-center gap-2 text-[8px] transition-all duration-500 ${
                current.audioReady
                  ? 'bg-emerald-400/25 border border-emerald-400/60 text-emerald-200'
                  : 'bg-white/5 text-white/30'
              }`}
            >
              <Volume2 className="h-2.5 w-2.5" />
              {current.audioReady ? 'SFX Beat Cues + Open-Source BGM Mixed' : 'Preparing audio mix...'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
