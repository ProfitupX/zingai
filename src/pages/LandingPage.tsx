import {
  CheckCircle2,
  Clock,
  Code2,
  Film,
  Globe2,
  HardDrive,
  Languages,
  Scissors,
  ShieldCheck,
  Sparkles,
  Wand2,
} from 'lucide-react';
import React, { useState } from 'react';
import {
  VarenBurstIcon,
  VarenButton,
  VarenHeroBlueprintBg,
  VarenScallopBadge,
  VarenSparkle,
  VarenTickerBand,
  VarenWaveDivider,
} from '../components/VarenMotifs';
import { VIDEO_DURATION_TIERS } from '../lib/saasService';
import { MAJOR_LANGUAGE_PRESETS } from '../types/languages';

export type SaasRoute =
  | 'home'
  | 'pricing'
  | 'login'
  | 'signup'
  | 'forgot_password'
  | 'dashboard'
  | 'studio'
  | 'big_video'
  | 'settings'
  | 'promo_maker'
  | 'admin';

interface LandingPageProps {
  isSignedIn: boolean;
  onNavigate: (route: SaasRoute) => void;
}

const PROCESS_CARDS = [
  {
    num: '01',
    bg: '#BFFF0A',
    ink: '#17143A',
    tag: 'Raw Cleaner',
    title: 'CUT SILENCES, STUTTERS & RETAKES',
    body: 'Upload your raw camera take (up to 60s). AI removes "uhh/umm" fillers, repeated words & retakes FIRST so speech sounds tight & fluent.',
    icon: Scissors,
  },
  {
    num: '02',
    bg: '#FF7BCA',
    ink: '#17143A',
    tag: 'Global Styles',
    title: 'WORLDWIDE AUTO EDITING STYLES',
    body: 'No manual template hunting. AI chooses the best global creator pace — US Bold Punch, UK Split Editorial, Luxury Cinema, or Desi Mass.',
    icon: Wand2,
  },
  {
    num: '03',
    bg: '#7FE3FF',
    ink: '#17143A',
    tag: 'Vector Motion',
    title: 'AI SVG ILLUSTRATIONS & FX',
    body: 'Gemini AI codes bespoke animated vector illustrations, glowing charts & Split-PiP motion scenes matched to every spoken line.',
    icon: Code2,
  },
  {
    num: '04',
    bg: '#17143A',
    ink: '#FFFFFF',
    accent: '#BFFF0A',
    tag: 'Romanized AI',
    title: 'TANGLISH TO WORLD SCRIPTS',
    body: 'Auto Romanized captions written the natural way audiences read: Tanglish, Hinglish, Teluglish, Manglish, Kanglish, Arabizi & more.',
    icon: Languages,
  },
  {
    num: '05',
    bg: '#FFD426',
    ink: '#17143A',
    tag: 'Unique Audio',
    title: 'UNIQUE BGM & SFX PER VIDEO',
    body: 'Every uploaded video gets its own topic-matched background soundtrack and clean transition sound effects (or upload your own song).',
    icon: Sparkles,
  },
  {
    num: '06',
    bg: '#FFFFFF',
    ink: '#17143A',
    tag: 'Preview First',
    title: 'PREVIEW FREE • UPI PAY TO EXPORT',
    body: 'Watch your full edited Reel free inside Studio. Unlock 1080×1920 MP4 download via direct UPI QR / Mobile App or Creator Wallet.',
    icon: HardDrive,
  },
];

const DEMO_LANG_LINES: Record<string, { top: string; highlight: string; tail: string }> = {
  Tanglish: { top: 'UNGA BRAND', highlight: 'virally grow', tail: 'PANNA READY AH?' },
  Hinglish: { top: 'AAJ KA', highlight: 'secret hook', tail: 'MISS MAT KARNA!' },
  Teluglish: { top: 'MEE CONTENT', highlight: 'super fast', tail: 'EDIT CHEDDAM!' },
  Manglish: { top: 'EE REEL', highlight: 'next level', tail: 'AAKI MAATAM!' },
  English: { top: 'CLONE ANY', highlight: 'creator vibe', tail: 'IN SECONDS!' },
};

export const LandingPage: React.FC<LandingPageProps> = ({ isSignedIn, onNavigate }) => {
  const [activeLang, setActiveLang] = useState<string>('Tanglish');
  const [currency, setCurrency] = useState<'INR' | 'USD'>(() => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
      return tz.includes('Calcutta') || tz.includes('Kolkata') || tz.includes('Asia/') ? 'INR' : 'USD';
    } catch {
      return 'INR';
    }
  });

  const sampleLine = DEMO_LANG_LINES[activeLang] || DEMO_LANG_LINES.Tanglish;

  return (
    <div className="flex-1 overflow-y-auto overflow-x-hidden bg-[#F4F2FF] text-[#17143A]">
      {/* ================= HERO SECTION (#5546FF ELECTRIC VIOLET) ================= */}
      <section className="relative bg-[#5546FF] text-white pt-24 sm:pt-28 pb-12 sm:pb-16 overflow-hidden">
        <VarenHeroBlueprintBg />

        <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
          {/* Left Hero Copy */}
          <div className="lg:col-span-7 space-y-6 text-center lg:text-left">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-[#4335E0] px-3.5 py-1.5 text-[11px] sm:text-xs font-bold uppercase tracking-wider text-white shadow-sm">
              <VarenBurstIcon className="w-3.5 h-3.5" color="#BFFF0A" spin />
              <span>Pay Per Video • ₹29 / 30s • Zero Subscriptions</span>
            </div>

            <h1 className="font-varen-display text-5xl sm:text-6xl lg:text-[76px] leading-[0.94] tracking-normal uppercase">
              RAW FOOTAGE TO{' '}
              <span className="inline-block rounded-2xl border-2 border-[#17143A] bg-[#BFFF0A] px-3 py-0.5 text-[#17143A] -rotate-2 shadow-[4px_4px_0px_#17143A]">
                VIRAL REEL
              </span>
              <br />
              AUTO EDIT &amp;{' '}
              <span className="font-editorial-serif italic font-bold lowercase text-[#FF7BCA] tracking-tight">
                romanized
              </span>{' '}
              CAPTIONS
            </h1>

            <p className="mx-auto lg:mx-0 max-w-xl text-sm sm:text-base text-white/90 font-medium leading-relaxed">
              Upload up to 60s raw footage. AI automatically removes{' '}
              <strong className="text-[#BFFF0A]">stutters, repeated words &amp; pauses</strong>,
              applies <strong className="text-[#7FE3FF]">worldwide creator editing styles</strong>,
              adds real B-roll visuals + unique BGM &amp; SFX, and lets you preview free — pay only{' '}
              <strong className="text-[#BFFF0A]">₹29</strong> to download!
            </p>

            {/* Primary CTA Buttons */}
            <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3.5 pt-1">
              <VarenButton
                variant="lime"
                size="lg"
                onClick={() => onNavigate(isSignedIn ? 'studio' : 'signup')}
                className="w-full sm:w-auto"
              >
                {isSignedIn ? 'Open Shorts Studio' : 'Sign Up & Preview Free'}
              </VarenButton>

              <VarenButton
                variant="white"
                size="lg"
                onClick={() => onNavigate('pricing')}
                className="w-full sm:w-auto"
              >
                See ₹29 / ₹49 / ₹79 Rates
              </VarenButton>
            </div>

            {/* Trust Micro Row */}
            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-5 gap-y-2 pt-2 text-xs font-semibold text-white/85">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#BFFF0A]" /> Worldwide Auto Styles
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#BFFF0A]" /> Removes Pauses &amp; Retakes First
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#7FE3FF]" /> Preview Free • Pay UPI on Download
              </span>
            </div>
          </div>

          {/* Right Hero Interactive Showcase Card */}
          <div className="lg:col-span-5 relative flex justify-center">
            {/* Floating Scallop Price Stamp */}
            <div className="absolute -top-5 -right-2 sm:right-4 z-20 animate-varen-float">
              <VarenScallopBadge
                label="₹29"
                sublabel="UP TO 30S"
                bgColor="#BFFF0A"
                textColor="#17143A"
                className="w-20 h-20 sm:w-24 sm:h-24"
              />
            </div>

            {/* Floating Pink Sparkle */}
            <VarenSparkle
              className="hidden sm:block absolute -bottom-5 -left-4 z-20 w-11 h-11"
              color="#FF7BCA"
              strokeColor="#17143A"
              strokeWidth={6}
            />

            {/* Mock 9:16 Studio Blueprint Card */}
            <div className="w-full max-w-[360px] rounded-[30px] border-2 border-[#17143A] bg-[#17143A] p-4 shadow-[8px_8px_0px_#BFFF0A] text-white space-y-3.5">
              <div className="flex items-center justify-between text-[11px] font-bold">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#4335E0] px-2.5 py-1 text-white border border-white/20">
                  <Film className="w-3 h-3 text-[#BFFF0A]" /> 1080×1920 Studio
                </span>
                <span className="rounded-full bg-[#FF7BCA] px-2.5 py-1 text-[#17143A] font-extrabold">
                  Style DNA Active
                </span>
              </div>

              {/* Simulated Vertical Canvas */}
              <div className="relative rounded-2xl border-2 border-white/15 bg-gradient-to-br from-[#231E5C] via-[#4335E0] to-[#17143A] p-4 aspect-[4/4.3] flex flex-col justify-between overflow-hidden">
                {/* Top AI Motion Graphic Pop */}
                <div className="flex items-center justify-between gap-2">
                  <div className="rounded-xl border border-[#17143A] bg-[#7FE3FF] px-2.5 py-1.5 text-[#17143A] shadow-[2px_2px_0px_#17143A]">
                    <span className="block text-[9px] font-extrabold uppercase tracking-wider">
                      AI Motion Beat
                    </span>
                    <span className="font-varen-display text-sm leading-none">+148% WATCH</span>
                  </div>
                  <span className="rounded-lg bg-black/55 px-2 py-1 text-[10px] font-mono text-[#BFFF0A]">
                    00:14 / 00:30
                  </span>
                </div>

                {/* Custom SVG Waveform & Talking-Head Vector Illustration */}
                <svg viewBox="0 0 280 90" fill="none" className="w-full h-20 opacity-90">
                  <rect x="6" y="34" width="8" height="24" rx="4" fill="#BFFF0A" />
                  <rect x="20" y="18" width="8" height="56" rx="4" fill="#7FE3FF" />
                  <rect x="34" y="26" width="8" height="40" rx="4" fill="#FF7BCA" />
                  <rect x="48" y="12" width="8" height="68" rx="4" fill="#BFFF0A" />
                  <rect x="62" y="28" width="8" height="34" rx="4" fill="#FFFFFF" />
                  <rect x="76" y="16" width="8" height="60" rx="4" fill="#FFD426" />
                  <rect x="90" y="24" width="8" height="44" rx="4" fill="#BFFF0A" />
                  <path
                    d="M114 45 H268"
                    stroke="#FFFFFF"
                    strokeOpacity="0.25"
                    strokeDasharray="4 4"
                    strokeWidth="2"
                  />
                  <rect
                    x="120"
                    y="24"
                    width="58"
                    height="40"
                    rx="10"
                    fill="#FF5A3C"
                    stroke="#17143A"
                    strokeWidth="2.5"
                  />
                  <text
                    x="149"
                    y="49"
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize="11"
                    fontWeight="800"
                  >
                    AUTO CUT
                  </text>
                  <rect
                    x="188"
                    y="18"
                    width="80"
                    height="52"
                    rx="10"
                    fill="#BFFF0A"
                    stroke="#17143A"
                    strokeWidth="2.5"
                  />
                  <text
                    x="228"
                    y="42"
                    textAnchor="middle"
                    fill="#17143A"
                    fontSize="10"
                    fontWeight="900"
                  >
                    SVG MOTION
                  </text>
                  <text
                    x="228"
                    y="56"
                    textAnchor="middle"
                    fill="#4335E0"
                    fontSize="9"
                    fontWeight="800"
                  >
                    + SFX BEAT
                  </text>
                </svg>

                {/* Live Interactive Romanized Mixed Caption Sample */}
                <div className="rounded-xl bg-black/55 backdrop-blur-sm p-3 border border-white/20 text-center space-y-1">
                  <p className="font-display-tight text-sm sm:text-base text-white leading-tight uppercase">
                    {sampleLine.top}{' '}
                    <span className="font-editorial-serif italic font-bold lowercase text-[#BFFF0A] px-1">
                      {sampleLine.highlight}
                    </span>{' '}
                    <span className="inline-block rounded bg-[#FF5A3C] px-1.5 py-0.5 text-white text-xs">
                      {sampleLine.tail}
                    </span>
                  </p>
                </div>
              </div>

              {/* Interactive Language Pill Switcher inside Card */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-bold text-white/70 uppercase tracking-wider">
                  <span>Tap to preview Romanized caption:</span>
                  <span className="text-[#BFFF0A]">30+ Scripts</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {Object.keys(DEMO_LANG_LINES).map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => setActiveLang(lang)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                        activeLang === lang
                          ? 'bg-[#BFFF0A] text-[#17143A]'
                          : 'bg-white/10 text-white hover:bg-white/20'
                      }`}
                    >
                      {lang}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Curved Wave Transition: Electric Violet -> Lavender Cream */}
      <VarenWaveDivider fill="#F4F2FF" bg="#5546FF" />

      {/* Acid Lime Marquee Ticker Band */}
      <VarenTickerBand
        variant="lime"
        items={[
          'REFERENCE VIDEO STYLE CLONING',
          'AUTO JUMP-CUTS + SILENCE TRIM',
          'STAGE-2 AI MOTION GRAPHICS',
          'TANGLISH & GLOBAL ROMANIZED CAPTIONS',
          '₹29 UP TO 30S • ₹49 (30-45S) • ₹79 (45-60S)',
          '100% LOCAL LAPTOP & MOBILE STORAGE',
        ]}
      />

      {/* ================= 3 CORE PILLARS / WORKFLOW GRID ================= */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-14 sm:py-20 space-y-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#17143A] bg-[#C9C4FF] px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#17143A]">
              ★ Complete Reels Pipeline
            </span>
            <h2 className="font-varen-display text-4xl sm:text-5xl lg:text-6xl leading-[0.95] text-[#17143A]">
              EVERYTHING CREATORS{' '}
              <span className="font-editorial-serif italic font-bold lowercase text-[#5546FF]">
                actually
              </span>{' '}
              NEED IN ONE STUDIO
            </h2>
          </div>
          <p className="text-sm text-[#17143A]/75 max-w-sm font-medium">
            Built for regional and global short-form creators who want high-retention studio edits in
            minutes, not hours.
          </p>
        </div>

        {/* 6 Color-Blocked VAREN Bento Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
          {PROCESS_CARDS.map((card) => {
            const Icon = card.icon;
            const isDark = card.bg === '#17143A';
            return (
              <div
                key={card.num}
                style={{ backgroundColor: card.bg, color: card.ink }}
                className="group relative rounded-[26px] border-2 border-[#17143A] p-6 shadow-[5px_5px_0px_#17143A] transition-transform hover:-translate-y-1 flex flex-col justify-between gap-5"
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`rounded-full border border-current px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-wider ${
                      isDark ? 'bg-white/10 text-[#BFFF0A] border-[#BFFF0A]' : 'bg-white/75 text-[#17143A]'
                    }`}
                  >
                    {card.tag}
                  </span>
                  <span className="font-varen-display text-2xl opacity-45">{card.num}</span>
                </div>

                <div className="space-y-2.5">
                  <div
                    className={`inline-flex h-11 w-11 items-center justify-center rounded-2xl border-2 border-[#17143A] ${
                      isDark ? 'bg-[#BFFF0A] text-[#17143A]' : 'bg-white text-[#17143A]'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="font-varen-display text-2xl leading-tight">{card.title}</h3>
                  <p className={`text-sm leading-relaxed ${isDark ? 'text-white/80' : 'text-[#17143A]/85'}`}>
                    {card.body}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ================= ROMANIZED LANGUAGE & PRIVACY SHOWCASE ================= */}
      <section className="bg-[#C9C4FF] border-y-2 border-[#17143A] py-14 sm:py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-5">
            <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#17143A] bg-white px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider">
              <Globe2 className="w-3.5 h-3.5 text-[#5546FF]" /> Auto Romanized Script Engine
            </span>
            <h2 className="font-varen-display text-4xl sm:text-5xl leading-[0.95]">
              NATIVE VOICE TO{' '}
              <span className="inline-block rounded-xl border-2 border-[#17143A] bg-[#BFFF0A] px-2.5 py-0.5">
                TANGLISH &amp; ENGLISH-SCRIPT
              </span>{' '}
              CAPTIONS
            </h2>
            <p className="text-sm sm:text-base text-[#17143A]/85 max-w-xl leading-relaxed font-medium">
              Audiences scroll fast and read Romanized phrasing effortlessly. Speak naturally in
              Tamil, Hindi, Telugu, Malayalam, Kannada, Arabic or French — AI generates synced Latin
              captions word-for-word.
            </p>
            <div className="flex flex-wrap gap-2">
              {MAJOR_LANGUAGE_PRESETS.map((lang) => (
                <span
                  key={lang.id}
                  className="rounded-full border-2 border-[#17143A] bg-white px-3.5 py-1.5 text-xs font-extrabold shadow-[2px_2px_0px_#17143A]"
                >
                  {lang.label} <span className="text-[#5546FF]">({lang.nativeRegion})</span>
                </span>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 rounded-[28px] border-2 border-[#17143A] bg-[#17143A] p-6 sm:p-7 text-white shadow-[7px_7px_0px_#5546FF] space-y-4">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-2xl bg-[#BFFF0A] text-[#17143A] flex items-center justify-center border-2 border-[#17143A]">
                <HardDrive className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-varen-display text-xl tracking-wide text-[#BFFF0A]">
                  LOCAL STORAGE GUARANTEE
                </h3>
                <p className="text-xs text-white/75">Built for mobile &amp; laptop creators</p>
              </div>
            </div>
            <ul className="space-y-2.5 text-xs sm:text-sm text-white/90">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#BFFF0A] shrink-0 mt-0.5" />
                <span>Raw video files stay in your own browser IndexedDB &amp; local disk.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#BFFF0A] shrink-0 mt-0.5" />
                <span>Supabase only stores lightweight Style DNA JSON, wallet balance &amp; Reel logs.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#BFFF0A] shrink-0 mt-0.5" />
                <span>Zero per-GB cloud fees — keeping video cost as low as ₹29!</span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* ================= PAY-PER-VIDEO PRICING SECTION ================= */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-14 sm:py-20 space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#17143A] bg-[#FFD426] px-3 py-1 text-[11px] font-extrabold uppercase">
              ⚡ No Monthly Subscriptions
            </span>
            <h2 className="font-varen-display text-4xl sm:text-5xl leading-none">
              SIMPLE PAY-PER-VIDEO PRICING
            </h2>
            <p className="text-sm text-[#17143A]/75 font-medium">
              Pay purely based on your Reel duration. Start with ₹58 welcome balance free!
            </p>
          </div>

          <div className="inline-flex self-start rounded-full border-2 border-[#17143A] bg-white p-1 shadow-[3px_3px_0px_#17143A]">
            <button
              type="button"
              onClick={() => setCurrency('INR')}
              className={`rounded-full px-4 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                currency === 'INR' ? 'bg-[#17143A] text-[#BFFF0A]' : 'text-[#17143A]'
              }`}
            >
              🇮🇳 India (₹ INR)
            </button>
            <button
              type="button"
              onClick={() => setCurrency('USD')}
              className={`rounded-full px-4 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                currency === 'USD' ? 'bg-[#17143A] text-[#BFFF0A]' : 'text-[#17143A]'
              }`}
            >
              🌍 Global ($ USD)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {VIDEO_DURATION_TIERS.map((tier) => (
            <div
              key={tier.id}
              style={{ backgroundColor: tier.cardBg }}
              className="rounded-[28px] border-2 border-[#17143A] p-6 sm:p-7 shadow-[6px_6px_0px_#17143A] flex flex-col justify-between gap-6"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full border-2 border-[#17143A] bg-white px-3 py-0.5 text-[11px] font-extrabold uppercase">
                    {tier.rangeLabel}
                  </span>
                  <span className="rounded-full bg-[#17143A] px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-[#BFFF0A]">
                    {tier.badge}
                  </span>
                </div>

                <div>
                  <h3 className="font-varen-display text-2xl">{tier.name}</h3>
                  <p className="text-xs font-medium text-[#17143A]/80 mt-1">{tier.tagline}</p>
                </div>

                <div className="pt-1 flex items-baseline gap-2">
                  <span className="font-varen-display text-5xl">
                    {currency === 'INR' ? `₹${tier.priceInr}` : `$${tier.priceUsd.toFixed(2)}`}
                  </span>
                  <span className="text-xs font-bold uppercase text-[#17143A]/70">
                    / exported video
                  </span>
                </div>

                <ul className="space-y-2 border-t-2 border-[#17143A]/15 pt-4 text-xs font-semibold">
                  {tier.features.slice(0, 4).map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#4335E0]" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <VarenButton
                variant={tier.highlighted ? 'dark' : 'white'}
                size="md"
                onClick={() => onNavigate('pricing')}
                className="w-full"
              >
                Calculate &amp; Start Editing
              </VarenButton>
            </div>
          ))}
        </div>
      </section>

      {/* ================= BIG VIDEO -> AUTO REELS (COMING SOON) ================= */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 pb-14">
        <div className="rounded-[30px] border-2 border-[#17143A] bg-[#5546FF] p-6 sm:p-10 text-white shadow-[7px_7px_0px_#17143A] flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#17143A] bg-[#BFFF0A] px-3 py-1 text-[11px] font-black uppercase text-[#17143A]">
              <Clock className="w-3.5 h-3.5" /> Coming Soon • v2.0 Pipeline
            </span>
            <h3 className="font-varen-display text-3xl sm:text-4xl uppercase leading-none">
              Big Video Folders → Auto Viral Reels Factory
            </h3>
            <p className="text-sm text-white/85 font-medium leading-relaxed">
              Have 1-hour podcasts or raw client shoot folders? Soon you can batch-generate 10+
              auto-trimmed vertical Reels in one click. Right now, our Shorts &amp; Reels Studio is
              live and razor-fast!
            </p>
          </div>
          <VarenButton
            variant="pink"
            size="lg"
            onClick={() => onNavigate('big_video')}
            className="w-full lg:w-auto shrink-0"
          >
            Join v2.0 Waitlist
          </VarenButton>
        </div>
      </section>

      {/* ================= VAREN PERIWINKLE FOOTER ================= */}
      <VarenWaveDivider fill="#C9C4FF" bg="#F4F2FF" />
      <footer className="bg-[#C9C4FF] text-[#17143A] px-4 sm:px-6 lg:px-8 pt-6 pb-10">
        <div className="mx-auto max-w-6xl space-y-8">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b-2 border-[#17143A]/20 pb-6">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#4335E0]">
                Upload ≤60s Raw Footage &amp; Preview Your Edited Reel Free
              </p>
              <h3 className="font-varen-display text-3xl sm:text-4xl">
                FREE PREVIEW • PAY ₹29 ONLY TO DOWNLOAD MP4
              </h3>
            </div>
            <VarenButton
              variant="lime"
              size="lg"
              onClick={() => onNavigate(isSignedIn ? 'studio' : 'signup')}
              className="w-full sm:w-auto"
            >
              {isSignedIn ? 'Launch Shorts Studio' : 'Create Free Account'}
            </VarenButton>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 text-xs font-bold">
            <div className="flex flex-wrap gap-5">
              <button type="button" onClick={() => onNavigate('studio')} className="hover:underline cursor-pointer">
                Shorts Studio
              </button>
              <button type="button" onClick={() => onNavigate('pricing')} className="hover:underline cursor-pointer">
                Pay-Per-Video Pricing
              </button>
              <button type="button" onClick={() => onNavigate('big_video')} className="hover:underline cursor-pointer">
                Big Video (Soon)
              </button>
              <button type="button" onClick={() => onNavigate('login')} className="hover:underline cursor-pointer">
                Creator Sign In
              </button>
            </div>
            <span className="text-[#17143A]/75">
              Local-First Media Storage • Powered by Gemini + Remotion + Supabase
            </span>
          </div>

          {/* Oversized VAREN Signature Wordmark */}
          <div className="overflow-hidden pt-2 text-center select-none">
            <span className="font-varen-display block text-[15vw] sm:text-[13vw] lg:text-[148px] leading-[0.82] tracking-tight text-[#5546FF]">
              ZINGAI
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
};
