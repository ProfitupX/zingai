import { CheckCircle2, Loader2, Lock, Mail, User } from 'lucide-react';
import React, { useState } from 'react';
import { VarenBurstIcon, VarenButton, VarenSparkle } from '../components/VarenMotifs';
import { supabase } from '../lib/supabase';
import { SaasRoute } from './LandingPage';

interface AuthPageProps {
  mode: 'login' | 'signup' | 'forgot_password';
  onNavigate: (route: SaasRoute) => void;
  onSuccess: () => void;
}

export const AuthPage: React.FC<AuthPageProps> = ({ mode, onNavigate, onSuccess }) => {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [needsVerification, setNeedsVerification] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setIsSubmitting(true);

    try {
      if (mode === 'forgot_password') {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: window.location.origin,
        });
        if (error) throw error;
        setInfoMsg(
          `Password reset link sent to ${email.trim()}. Check your inbox to reset your password.`
        );
        return;
      }

      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: fullName.trim() },
            emailRedirectTo: window.location.origin,
          },
        });
        if (error) throw error;

        if (!data.session) {
          setNeedsVerification(true);
          setInfoMsg(
            `Account created! Check ${email.trim()} for the Supabase confirmation link, then sign in.`
          );
          return;
        }
        onSuccess();
        return;
      }

      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw error;
      onSuccess();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    if (!email.trim()) return;
    setErrorMsg(null);
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: email.trim(),
    });
    if (error) {
      setErrorMsg(error.message);
    } else {
      setInfoMsg(`Verification email re-sent to ${email.trim()}.`);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto overflow-x-hidden bg-[#5546FF] pt-24 pb-12 px-4 sm:px-6 flex items-center justify-center">
      <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-12 rounded-[30px] border-2 border-[#17143A] bg-white shadow-[8px_8px_0px_#BFFF0A] overflow-hidden">
        {/* Left VAREN Violet/Ink Showcase Panel */}
        <div className="md:col-span-5 bg-[#17143A] p-6 sm:p-8 text-white flex flex-col justify-between gap-6 relative overflow-hidden">
          <VarenSparkle
            className="hidden sm:block absolute -bottom-6 -right-6 w-24 h-24 opacity-25"
            color="#BFFF0A"
            strokeWidth={0}
          />
          <div className="space-y-3 relative z-10">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#17143A] bg-[#BFFF0A] px-3 py-1 text-[10px] font-black uppercase text-[#17143A]">
              <VarenBurstIcon className="w-3 h-3" color="#17143A" /> Pay-Per-Video Creator Access
            </span>
            <h2 className="font-varen-display text-3xl sm:text-4xl uppercase leading-[0.95]">
              WORLDWIDE REEL{' '}
              <span className="font-editorial-serif italic text-[#FF7BCA] lowercase">
                auto
              </span>{' '}
              EDIT STUDIO
            </h2>
            <p className="text-xs sm:text-sm text-white/80 leading-relaxed">
              Sign in to upload raw footage (up to 60s), auto-remove stutters &amp; pauses, preview full edits free, and unlock MP4 downloads via UPI or Wallet.
            </p>
          </div>

          <div className="space-y-2.5 text-xs text-white/90 relative z-10 font-semibold">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-[#BFFF0A] shrink-0" />
              <span>100% Free Interactive Edit Preview (≤60s Raw Video)</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-[#7FE3FF] shrink-0" />
              <span>Cuts Silences, Repeated Words &amp; Retakes First</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-[#FF7BCA] shrink-0" />
              <span>Real Footages, Unique Per-Video BGM/SFX &amp; Captions</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-[#BFFF0A] shrink-0" />
              <span>Pay Only On Download: ₹29 / ₹49 / ₹79 via UPI</span>
            </div>
          </div>
        </div>

        {/* Auth Form Side */}
        <div className="md:col-span-7 p-6 sm:p-9 space-y-5 bg-white text-[#17143A]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="font-varen-display text-3xl uppercase leading-none">
                {mode === 'login'
                  ? 'Welcome Back'
                  : mode === 'signup'
                    ? 'Create Creator Account'
                    : 'Reset Password'}
              </h1>
              <p className="text-xs text-[#17143A]/70 mt-1 font-medium">
                {mode === 'login'
                  ? 'Sign in to open Shorts Studio, wallet balance & Reel history.'
                  : mode === 'signup'
                    ? 'Sign up in 10 seconds to edit & preview Reels in Tanglish + world languages.'
                    : 'We will email you a password recovery link.'}
              </p>
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-2xl border-2 border-[#17143A] bg-[#FF5A3C]/15 px-3.5 py-2.5 text-xs font-bold text-[#17143A]">
              {errorMsg}
            </div>
          )}

          {infoMsg && (
            <div className="rounded-2xl border-2 border-[#17143A] bg-[#BFFF0A] px-3.5 py-3 text-xs font-bold text-[#17143A] space-y-2">
              <p>{infoMsg}</p>
              {needsVerification && (
                <button
                  type="button"
                  onClick={handleResendVerification}
                  className="underline font-extrabold cursor-pointer"
                >
                  Resend confirmation email
                </button>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div className="space-y-1.5">
                <label className="block text-[11px] font-extrabold uppercase tracking-wider text-[#17143A]/75">
                  Creator / Studio Name
                </label>
                <div className="relative">
                  <User className="h-4 w-4 text-[#5546FF] absolute left-3.5 top-3" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Karthik Studios"
                    className="w-full rounded-2xl border-2 border-[#17143A] bg-[#F4F2FF] pl-10 pr-3.5 py-2.5 text-sm font-medium focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-[11px] font-extrabold uppercase tracking-wider text-[#17143A]/75">
                Email Address
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-[#5546FF] absolute left-3.5 top-3" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@domain.com"
                  className="w-full rounded-2xl border-2 border-[#17143A] bg-[#F4F2FF] pl-10 pr-3.5 py-2.5 text-sm font-medium focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {mode !== 'forgot_password' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-[11px] font-extrabold uppercase tracking-wider text-[#17143A]/75">
                    Password
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => onNavigate('forgot_password')}
                      className="text-[11px] font-extrabold text-[#5546FF] hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="h-4 w-4 text-[#5546FF] absolute left-3.5 top-3" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full rounded-2xl border-2 border-[#17143A] bg-[#F4F2FF] pl-10 pr-3.5 py-2.5 text-sm font-medium focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            )}

            <VarenButton
              type="submit"
              variant="lime"
              size="lg"
              disabled={isSubmitting}
              className="w-full"
            >
              {isSubmitting ? (
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" /> Processing...
                </span>
              ) : mode === 'login' ? (
                'Sign In to Studio'
              ) : mode === 'signup' ? (
                'Create Free Account & Open Studio'
              ) : (
                'Send Reset Link'
              )}
            </VarenButton>
          </form>

          <div className="pt-3 border-t-2 border-[#F4F2FF] flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
            {mode === 'login' ? (
              <span className="text-[#17143A]/75">
                New to ZingAI?{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('signup')}
                  className="font-extrabold text-[#5546FF] hover:underline cursor-pointer"
                >
                  Create free account
                </button>
              </span>
            ) : (
              <span className="text-[#17143A]/75">
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('login')}
                  className="font-extrabold text-[#5546FF] hover:underline cursor-pointer"
                >
                  Sign in here
                </button>
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
