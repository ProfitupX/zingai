import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Image as ImageIcon,
  Loader2,
  Lock,
  RefreshCw,
  Smartphone,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiUrl } from '../lib/apiClient';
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
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [utrRef, setUtrRef] = useState('');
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
      : `ZingAI Reel Unlock ₹${amountInr}`;
  const upiUrl = buildUpiPaymentLink(amountInr, note);

  useEffect(() => {
    QRCode.toDataURL(upiUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#17143A', light: '#FFFFFF' },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [upiUrl]);

  // Check if user already paid/unlocked this project earlier or has an existing pending proof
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

  const handleCopyUpi = async () => {
    await navigator.clipboard.writeText(OWNER_UPI_ID);
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 2000);
  };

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
      setErrorMsg('Please upload your paid UPI screenshot before submitting.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const screenshotDataUrl = await compressScreenshotToDataUrl(screenshotFile);

      // Optional backend disk archive (non-blocking if frontend-only host without Node API)
      let archivedName = screenshotFile.name;
      try {
        const fd = new FormData();
        fd.append('screenshot', screenshotFile);
        fd.append('amountInr', String(amountInr));
        fd.append('purpose', purpose);
        if (projectId) fd.append('projectId', projectId);
        if (utrRef.trim()) fd.append('utrRef', utrRef.trim());

        const res = await fetch(apiUrl('/api/payments/submit-proof'), {
          method: 'POST',
          body: fd,
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.screenshotName) archivedName = data.screenshotName;
        }
      } catch {
        // Supabase pending queue still receives the compressed screenshot directly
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
          utrRef: utrRef.trim(),
          screenshotName: archivedName,
          screenshotDataUrl,
        });
        if (topRes.error || !topRes.proof) {
          throw new Error(topRes.error || 'Could not submit wallet top-up proof');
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
          utrRef: utrRef.trim(),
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
        {/* Top Modal Header */}
        <div className="flex items-start justify-between gap-3 border-b-2 border-[#17143A]/15 pb-3">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full border border-[#17143A] bg-[#BFFF0A] px-2.5 py-0.5 text-[10px] font-black uppercase">
              <Lock className="h-3 w-3" /> Real Wallet &amp; Admin-Verified UPI
            </span>
            <h2 className="font-varen-display text-2xl sm:text-3xl uppercase mt-1 leading-none">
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

        {/* Already Unlocked Receipt Found */}
        {existingUnlockToken && purpose === 'single_video_unlock' && !submittedProof && (
          <div className="rounded-2xl border-2 border-[#17143A] bg-[#BFFF0A] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-black uppercase">
                <CheckCircle2 className="h-4 w-4" /> Already Paid &amp; Verified!
              </div>
              <p className="text-[11px] font-semibold mt-0.5">
                This Reel is already unlocked on your account. Export HD MP4 at no extra charge.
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

        {/* Submitted Proof Live Approval Status Screen */}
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
                    Receipt #{submittedProof.id.slice(0, 8)} • ₹{submittedProof.amount_inr}
                  </span>
                  <h3 className="font-varen-display text-2xl leading-tight">
                    {submittedProof.status === 'approved'
                      ? 'PAYMENT APPROVED!'
                      : submittedProof.status === 'rejected'
                        ? 'PAYMENT REJECTED'
                        : 'PENDING ADMIN APPROVAL'}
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
                  Check Status
                </button>
              )}
            </div>

            {submittedProof.status === 'pending' && (
              <div className="rounded-xl border border-[#17143A]/20 bg-[#F4F2FF] p-3.5 text-xs font-semibold text-[#17143A]/85 space-y-1">
                <p>
                  Your screenshot has been sent to the ZingAI Admin queue for verification of{' '}
                  <strong>₹{submittedProof.amount_inr}</strong> paid to{' '}
                  <strong>{OWNER_UPI_ID}</strong>.
                </p>
                <p className="text-[11px] text-[#5546FF] font-extrabold">
                  Checking automatically every 5 seconds — or check anytime under Dashboard → My Payment Approvals.
                </p>
              </div>
            )}

            {submittedProof.status === 'approved' && (
              <div className="space-y-3">
                <div className="rounded-xl border-2 border-[#17143A] bg-[#BFFF0A] p-3.5 text-xs font-extrabold">
                  {purpose === 'wallet_topup'
                    ? `Admin verified your payment! +₹${
                        submittedProof.credit_amount_inr || submittedProof.amount_inr
                      } has been added to your Creator Wallet (Current Balance: ₹${
                        profile?.credits_balance ?? 0
                      }).`
                    : `Admin verified your ₹${submittedProof.amount_inr} payment! Your 1080p MP4 export is now unlocked.`}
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
                    ? 'Continue to Studio with Wallet Balance →'
                    : 'Download Unlocked 1080p MP4 →'}
                </button>
              </div>
            )}

            {submittedProof.status === 'rejected' && (
              <div className="space-y-3">
                <div className="rounded-xl border-2 border-[#17143A] bg-[#FF5A3C]/20 p-3.5 text-xs font-bold">
                  Reason: {submittedProof.admin_note || 'Payment screenshot did not match UPI receipt.'}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSubmittedProof(null);
                    setErrorMsg(null);
                  }}
                  className="w-full rounded-full border-2 border-[#17143A] bg-[#BFFF0A] px-4 py-2.5 text-xs font-black cursor-pointer"
                >
                  Upload Correct Screenshot &amp; Retry
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Option A: Instant Verified Wallet Balance Unlock */}
            {purpose === 'single_video_unlock' && profile && (
              <div
                className={`rounded-2xl border-2 border-[#17143A] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  canPayWallet ? 'bg-[#BFFF0A]' : 'bg-white'
                }`}
              >
                <div className="space-y-0.5">
                  <div className="inline-flex items-center gap-1.5 text-xs font-black uppercase">
                    <Wallet className="h-4 w-4 text-[#5546FF]" />
                    Verified Wallet Balance: ₹{profile.credits_balance}
                  </div>
                  <p className="text-[11px] font-semibold text-[#17143A]/80">
                    {canPayWallet
                      ? `Instant 1-click unlock deducts real ₹${amountInr} from your approved wallet & downloads 1080p MP4 immediately!`
                      : `Need ₹${amountInr - profile.credits_balance} more in wallet, or submit UPI payment proof for admin approval below.`}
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

            {/* Option B: Direct UPI Payment + Manual Admin Approval */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
              {/* Left: Laptop QR & Mobile UPI Deep Links */}
              <div className="md:col-span-5 rounded-2xl border-2 border-[#17143A] bg-white p-4 text-center space-y-2.5">
                <div className="inline-flex items-center gap-1 text-[10px] font-black uppercase text-[#5546FF]">
                  Scan QR (Laptop) / Tap App (Mobile)
                </div>

                {qrDataUrl ? (
                  <div className="mx-auto w-40 h-40 rounded-xl border-2 border-[#17143A] bg-white p-1.5 flex items-center justify-center">
                    <img src={qrDataUrl} alt={`Pay ₹${amountInr} via UPI QR`} className="w-full h-full" />
                  </div>
                ) : (
                  <div className="mx-auto w-40 h-40 rounded-xl bg-[#F4F2FF] flex items-center justify-center">
                    <Loader2 className="w-6 h-6 animate-spin text-[#5546FF]" />
                  </div>
                )}

                <div className="font-varen-display text-3xl text-[#17143A]">₹{amountInr}</div>

                <button
                  type="button"
                  onClick={handleCopyUpi}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-full border border-[#17143A] bg-[#F4F2FF] px-3 py-1 text-[11px] font-extrabold cursor-pointer hover:bg-[#BFFF0A]"
                >
                  {copiedUpi ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copiedUpi ? 'Copied!' : OWNER_UPI_ID}
                </button>

                <div className="pt-1 space-y-1.5">
                  <a
                    href={upiUrl}
                    className="flex w-full items-center justify-center gap-1.5 rounded-full bg-[#5546FF] px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-[#4335E0]"
                  >
                    <Smartphone className="h-3.5 w-3.5" /> Open UPI App (₹{amountInr})
                  </a>
                  <div className="grid grid-cols-3 gap-1 text-[10px] font-extrabold">
                    <a
                      href={`tez://upi/pay?${queryParams}`}
                      className="rounded-lg border border-[#17143A]/20 bg-[#F4F2FF] py-1 hover:bg-[#BFFF0A]"
                    >
                      GPay
                    </a>
                    <a
                      href={`phonepe://pay?${queryParams}`}
                      className="rounded-lg border border-[#17143A]/20 bg-[#F4F2FF] py-1 hover:bg-[#BFFF0A]"
                    >
                      PhonePe
                    </a>
                    <a
                      href={`paytmmp://pay?${queryParams}`}
                      className="rounded-lg border border-[#17143A]/20 bg-[#F4F2FF] py-1 hover:bg-[#BFFF0A]"
                    >
                      Paytm
                    </a>
                  </div>
                </div>
              </div>

              {/* Right: Screenshot Proof Upload Form */}
              <form onSubmit={handleSubmitProof} className="md:col-span-7 space-y-3">
                <div className="rounded-2xl border-2 border-[#17143A] bg-white p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase">
                      Step 2 • Upload Payment Screenshot
                    </span>
                    <span className="rounded-full bg-[#FFD426] border border-[#17143A] px-2 py-0.5 text-[9px] font-black">
                      Admin Verified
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
                    className="w-full rounded-2xl border-2 border-dashed border-[#5546FF] bg-[#F4F2FF] p-4 text-center hover:bg-[#C9C4FF]/40 transition cursor-pointer space-y-1.5"
                  >
                    {screenshotPreview ? (
                      <div className="space-y-1.5">
                        <img
                          src={screenshotPreview}
                          alt="UPI screenshot proof"
                          className="mx-auto max-h-28 rounded-xl border border-[#17143A]"
                        />
                        <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" /> {screenshotFile?.name} (Tap to
                          change)
                        </span>
                      </div>
                    ) : (
                      <>
                        <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-full bg-[#BFFF0A] border border-[#17143A]">
                          <Upload className="h-4 w-4" />
                        </div>
                        <p className="text-xs font-extrabold text-[#17143A]">
                          Upload Paid UPI Screenshot
                        </p>
                        <p className="text-[10px] font-semibold text-[#17143A]/65">
                          Show ₹{amountInr} paid to {OWNER_UPI_ID}. Admin approves within minutes!
                        </p>
                      </>
                    )}
                  </button>

                  <div>
                    <label className="block text-[10px] font-extrabold uppercase text-[#17143A]/70 mb-1">
                      UPI Ref / UTR Number (Recommended for fast approval)
                    </label>
                    <div className="relative">
                      <ImageIcon className="h-3.5 w-3.5 text-[#5546FF] absolute left-3 top-2.5" />
                      <input
                        type="text"
                        value={utrRef}
                        onChange={(e) => setUtrRef(e.target.value)}
                        placeholder="e.g. 432819746102"
                        className="w-full rounded-xl border border-[#17143A]/30 bg-[#F4F2FF] pl-8 pr-3 py-1.5 text-xs font-medium focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {errorMsg && (
                  <div className="rounded-xl border border-[#17143A] bg-[#FF5A3C]/20 px-3 py-2 text-[11px] font-extrabold text-[#17143A]">
                    {errorMsg}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || !screenshotFile}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full border-2 border-[#17143A] bg-[#BFFF0A] px-5 py-3 text-xs sm:text-sm font-black text-[#17143A] shadow-[4px_4px_0px_#17143A] hover:bg-[#d2ff4d] disabled:opacity-45 cursor-pointer transition"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Submitting Proof...
                    </>
                  ) : purpose === 'wallet_topup' ? (
                    `Submit ₹${amountInr} Proof for Wallet Credit →`
                  ) : (
                    `Submit ₹${amountInr} Proof for Approval →`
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
