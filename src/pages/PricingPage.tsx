import { Calculator, CheckCircle2, Globe2, HardDrive, Sparkles, Wallet } from 'lucide-react';
import React, { useState } from 'react';
import { UpiPaymentModal } from '../components/UpiPaymentModal';
import { VarenButton, VarenScallopBadge, VarenTickerBand } from '../components/VarenMotifs';
import { useAuth } from '../context/AuthContext';
import {
  VIDEO_DURATION_TIERS,
  getVideoPriceQuote,
} from '../lib/saasService';
import { SaasRoute } from './LandingPage';

interface PricingPageProps {
  onNavigate: (route: SaasRoute) => void;
}

export const PricingPage: React.FC<PricingPageProps> = ({ onNavigate }) => {
  const { user, profile } = useAuth();
  const [currency, setCurrency] = useState<'INR' | 'USD'>(() => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
      return tz.includes('Calcutta') || tz.includes('Kolkata') || tz.includes('Asia/') ? 'INR' : 'USD';
    } catch {
      return 'INR';
    }
  });
  const [calcSeconds, setCalcSeconds] = useState<number>(30);
  const [activeTopup, setActiveTopup] = useState<{
    payInr: number;
    creditInr: number;
  } | null>(null);
  const [customTopupInr, setCustomTopupInr] = useState<number>(100);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const quote = getVideoPriceQuote(calcSeconds);

  const handleOpenCustomTopup = () => {
    if (!user || !profile) {
      onNavigate('signup');
      return;
    }
    const safeAmt = Math.max(29, Math.min(25000, Math.round(Number(customTopupInr) || 100)));
    setStatusMsg(null);
    setActiveTopup({
      payInr: safeAmt,
      creditInr: safeAmt,
    });
  };

  return (
    <div className="flex-1 overflow-y-auto overflow-x-hidden bg-[#F4F2FF] text-[#17143A]">
      {/* Header Banner */}
      <section className="bg-[#5546FF] text-white pt-24 sm:pt-28 pb-10 px-4 sm:px-6 lg:px-8 border-b-2 border-[#17143A]">
        <div className="mx-auto max-w-5xl text-center space-y-4">
          <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#17143A] bg-[#BFFF0A] px-3.5 py-1 text-[11px] font-black uppercase text-[#17143A] shadow-[3px_3px_0px_#17143A]">
            <Sparkles className="h-3.5 w-3.5" /> Pay Per Video • No Monthly Subscription
          </span>

          <h1 className="font-varen-display text-4xl sm:text-6xl uppercase leading-[0.95]">
            TRANSPARENT RAW-LENGTH PRICING
          </h1>
          <p className="mx-auto max-w-2xl text-sm sm:text-base text-white/85 font-medium">
            Upload clips up to <strong>60 seconds</strong>, preview your edited Reel <strong>100% free</strong>, and pay via{' '}
            <strong>UPI or Creator Wallet</strong> only when exporting 1080p MP4.
          </p>

          {/* Currency Switcher */}
          <div className="inline-flex rounded-full border-2 border-[#17143A] bg-white p-1 shadow-[4px_4px_0px_#17143A]">
            <button
              type="button"
              onClick={() => setCurrency('INR')}
              className={`rounded-full px-4 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                currency === 'INR' ? 'bg-[#17143A] text-[#BFFF0A]' : 'text-[#17143A]'
              }`}
            >
              🇮🇳 India Pricing (₹ INR)
            </button>
            <button
              type="button"
              onClick={() => setCurrency('USD')}
              className={`rounded-full px-4 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                currency === 'USD' ? 'bg-[#17143A] text-[#BFFF0A]' : 'text-[#17143A]'
              }`}
            >
              🌍 Global Pricing ($ USD)
            </button>
          </div>
        </div>
      </section>

      <VarenTickerBand
        variant="lime"
        items={[
          'UP TO 30 SEC = ₹29 / $0.99',
          '30 TO 45 SEC = ₹49 / $1.49',
          '45 TO 60+ SEC = ₹79 / $2.49',
          'NO MONTHLY COMMITMENT',
        ]}
      />

      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-12">
        {statusMsg && (
          <div className="rounded-2xl border-2 border-[#17143A] bg-[#BFFF0A] px-4 py-3 text-xs sm:text-sm font-extrabold text-[#17143A] text-center shadow-[4px_4px_0px_#17143A]">
            {statusMsg}
          </div>
        )}

        {/* Interactive Video Length Cost Calculator */}
        <div className="rounded-[28px] border-2 border-[#17143A] bg-white p-5 sm:p-7 shadow-[6px_6px_0px_#17143A] grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#5546FF]">
                <Calculator className="w-4 h-4" /> Video Length Estimator
              </span>
              <span className="rounded-full border border-[#17143A] bg-[#C9C4FF] px-3 py-0.5 text-xs font-black">
                {calcSeconds} Seconds
              </span>
            </div>
            <h2 className="font-varen-display text-2xl sm:text-3xl">
              SLIDE YOUR VIDEO LENGTH TO CHECK EXACT COST
            </h2>
            <input
              type="range"
              min={10}
              max={60}
              step={1}
              value={calcSeconds}
              onChange={(e) => setCalcSeconds(Number(e.target.value))}
              className="w-full accent-[#5546FF] cursor-pointer h-2.5"
            />
            <div className="flex justify-between text-[11px] font-bold text-[#17143A]/65">
              <span>10s Short</span>
              <span>30s (₹29 / $0.99)</span>
              <span>45s (₹49 / $1.49)</span>
              <span>60s (₹79 / $2.49)</span>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-2xl border-2 border-[#17143A] bg-[#17143A] p-5 text-white flex items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#BFFF0A]">
                {quote.rangeLabel} • {quote.tierName}
              </span>
              <div className="font-varen-display text-4xl sm:text-5xl text-white">
                {currency === 'INR' ? `₹${quote.priceInr}` : `$${quote.priceUsd.toFixed(2)}`}
              </div>
              <p className="text-[11px] text-white/75">
                {currency === 'INR'
                  ? `Global rate: $${quote.priceUsd.toFixed(2)} USD`
                  : `India rate: ₹${quote.priceInr} INR`}
              </p>
            </div>
            <VarenButton variant="lime" size="sm" onClick={() => onNavigate('studio')}>
              Edit Now
            </VarenButton>
          </div>
        </div>

        {/* 3 Duration Pricing Tiers */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {VIDEO_DURATION_TIERS.map((tier) => {
            const isMatched = quote.tierId === tier.id;
            return (
              <div
                key={tier.id}
                style={{ backgroundColor: tier.cardBg }}
                className={`relative rounded-[28px] border-2 border-[#17143A] p-6 sm:p-7 flex flex-col justify-between gap-6 transition ${
                  isMatched
                    ? 'shadow-[8px_8px_0px_#5546FF] ring-2 ring-[#5546FF] -translate-y-1'
                    : 'shadow-[6px_6px_0px_#17143A]'
                }`}
              >
                {tier.highlighted && (
                  <div className="hidden sm:block absolute -top-5 -right-3">
                    <VarenScallopBadge
                      label="BEST"
                      sublabel="VALUE"
                      bgColor="#5546FF"
                      textColor="#BFFF0A"
                      className="w-16 h-16"
                    />
                  </div>
                )}

                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full border-2 border-[#17143A] bg-white px-3 py-0.5 text-[11px] font-extrabold uppercase">
                      {tier.rangeLabel}
                    </span>
                    <span className="rounded-full bg-[#17143A] px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-[#BFFF0A]">
                      {isMatched ? 'Matched Slider' : tier.badge}
                    </span>
                  </div>

                  <div>
                    <h3 className="font-varen-display text-3xl">{tier.name}</h3>
                    <p className="text-xs sm:text-sm font-medium text-[#17143A]/85 mt-1">
                      {tier.tagline}
                    </p>
                  </div>

                  <div className="flex items-baseline gap-2 pt-1">
                    <span className="font-varen-display text-5xl">
                      {currency === 'INR' ? `₹${tier.priceInr}` : `$${tier.priceUsd.toFixed(2)}`}
                    </span>
                    <span className="text-xs font-extrabold uppercase text-[#17143A]/70">
                      per exported Reel
                    </span>
                  </div>

                  <ul className="space-y-2.5 border-t-2 border-[#17143A]/15 pt-4 text-xs sm:text-sm font-semibold">
                    {tier.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-[#4335E0]" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <VarenButton
                  variant={tier.highlighted ? 'dark' : 'white'}
                  size="md"
                  onClick={() => onNavigate(user ? 'studio' : 'signup')}
                  className="w-full"
                >
                  {user ? 'Open Studio & Preview Free' : 'Sign Up & Preview Free'}
                </VarenButton>
              </div>
            );
          })}
        </div>

        {/* Custom Real Wallet Recharge Amount */}
        <div className="rounded-[26px] border-2 border-[#17143A] bg-white p-5 sm:p-7 shadow-[5px_5px_0px_#17143A] flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#5546FF]">
                <Wallet className="w-4 h-4" /> Creator Wallet Recharge
              </span>
              {profile && (
                <span className="rounded-full border border-[#17143A] bg-[#BFFF0A] px-3 py-0.5 text-[11px] font-black">
                  Current Balance: ₹{profile.credits_balance}
                </span>
              )}
            </div>
            <h2 className="font-varen-display text-2xl sm:text-3xl">
              ADD CUSTOM AMOUNT TO YOUR WALLET (MIN ₹29)
            </h2>
            <p className="text-xs font-semibold text-[#17143A]/75">
              Top up any amount via UPI apps (GPay, PhonePe, Paytm) to unlock 1-click MP4 downloads anytime. Credits never expire.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {[100, 300, 500].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setCustomTopupInr(preset)}
                className={`rounded-full border-2 border-[#17143A] px-3.5 py-2 text-xs font-black cursor-pointer ${
                  customTopupInr === preset ? 'bg-[#BFFF0A]' : 'bg-[#F4F2FF] hover:bg-[#C9C4FF]'
                }`}
              >
                ₹{preset}
              </button>
            ))}
            <div className="inline-flex items-center rounded-full border-2 border-[#17143A] bg-[#F4F2FF] px-3.5 py-1.5">
              <span className="text-xs font-black mr-1">₹</span>
              <input
                type="number"
                min={29}
                max={25000}
                value={customTopupInr}
                onChange={(e) => setCustomTopupInr(Number(e.target.value))}
                className="w-20 bg-transparent text-xs font-black focus:outline-none"
              />
            </div>
            <VarenButton variant="dark" size="sm" onClick={handleOpenCustomTopup}>
              {user ? `Add ₹${Math.max(29, Math.round(customTopupInr || 100))} →` : 'Sign Up'}
            </VarenButton>
          </div>
        </div>

        {/* Local Storage & Global Clarity Callout */}
        <div className="rounded-[26px] border-2 border-[#17143A] bg-[#C9C4FF] p-5 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-[5px_5px_0px_#17143A]">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border-2 border-[#17143A] bg-[#BFFF0A]">
              <HardDrive className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-varen-display text-xl">WHY CREATORS LOVE THIS MODEL</h3>
              <p className="text-xs sm:text-sm font-medium text-[#17143A]/85 max-w-2xl">
                Your large video files stay directly on your own phone or laptop for fast, private editing — with pay-only-when-you-export pricing.
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#17143A] bg-white px-3.5 py-1.5 text-xs font-extrabold shrink-0">
            <Globe2 className="w-4 h-4 text-[#5546FF]" /> UPI Apps • INR + USD
          </span>
        </div>
      </div>

      {activeTopup && (
        <UpiPaymentModal
          purpose="wallet_topup"
          title="Add Wallet Balance"
          subtitle={`Complete ₹${activeTopup.payInr} via UPI & upload screenshot to credit your wallet after verification.`}
          amountInr={activeTopup.payInr}
          creditAmountInr={activeTopup.creditInr}
          topupPackId="custom"
          onClose={() => setActiveTopup(null)}
          onSubmittedPending={(proof) => {
            setStatusMsg(
              `Submitted ₹${proof.amount_inr} payment proof (Ref #${proof.id.slice(
                0,
                8
              )}) — awaiting verification. Live status is visible on your Dashboard.`
            );
          }}
          onUnlocked={(_token, updatedProf) => {
            setActiveTopup(null);
            setStatusMsg(
              `Wallet Top-Up Approved! Available Balance: ₹${
                updatedProf?.credits_balance ?? profile?.credits_balance ?? 0
              }.`
            );
          }}
        />
      )}
    </div>
  );
};
