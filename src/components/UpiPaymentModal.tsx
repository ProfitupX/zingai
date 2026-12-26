import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiUrl } from '../lib/apiClient';
import { IS_OWNER_LOCAL_MODE } from '../lib/appMode';
import {
  CgPaymentProof,
  CgProfile,
  OWNER_UPI_ID,
  OWNER_UPI_NAME,
  WalletTopupPack,
  buildUpiPaymentLink,
  compressScreenshotToDataUrl,
  fetchPaymentProofStatus,
  fetchVideoUnlockForProject,
  submitSingleVideoUpiProof,
  submitWalletTopupProof,
  unlockDownloadViaWallet,
} from '../lib/saasService';

const GPayLogo: React.FC = () => (
  <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
    <circle cx="12" cy="12" r="11" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1" />
    <path
      d="M17.5 12.2c0-.4-.04-.8-.1-1.2H12v2.3h3.1c-.13.7-.54 1.3-1.15 1.7v1.4h1.86c1.09-1 1.69-2.48 1.69-4.2Z"
      fill="#4285F4"
    />
    <path
      d="M12 17.8c1.55 0 2.85-.51 3.8-1.39l-1.86-1.4c-.51.34-1.17.55-1.94.55-1.49 0-2.76-1.01-3.21-2.36H6.88v1.45A5.75 5.75 0 0 0 12 17.8Z"
      fill="#34A853"
    />
    <path
      d="M8.79 13.2a3.46 3.46 0 0 1 0-2.2V9.55H6.88a5.75 5.75 0 0 0 0 5.1l1.91-1.45Z"
      fill="#FBBC05"
    />
    <path
      d="M12 8.44c.84 0 1.6.29 2.2.86l1.64-1.64C14.84 6.73 13.55 6.2 12 6.2a5.75 5.75 0 0 0-5.12 3.35L8.79 11c.45-1.35 1.72-2.56 3.21-2.56Z"
      fill="#EA4335"
    />
  </svg>
);

const PhonePeLogo: React.FC = () => (
  <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
    <circle cx="12" cy="12" r="11.5" fill="#5F259F" />
    <path
      d="M8 7.5h8.2M13.6 7.5v8.8M11.6 7.5v3.8c0 1.3-.9 2.1-2.1 2.1-.9 0-1.6-.5-1.6-1.4 0-1 .8-1.5 2-1.5h3.7"
      fill="none"
      stroke="#FFFFFF"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const PaytmLogo: React.FC = () => (
  <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
    <rect x="1" y="4" width="22" height="16" rx="5" fill="#002970" />
    <path d="M12 4h6a5 5 0 0 1 5 5v6a5 5 0 0 1-5 5h-6V4Z" fill="#00BAF2" />
    <text
      x="6.5"
      y="14.5"
      textAnchor="middle"
      fill="#FFFFFF"
      fontSize="7.2"
      fontWeight="900"
      fontFamily="Arial, sans-serif"
    >
      Pay
    </text>
    <text
      x="17.2"
      y="14.5"
      textAnchor="middle"
      fill="#002970"
      fontSize="7.2"
      fontWeight="900"
      fontFamily="Arial, sans-serif"
    >
      tm
    </text>
  </svg>
);

const UpiBadgeLogo: React.FC = () => (
  <svg viewBox="0 0 42 18" className="h-4 w-auto shrink-0" aria-hidden="true">
    <rect width="42" height="18" rx="4" fill="#FFFFFF" stroke="#17143A" strokeWidth="1.2" />
    <polygon points="31,3 37,9 31,15 32.5,9" fill="#097939" />
    <polygon points="27,3 33,9 27,15 28.5,9" fill="#F47920" />
    <text
      x="14"
      y="12.8"
      textAnchor="middle"
      fill="#17143A"
      fontSize="9.5"
      fontWeight="900"
      fontFamily="Arial, sans-serif"
    >
      UPI
    </text>
  </svg>
);

interface UpiPaymentModalProps {
  purpose: 'single_video_unlock' | 'wallet_topup';
  title: string;
  subtitle: string;
  amountInr: number;
  creditAmountInr?: number;
  durationSec?: number;
  projectId?: string;
  projectTitle?: string;
  topupPackId?: WalletTopupPack['id'] | 'custom';
  onClose: () => void;
  onUnlocked: (unlockToken?: string, updatedProfile?: CgProfile) => void;
  onSubmittedPending?: (proof: CgPaymentProof) => void;
}

export const UpiPaymentModal: React.FC<UpiPaymentModalProps> = ({
  purpose,
  title,
  subtitle,
  amountInr,
  creditAmountInr,
  durationSec,
  projectId,
  projectTitle,
  topupPackId,
  onClose,
  onUnlocked,
  onSubmittedPending,
}) => {
  const { user, profile, setProfile, refreshProfile } = useAuth();
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
  const [screenshotPreview, setScreenshotPreview] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [walletBusy, setWalletBusy] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [submittedProof, setSubmittedProof] = useState<CgPaymentProof | null>(null);
  const [existingUnlockToken, setExistingUnlockToken] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const effectiveCreditInr = creditAmountInr ?? amountInr;
  const note =
    purpose === 'wallet_topup'
      ? `ZingAI Wallet ₹${amountInr}`
      : `ZingAI Reel ₹${amountInr}`;
  const upiUrl = buildUpiPaymentLink(amountInr, note);

  useEffect(() => {
    QRCode.toDataURL(upiUrl, {
      width: 260,
      margin: 2,
      color: { dark: '#17143A', light: '#FFFFFF' },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [upiUrl]);

  useEffect(() => {
    if (!user || purpose !== 'single_video_unlock' || !projectId) return;
    fetchVideoUnlockForProject(user.id, projectId).then((unlock) => {
      if (unlock?.unlock_token) {
        setExistingUnlockToken(unlock.unlock_token);
      }
    });
  }, [user, purpose, projectId]);

  const pollSubmittedProof = useCallback(async () => {
    if (!submittedProof?.id) return;
    setCheckingStatus(true);
    try {
      const latest = await fetchPaymentProofStatus(submittedProof.id);
      if (latest) {
        setSubmittedProof(latest);
        if (latest.status === 'approved') {
          await refreshProfile();
        }
      }
    } finally {
      setCheckingStatus(false);
    }
  }, [submittedProof?.id, refreshProfile]);

  useEffect(() => {
    if (!submittedProof || submittedProof.status !== 'pending') return;
    const timer = setInterval(() => {
      pollSubmittedProof();
    }, 5000);
    return () => clearInterval(timer);
  }, [submittedProof, pollSubmittedProof]);

  const handlePickScreenshot = (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please select a valid payment screenshot image (PNG, JPG, WebP).');
      return;
    }
    setErrorMsg(null);
    setScreenshotFile(file);
    setScreenshotPreview(URL.createObjectURL(file));
  };

  const handlePayFromWallet = async () => {
    if (!user || !profile || !projectId) return;
    setWalletBusy(true);
    setErrorMsg(null);
    const res = await unlockDownloadViaWallet({
      userId: user.id,
      currentProfile: profile,
      projectId,
      projectTitle: projectTitle || 'ZingAI Reel',
      durationSec: durationSec ?? (amountInr >= 79 ? 50 : amountInr >= 49 ? 38 : 25),
      amountInr,
    });
    setWalletBusy(false);
    if (res.profile) {
      setProfile(res.profile);
    }
    if (res.unlockToken) {
      onUnlocked(res.unlockToken, res.profile);
    } else {
      setErrorMsg(res.error || 'Wallet unlock failed');
    }
  };

  const handleSubmitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setErrorMsg('Please sign in before submitting payment proof.');
      return;
    }
    if (!screenshotFile) {
      setErrorMsg('Please upload your payment screenshot before continuing.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const screenshotDataUrl = await compressScreenshotToDataUrl(screenshotFile);

      let archivedName = screenshotFile.name;
      if (IS_OWNER_LOCAL_MODE) {
        try {
          const fd = new FormData();
          fd.append('screenshot', screenshotFile);
          fd.append('amountInr', String(amountInr));
          fd.append('purpose', purpose);
          if (projectId) fd.append('projectId', projectId);

          const res = await fetch(apiUrl('/api/payments/submit-proof'), {
            method: 'POST',
            body: fd,
          });
          if (res.ok) {
            const data = await res.json();
            if (data?.screenshotName) archivedName = data.screenshotName;
          }
        } catch {
          // Fallback smoothly to direct database submission
        }
      }

      const userEmail = user.email || profile?.email || '';
      const userName =
        profile?.full_name ||
        (typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : '') ||
        '';

      if (purpose === 'wallet_topup') {
        const topRes = await submitWalletTopupProof({
          userId: user.id,
          userEmail,
          userName,
          amountInr,
          creditAmountInr: effectiveCreditInr,
          packId: topupPackId || 'custom',
          utrRef: '',
          screenshotName: archivedName,
          screenshotDataUrl,
        });
        if (topRes.error || !topRes.proof) {
          throw new Error(topRes.error || 'Could not submit wallet recharge proof');
        }
        setSubmittedProof(topRes.proof);
        onSubmittedPending?.(topRes.proof);
      } else {
        const vidRes = await submitSingleVideoUpiProof({
          userId: user.id,
          userEmail,
          userName,
          projectId: projectId || `reel_${Date.now()}`,
          projectTitle: projectTitle || 'Edited Reel',
          amountInr,
          utrRef: '',
          screenshotName: archivedName,
          screenshotDataUrl,
        });
        if (vidRes.error || !vidRes.proof) {
          throw new Error(vidRes.error || 'Could not submit payment proof');
        }
        setSubmittedProof(vidRes.proof);
        onSubmittedPending?.(vidRes.proof);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to submit payment screenshot');
    } finally {
      setSubmitting(false);
    }
  };

  const canPayWallet =
    purpose === 'single_video_unlock' &&
    Boolean(profile) &&
    (profile?.credits_balance ?? 0) >= amountInr;

  const queryParams = `pa=${encodeURIComponent(OWNER_UPI_ID)}&pn=${encodeURIComponent(
    OWNER_UPI_NAME
  )}&am=${Math.max(1, Math.round(amountInr))}&cu=INR&tn=${encodeURIComponent(note.slice(0, 50))}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#17143A]/80 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-xl my-auto rounded-[28px] border-2 border-[#17143A] bg-[#F4F2FF] p-5 sm:p-6 shadow-[8px_8px_0px_#BFFF0A] text-[#17143A] space-y-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b-2 border-[#17143A]/15 pb-3">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#17143A] bg-[#BFFF0A] px-2.5 py-0.5 text-[10px] font-black uppercase">
              <Lock className="h-3 w-3" />
              <span>Secure Checkout</span>
              <UpiBadgeLogo />
            </div>
            <h2 className="font-varen-display text-2xl sm:text-3xl uppercase mt-1.5 leading-none">
              {title}
            </h2>
            <p className="text-xs font-semibold text-[#17143A]/75 mt-1">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border-2 border-[#17143A] bg-white p-1.5 hover:bg-[#FF7BCA] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Already Unlocked Banner */}
        {existingUnlockToken && purpose === 'single_video_unlock' && !submittedProof && (
          <div className="rounded-2xl border-2 border-[#17143A] bg-[#BFFF0A] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-black uppercase">
                <CheckCircle2 className="h-4 w-4" /> Already Unlocked
              </div>
              <p className="text-[11px] font-semibold mt-0.5">
                This Reel is already unlocked on your account. Export HD MP4 anytime.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onUnlocked(existingUnlockToken, profile || undefined)}
              className="rounded-full border-2 border-[#17143A] bg-[#17143A] px-4 py-2 text-xs font-black text-[#BFFF0A] hover:bg-[#5546FF] hover:text-white cursor-pointer shrink-0"
            >
              Download 1080p MP4 →
            </button>
          </div>
        )}

        {/* Submitted Proof Status Screen */}
        {submittedProof ? (
          <div className="rounded-2xl border-2 border-[#17143A] bg-white p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`h-11 w-11 rounded-2xl border-2 border-[#17143A] flex items-center justify-center shrink-0 ${
                    submittedProof.status === 'approved'
                      ? 'bg-[#BFFF0A]'
                      : submittedProof.status === 'rejected'
                        ? 'bg-[#FF5A3C] text-white'
                        : 'bg-[#FFD426]'
                  }`}
                >
                  {submittedProof.status === 'approved' ? (
                    <CheckCircle2 className="h-5 w-5" />
                  ) : submittedProof.status === 'rejected' ? (
                    <AlertTriangle className="h-5 w-5" />
                  ) : (
                    <Clock className="h-5 w-5" />
                  )}
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-[#5546FF]">
                    Ref #{submittedProof.id.slice(0, 8)} • ₹{submittedProof.amount_inr}
                  </span>
                  <h3 className="font-varen-display text-2xl leading-tight">
                    {submittedProof.status === 'approved'
                      ? 'PAYMENT APPROVED!'
                      : submittedProof.status === 'rejected'
                        ? 'VERIFICATION FAILED'
                        : 'VERIFYING PAYMENT'}
                  </h3>
                </div>
              </div>

              {submittedProof.status === 'pending' && (
                <button
                  type="button"
                  onClick={pollSubmittedProof}
                  disabled={checkingStatus}
                  className="inline-flex items-center gap-1 rounded-full border-2 border-[#17143A] bg-[#F4F2FF] px-3 py-1.5 text-[11px] font-extrabold hover:bg-[#BFFF0A] cursor-pointer"
                >
                  <RefreshCw className={`h-3 w-3 ${checkingStatus ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              )}
            </div>

            {submittedProof.status === 'pending' && (
              <div className="rounded-xl border border-[#17143A]/20 bg-[#F4F2FF] p-3.5 text-xs font-semibold text-[#17143A]/85 space-y-1">
                <p>
                  Your screenshot for <strong>₹{submittedProof.amount_inr}</strong> has been received and is under verification.
                </p>
                <p className="text-[11px] text-[#5546FF] font-extrabold">
                  This screen updates automatically once approved (or check Dashboard → Payment Approvals anytime).
                </p>
              </div>
            )}

            {submittedProof.status === 'approved' && (
              <div className="space-y-3">
                <div className="rounded-xl border-2 border-[#17143A] bg-[#BFFF0A] p-3.5 text-xs font-extrabold">
                  {purpose === 'wallet_topup'
                    ? `Payment verified! +₹${
                        submittedProof.credit_amount_inr || submittedProof.amount_inr
                      } added to your Creator Wallet (Balance: ₹${
                        profile?.credits_balance ?? 0
                      }).`
                    : `Payment verified! Your full 1080p MP4 download is now unlocked.`}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUnlocked(
                      submittedProof.unlock_token || undefined,
                      profile || undefined
                    )
                  }
                  className="w-full rounded-full border-2 border-[#17143A] bg-[#17143A] px-5 py-3 text-sm font-black text-[#BFFF0A] hover:bg-[#5546FF] hover:text-white cursor-pointer"
                >
                  {purpose === 'wallet_topup'
                    ? 'Done • Continue with Wallet →'
                    : 'Download 1080p MP4 Now →'}
                </button>
              </div>
            )}

            {submittedProof.status === 'rejected' && (
              <div className="space-y-3">
                <div className="rounded-xl border-2 border-[#17143A] bg-[#FF5A3C]/20 p-3.5 text-xs font-bold">
                  {submittedProof.admin_note || 'Payment screenshot could not be verified.'}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSubmittedProof(null);
                    setErrorMsg(null);
                  }}
                  className="w-full rounded-full border-2 border-[#17143A] bg-[#BFFF0A] px-4 py-2.5 text-xs font-black cursor-pointer"
                >
                  Upload Clear Screenshot &amp; Retry
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Instant Wallet Option */}
            {purpose === 'single_video_unlock' && profile && (
              <div
                className={`rounded-2xl border-2 border-[#17143A] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  canPayWallet ? 'bg-[#BFFF0A]' : 'bg-white'
                }`}
              >
                <div className="space-y-0.5">
                  <div className="inline-flex items-center gap-1.5 text-xs font-black uppercase">
                    <Wallet className="h-4 w-4 text-[#5546FF]" />
                    Wallet Balance: ₹{profile.credits_balance}
                  </div>
                  <p className="text-[11px] font-semibold text-[#17143A]/80">
                    {canPayWallet
                      ? `Instant 1-click unlock deducts ₹${amountInr} & starts HD download immediately.`
                      : `Need ₹${amountInr - profile.credits_balance} more in wallet, or pay via UPI below.`}
                  </p>
                </div>
                {canPayWallet && (
                  <button
                    type="button"
                    disabled={walletBusy}
                    onClick={handlePayFromWallet}
                    className="inline-flex items-center justify-center gap-1.5 rounded-full border-2 border-[#17143A] bg-[#17143A] px-4 py-2 text-xs font-black text-[#BFFF0A] hover:bg-[#5546FF] hover:text-white transition cursor-pointer shrink-0"
                  >
                    {walletBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Pay ₹{amountInr} via Wallet →
                  </button>
                )}
              </div>
            )}

            {/* UPI QR + Branded App Logos + Screenshot Upload Only */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
              {/* Left: QR + Branded UPI App Buttons */}
              <div className="md:col-span-5 rounded-2xl border-2 border-[#17143A] bg-white p-4 text-center space-y-3 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="inline-flex items-center justify-center gap-1.5 text-[10px] font-black uppercase text-[#5546FF]">
                    <ShieldCheck className="h-3.5 w-3.5" /> Scan QR with Any UPI App
                  </div>

                  {qrDataUrl ? (
                    <div className="mx-auto w-40 h-40 rounded-2xl border-2 border-[#17143A] bg-white p-2 flex items-center justify-center shadow-[3px_3px_0px_#17143A]">
                      <img src={qrDataUrl} alt={`Pay ₹${amountInr} via UPI`} className="w-full h-full" />
                    </div>
                  ) : (
                    <div className="mx-auto w-40 h-40 rounded-2xl bg-[#F4F2FF] flex items-center justify-center">
                      <Loader2 className="w-6 h-6 animate-spin text-[#5546FF]" />
                    </div>
                  )}

                  <div className="font-varen-display text-3xl text-[#17143A]">₹{amountInr}</div>
                </div>

                {/* Mobile One-Tap Branded UPI App Buttons */}
                <div className="space-y-2 pt-1">
                  <a
                    href={upiUrl}
                    className="flex w-full items-center justify-center gap-1.5 rounded-full bg-[#5546FF] px-3 py-2 text-[11px] font-extrabold text-white hover:bg-[#4335E0]"
                  >
                    <Smartphone className="h-3.5 w-3.5" /> Pay ₹{amountInr} with UPI App
                  </a>
                  <div className="grid grid-cols-3 gap-1.5">
                    <a
                      href={`tez://upi/pay?${queryParams}`}
                      className="flex flex-col items-center justify-center gap-1 rounded-xl border border-[#17143A]/20 bg-[#F4F2FF] py-2 px-1 text-[10px] font-extrabold hover:bg-[#BFFF0A] transition"
                    >
                      <GPayLogo />
                      <span>GPay</span>
                    </a>
                    <a
                      href={`phonepe://pay?${queryParams}`}
                      className="flex flex-col items-center justify-center gap-1 rounded-xl border border-[#17143A]/20 bg-[#F4F2FF] py-2 px-1 text-[10px] font-extrabold hover:bg-[#BFFF0A] transition"
                    >
                      <PhonePeLogo />
                      <span>PhonePe</span>
                    </a>
                    <a
                      href={`paytmmp://pay?${queryParams}`}
                      className="flex flex-col items-center justify-center gap-1 rounded-xl border border-[#17143A]/20 bg-[#F4F2FF] py-2 px-1 text-[10px] font-extrabold hover:bg-[#BFFF0A] transition"
                    >
                      <PaytmLogo />
                      <span>Paytm</span>
                    </a>
                  </div>
                </div>
              </div>

              {/* Right: Screenshot Proof Upload Only (Zero UTR clutter) */}
              <form onSubmit={handleSubmitProof} className="md:col-span-7 flex flex-col justify-between gap-3">
                <div className="flex-1 rounded-2xl border-2 border-[#17143A] bg-white p-4 flex flex-col justify-between space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black uppercase">
                      Upload Payment Screenshot
                    </span>
                    <span className="rounded-full bg-[#FFD426] border border-[#17143A] px-2.5 py-0.5 text-[9px] font-black uppercase">
                      Required
                    </span>
                  </div>

                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handlePickScreenshot(e.target.files?.[0] || null)}
                  />

                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="flex-1 min-h-[168px] w-full rounded-2xl border-2 border-dashed border-[#5546FF] bg-[#F4F2FF] p-4 text-center hover:bg-[#C9C4FF]/40 transition cursor-pointer flex flex-col items-center justify-center gap-2"
                  >
                    {screenshotPreview ? (
                      <>
                        <img
                          src={screenshotPreview}
                          alt="Payment screenshot preview"
                          className="mx-auto max-h-36 rounded-xl border border-[#17143A]"
                        />
                        <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" /> {screenshotFile?.name} (Tap to
                          change)
                        </span>
                      </>
                    ) : (
                      <>
                        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#BFFF0A] border-2 border-[#17143A]">
                          <Upload className="h-5 w-5" />
                        </div>
                        <p className="text-xs font-extrabold text-[#17143A]">
                          Tap to Upload Payment Screenshot
                        </p>
                        <p className="text-[11px] font-semibold text-[#17143A]/65 max-w-xs">
                          Pay <strong>₹{amountInr}</strong> via GPay, PhonePe, Paytm or any UPI app, then upload the confirmation screenshot here.
                        </p>
                      </>
                    )}
                  </button>
                </div>

                {errorMsg && (
                  <div className="rounded-xl border border-[#17143A] bg-[#FF5A3C]/20 px-3 py-2 text-[11px] font-extrabold text-[#17143A]">
                    {errorMsg}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || !screenshotFile}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full border-2 border-[#17143A] bg-[#BFFF0A] px-5 py-3.5 text-xs sm:text-sm font-black text-[#17143A] shadow-[4px_4px_0px_#17143A] hover:bg-[#d2ff4d] disabled:opacity-45 cursor-pointer transition"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Submitting Screenshot...
                    </>
                  ) : purpose === 'wallet_topup' ? (
                    `Submit Screenshot & Credit Wallet →`
                  ) : (
                    `Submit Screenshot for Approval →`
                  )}
                </button>
              </form>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
