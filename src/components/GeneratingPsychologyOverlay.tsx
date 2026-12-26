import { CheckCircle2, Film, Music, Scissors, Sparkles } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { VarenBurstIcon } from './VarenMotifs';

const PSYCHOLOGY_STAGES = [
  {
    icon: Scissors,
    title: '01 • Polishing Your Raw Take First',
    desc: 'Detecting silences, "uhh/ahh" fillers, stammer duplicates & accidental retakes so speech flows smoothly...',
  },
  {
    icon: Sparkles,
    title: '02 • Tailoring Worldwide Creator Style',
    desc: 'Selecting ideal beat rhythm, mixed typography weights & dynamic kinetic caption timing...',
  },
  {
    icon: Film,
    title: '03 • Coding AI Motion & Vector Illustrations',
    desc: 'Crafting bespoke animated SVG illustrations, charts & Split-PiP motion scenes matched to your story...',
  },
  {
    icon: Music,
    title: '04 • Crafting Unique Audio & SFX',
    desc: 'Synthesizing a fresh background soundtrack & clean transition cues exclusively for this video...',
  },
];

export const GeneratingPsychologyOverlay: React.FC = () => {
  const [stageIdx, setStageIdx] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    const t1 = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    const t2 = setInterval(() => setStageIdx((idx) => Math.min(PSYCHOLOGY_STAGES.length - 1, idx + 1)), 3500);
    return () => {
      clearInterval(t1);
      clearInterval(t2);
    };
  }, []);

  const progressPct = Math.min(94, 18 + elapsedSec * 5);

  return (
    <div className="flex-1 flex items-center justify-center p-4">
      <div className="w-full max-w-xl rounded-[30px] border-2 border-[#17143A] bg-[#5546FF] p-6 sm:p-8 text-white shadow-[8px_8px_0px_#BFFF0A] space-y-5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#17143A] bg-[#BFFF0A] px-3 py-1 text-[10px] font-black uppercase text-[#17143A]">
            <VarenBurstIcon className="w-3.5 h-3.5" color="#17143A" spin />
            Crafting Studio Edit • {elapsedSec}s
          </span>
          <span className="font-mono text-xs font-black text-[#BFFF0A]">{progressPct}%</span>
        </div>

        <h3 className="font-varen-display text-3xl sm:text-4xl uppercase leading-none">
          DIRECTING YOUR VIRAL{' '}
          <span className="font-editorial-serif italic text-[#FF7BCA] lowercase">masterpiece</span>
        </h3>

        {/* Progress Bar */}
        <div className="h-3.5 w-full overflow-hidden rounded-full border-2 border-[#17143A] bg-[#17143A]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#BFFF0A] via-[#7FE3FF] to-[#FF7BCA] transition-all duration-700"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Interactive Stage Cards (Labor Illusion Psychology) */}
        <div className="space-y-2.5">
          {PSYCHOLOGY_STAGES.map((st, idx) => {
            const Icon = st.icon;
            const done = idx < stageIdx;
            const active = idx === stageIdx;
            return (
              <div
                key={st.title}
                className={`rounded-2xl border-2 px-4 py-3 transition-all flex items-start gap-3 ${
                  active
                    ? 'border-[#17143A] bg-[#F4F2FF] text-[#17143A] shadow-[3px_3px_0px_#BFFF0A]'
                    : done
                      ? 'border-[#BFFF0A]/40 bg-[#4335E0] text-white/95'
                      : 'border-white/15 bg-[#17143A]/40 text-white/55'
                }`}
              >
                <div
                  className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${
                    active
                      ? 'border-[#17143A] bg-[#BFFF0A] text-[#17143A]'
                      : done
                        ? 'border-[#BFFF0A] bg-[#BFFF0A] text-[#17143A]'
                        : 'border-white/25'
                  }`}
                >
                  {done ? <CheckCircle2 className="h-4 w-4" /> : <Icon className="h-3.5 w-3.5" />}
                </div>
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wide">{st.title}</div>
                  <p className={`text-[11px] mt-0.5 ${active ? 'text-[#17143A]/80 font-medium' : 'opacity-80'}`}>
                    {st.desc}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        <p className="text-[11px] font-bold text-[#BFFF0A] text-center">
          ★ Full interactive preview is 100% free — pay only if you love the result and want 1080p MP4 download!
        </p>
      </div>
    </div>
  );
};
