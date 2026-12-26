import {
  Check,
  CheckCircle2,
  Copy,
  Image as ImageIcon,
  Loader2,
  Lock,
  Smartphone,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiUrl } from '../lib/apiClient';
import {
  OWNER_UPI_ID,
  OWNER_UPI_NAME,
  WalletTopupPack,
  buildUpiPaymentLink,
  recordSingleVideoUpiProof,
  topUpWalletViaUpiProof,
  unlockDownloadViaWallet,
} from '../lib/saasService';
import { CgProfile } from '../lib/saasService';

interface UpiPaymentModalProps {
  purpose: 'single_video_unlock' | 'wallet_topup';
  title: string;
  subtitle: string;
  amountInr: number;
  projectId?: string;
  projectTitle?: string;
  topupPackId?: WalletTopupPack['id'];
  onClose: () => void;
  onUnlocked: (unlockToken?: string, updatedProfile?: CgProfile) => void;
}

export const UpiPaymentModal: React.FC<UpiPaymentModalProps> = ({
  purpose,
  title,
  subtitle,
  amountInr,
  projectId,
  projectTitle,
  topupPackId,
  onClose,
  onUnlocked,
}) => {
  const { user, profile, setProfile } = useAuth();
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [utrRef, setUtrRef] = useState('');
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
  const [screenshotPreview, setScreenshotPreview] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [walletBusy, setWalletBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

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
    if (!screenshotFile) {
      setErrorMsg('Payment proof screenshot upload pannunga before downloading.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);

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
      const data = await res.json();
      if (!res.ok || !data.receiptId) {
        throw new Error(data.error || 'Screenshot verification failed');
      }

      let updatedProf: CgProfile | undefined = profile || undefined;
      if (user) {
        if (purpose === 'wallet_topup' && profile && topupPackId) {
          const topRes = await topUpWalletViaUpiProof({
            userId: user.id,
            currentProfile: profile,
            packId: topupPackId,
            utrRef: utrRef.trim(),
            screenshotName: data.screenshotName || screenshotFile.name,
          });
          if (topRes.profile) {
            setProfile(topRes.profile);
            updatedProf = topRes.profile;
          }
        } else if (purpose === 'single_video_unlock' && projectId) {
          await recordSingleVideoUpiProof({
            userId: user.id,
            projectId,
            projectTitle: projectTitle || 'Edited Reel',
            amountInr,
            utrRef: utrRef.trim(),
            screenshotName: data.screenshotName || screenshotFile.name,
          });
        }
      }

      onUnlocked(data.receiptId, updatedProf);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not verify payment screenshot');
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
              <Lock className="h-3 w-3" /> Strict UPI / Wallet Download Gate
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

        {/* Option A: Instant Wallet Unlock (when user already topped up wallet) */}
        {purpose === 'single_video_unlock' && profile && (
          <div
            className={`rounded-2xl border-2 border-[#17143A] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              canPayWallet ? 'bg-[#BFFF0A]' : 'bg-white'
            }`}
          >
            <div className="space-y-0.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-black uppercase">
                <Wallet className="h-4 w-4 text-[#5546FF]" />
                Creator Wallet Balance: ₹{profile.credits_balance}
              </div>
              <p className="text-[11px] font-semibold text-[#17143A]/80">
                {canPayWallet
                  ? `Instant 1-click unlock deducts ₹${amountInr} & downloads 1080p MP4 immediately.`
                  : `Need ₹${amountInr - profile.credits_balance} more in wallet, or pay directly via UPI below.`}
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

        {/* Option B: Direct UPI Payment (Laptop QR + Mobile App Links + Mandatory Screenshot Proof) */}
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

            {/* Mobile One-Tap UPI App Links */}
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
                <span className="rounded-full bg-[#FF7BCA] px-2 py-0.5 text-[9px] font-black">
                  Required Proof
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
                      Screenshot must show ₹{amountInr} paid to {OWNER_UPI_ID}
                    </p>
                  </>
                )}
              </button>

              <div>
                <label className="block text-[10px] font-extrabold uppercase text-[#17143A]/70 mb-1">
                  UPI Ref / UTR Last 6 Digits (Optional)
                </label>
                <div className="relative">
                  <ImageIcon className="h-3.5 w-3.5 text-[#5546FF] absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={utrRef}
                    onChange={(e) => setUtrRef(e.target.value)}
                    placeholder="e.g. 432819..."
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
                  <Loader2 className="h-4 w-4 animate-spin" /> Verifying Payment Proof...
                </>
              ) : purpose === 'wallet_topup' ? (
                `Verify Screenshot & Add to Wallet →`
              ) : (
                `Verify Payment Proof & Download MP4 →`
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
