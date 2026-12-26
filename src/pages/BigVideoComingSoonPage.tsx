import { CheckCircle2, Clock, Cpu, Film, Loader2, Scissors } from 'lucide-react';
import React, { useState } from 'react';
import { VarenButton, VarenTickerBand } from '../components/VarenMotifs';
import { useAuth } from '../context/AuthContext';
import { joinBigVideoWaitlist } from '../lib/saasService';
import { SaasRoute } from './LandingPage';

interface BigVideoComingSoonPageProps {
  onNavigate: (route: SaasRoute) => void;
}

export const BigVideoComingSoonPage: React.FC<BigVideoComingSoonPageProps> = ({ onNavigate }) => {
  const { user } = useAuth();
  const [email, setEmail] = useState(user?.email || '');
  const [useCase, setUseCase] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [joined, setJoined] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleJoinWaitlist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitting(true);
    setErrorMsg(null);
    const res = await joinBigVideoWaitlist(email, useCase, user?.id);
    setSubmitting(false);
    if (res.ok) {
      setJoined(true);
    } else {
      setErrorMsg(res.error || 'Could not join waitlist right now');
    }
  };

  return (
    <div className="flex-1 overflow-y-auto overflow-x-hidden bg-[#F4F2FF] text-[#17143A]">
      <section className="bg-[#5546FF] text-white pt-24 sm:pt-28 pb-12 px-4 sm:px-6 lg:px-8 border-b-2 border-[#17143A]">
        <div className="mx-auto max-w-4xl space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border-2 border-[#17143A] bg-[#BFFF0A] px-3.5 py-1 text-[11px] font-black uppercase tracking-wider text-[#17143A] shadow-[3px_3px_0px_#17143A]">
            <Clock className="h-3.5 w-3.5" /> Coming Soon • v2.0 Pipeline
          </div>

          <h1 className="font-varen-display text-4xl sm:text-6xl uppercase leading-[0.95]">
            BIG VIDEO →{' '}
            <span className="font-editorial-serif italic text-[#FF7BCA] lowercase">auto</span>{' '}
            VIRAL REELS FACTORY
          </h1>

          <p className="text-sm sm:text-base text-white/90 max-w-2xl leading-relaxed font-medium">
            Drop an entire folder of long talking-head footage, podcasts, or tutorials — AI selects
            the highest-retention hooks, removes filler silences, auto-styles captions &amp; batch
            renders 5 to 20 ready-to-post 9:16 Reels.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
            {[
              {
                icon: Scissors,
                bg: '#BFFF0A',
                title: 'Hook-to-Payoff Auto Cut',
                desc: 'Detects punchy moments & cuts umm/silence pauses.',
              },
              {
                icon: Cpu,
                bg: '#7FE3FF',
                title: 'Folder Batch Mode',
                desc: 'Turn 1 hour of raw shoots into a full week of Reels.',
              },
              {
                icon: Film,
                bg: '#FF7BCA',
                title: '100% Local Processing',
                desc: 'Reads local camera folders without cloud upload waits.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  style={{ backgroundColor: item.bg }}
                  className="rounded-2xl border-2 border-[#17143A] p-4 text-[#17143A] shadow-[4px_4px_0px_#17143A] space-y-1.5"
                >
                  <Icon className="h-5 w-5" />
                  <h3 className="font-varen-display text-lg uppercase">{item.title}</h3>
                  <p className="text-xs font-semibold text-[#17143A]/85">{item.desc}</p>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <VarenButton variant="lime" size="md" onClick={() => onNavigate('studio')}>
              Use Live Shorts &amp; Reels Studio Now
            </VarenButton>
            <VarenButton variant="white" size="md" onClick={() => onNavigate('pricing')}>
              See ₹29 / ₹49 / ₹79 Rates
            </VarenButton>
          </div>
        </div>
      </section>

      <VarenTickerBand
        variant="lime"
        items={[
          'SHORTS & REELS STUDIO IS LIVE NOW',
          'BIG VIDEO FOLDER BATCH COMING IN V2.0',
          'PAY PER VIDEO STARTING ₹29',
        ]}
      />

      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-10">
        <div className="rounded-[28px] border-2 border-[#17143A] bg-white p-6 sm:p-8 shadow-[6px_6px_0px_#17143A] space-y-4">
          <h2 className="font-varen-display text-3xl uppercase">
            JOIN BIG VIDEO V2.0 EARLY ACCESS
          </h2>
          <p className="text-xs sm:text-sm font-medium text-[#17143A]/75">
            Get notified the moment bulk folder → multi-Reel batch generation launches.
          </p>

          {joined ? (
            <div className="flex items-center gap-2 rounded-2xl border-2 border-[#17143A] bg-[#BFFF0A] p-4 text-xs sm:text-sm font-extrabold text-[#17143A]">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              <span>You&apos;re on the v2.0 Big Video priority list! Thank you.</span>
            </div>
          ) : (
            <form onSubmit={handleJoinWaitlist} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Your email address"
                className="sm:col-span-5 rounded-full border-2 border-[#17143A] bg-[#F4F2FF] px-4 py-2.5 text-sm font-medium focus:bg-white focus:outline-none"
              />
              <input
                type="text"
                value={useCase}
                onChange={(e) => setUseCase(e.target.value)}
                placeholder="e.g. Podcasts, YouTube, Courses"
                className="sm:col-span-4 rounded-full border-2 border-[#17143A] bg-[#F4F2FF] px-4 py-2.5 text-sm font-medium focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={submitting}
                className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 rounded-full border-2 border-[#17143A] bg-[#BFFF0A] px-4 py-2.5 text-xs font-black text-[#17143A] shadow-[3px_3px_0px_#17143A] hover:bg-[#d2ff4d] cursor-pointer"
              >
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Notify Me
              </button>
            </form>
          )}

          {errorMsg && (
            <p className="text-xs font-bold text-[#FF5A3C]">
              Note: {errorMsg} (Ensure the Supabase waitlist migration SQL has been run.)
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
