import { Check, Copy, Database, HardDrive, LogOut, Save, Trash2, User, Wallet } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { VarenButton } from '../components/VarenMotifs';
import { useAuth } from '../context/AuthContext';
import { clearAllLocalVideos, getLocalStorageStats } from '../lib/localMediaStore';
import { CAPTIONGLOW_SETUP_SQL, updateCgProfileName } from '../lib/saasService';
import { SaasRoute } from './LandingPage';

interface SettingsPageProps {
  onNavigate: (route: SaasRoute) => void;
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return '0 KB';
}

export const SettingsPage: React.FC<SettingsPageProps> = ({ onNavigate }) => {
  const { user, profile, setProfile, schemaMissing, signOut } = useAuth();
  const [fullName, setFullName] = useState(profile?.full_name || '');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [copiedSql, setCopiedSql] = useState(false);
  const [deviceStats, setDeviceStats] = useState({
    videoCount: 0,
    totalBytes: 0,
    projectCount: 0,
  });

  useEffect(() => {
    setFullName(profile?.full_name || '');
  }, [profile]);

  const loadStorage = async () => {
    setDeviceStats(await getLocalStorageStats());
  };

  useEffect(() => {
    loadStorage();
  }, []);

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    setMsg(null);
    const res = await updateCgProfileName(user.id, fullName);
    setSaving(false);
    if (res.profile) {
      setProfile(res.profile);
      setMsg('Profile updated in Supabase!');
    } else if (res.error) {
      setMsg(res.error);
    }
  };

  const handleClearLocalVideos = async () => {
    await clearAllLocalVideos();
    await loadStorage();
    setMsg('Cleared cached local video blobs from your browser IndexedDB.');
  };

  const handleCopySql = async () => {
    await navigator.clipboard.writeText(CAPTIONGLOW_SETUP_SQL);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 2500);
  };

  return (
    <div className="flex-1 overflow-y-auto overflow-x-hidden bg-[#F4F2FF] text-[#17143A]">
      <section className="bg-[#5546FF] text-white pt-24 sm:pt-28 pb-8 px-4 sm:px-6 lg:px-8 border-b-2 border-[#17143A]">
        <div className="mx-auto max-w-4xl">
          <span className="inline-flex rounded-full border border-[#17143A] bg-[#BFFF0A] px-3 py-0.5 text-[10px] font-black uppercase text-[#17143A]">
            Creator Settings
          </span>
          <h1 className="font-varen-display text-3xl sm:text-5xl uppercase mt-2">
            ACCOUNT, PAY-PER-VIDEO WALLET &amp; STORAGE
          </h1>
        </div>
      </section>

      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {msg && (
          <div className="rounded-2xl border-2 border-[#17143A] bg-[#BFFF0A] px-4 py-2.5 text-xs font-extrabold text-[#17143A] shadow-[3px_3px_0px_#17143A]">
            {msg}
          </div>
        )}

        {/* Profile & Pay-Per-Video Wallet Card */}
        <div className="rounded-[26px] border-2 border-[#17143A] bg-white p-5 sm:p-6 shadow-[5px_5px_0px_#17143A] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-varen-display text-2xl flex items-center gap-2 uppercase">
              <User className="h-5 w-5 text-[#5546FF]" />
              Creator Profile &amp; Wallet
            </h2>
            <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#17143A] bg-[#BFFF0A] px-3.5 py-1 text-xs font-black">
              <Wallet className="h-3.5 w-3.5" /> Pay-Per-Video • Balance ₹{profile?.credits_balance ?? 0}
            </span>
          </div>

          <form onSubmit={handleSaveName} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Your creator or agency name"
              className="sm:col-span-5 rounded-2xl border-2 border-[#17143A] bg-[#F4F2FF] px-3.5 py-2 text-sm font-medium focus:bg-white focus:outline-none"
            />
            <input
              type="text"
              disabled
              value={user?.email || ''}
              className="sm:col-span-4 rounded-2xl border-2 border-[#17143A]/30 bg-[#F4F2FF] px-3.5 py-2 text-sm text-[#17143A]/60"
            />
            <button
              type="submit"
              disabled={saving}
              className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 rounded-full border-2 border-[#17143A] bg-[#17143A] px-4 py-2 text-xs font-extrabold text-[#BFFF0A] hover:bg-[#5546FF] hover:text-white transition cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Saving...' : 'Save Name'}
            </button>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t-2 border-[#F4F2FF]">
            <p className="text-xs font-semibold text-[#17143A]/75">
              Pricing Model: <strong className="text-[#17143A]">₹29 (≤30s)</strong> •{' '}
              <strong className="text-[#17143A]">₹49 (30–45s)</strong> •{' '}
              <strong className="text-[#17143A]">₹79 (45–60s)</strong>
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <VarenButton variant="pink" size="sm" onClick={() => onNavigate('pricing')}>
                Top Up Wallet
              </VarenButton>
              <button
                type="button"
                onClick={async () => {
                  await signOut();
                  onNavigate('home');
                }}
                className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#17143A] bg-white px-4 py-2 text-xs font-extrabold text-[#FF5A3C] hover:bg-[#FF5A3C] hover:text-white transition cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" /> Sign Out
              </button>
            </div>
          </div>
        </div>

        {/* Device Local Storage Privacy Card */}
        <div className="rounded-[26px] border-2 border-[#17143A] bg-[#C9C4FF] p-5 sm:p-6 shadow-[5px_5px_0px_#17143A] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-varen-display text-2xl flex items-center gap-2 uppercase">
              <HardDrive className="h-5 w-5 text-[#17143A]" />
              Local Device Media Storage
            </h2>
            <span className="rounded-full border border-[#17143A] bg-white px-3 py-0.5 text-xs font-black">
              {deviceStats.videoCount} videos • {formatBytes(deviceStats.totalBytes)}
            </span>
          </div>
          <p className="text-xs sm:text-sm font-medium text-[#17143A]/85 leading-relaxed">
            Raw videos and final MP4 files live inside your browser IndexedDB on this laptop/phone
            only. They never incur cloud bandwidth costs.
          </p>
          <button
            type="button"
            onClick={handleClearLocalVideos}
            className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#17143A] bg-white px-4 py-2 text-xs font-extrabold text-[#FF5A3C] hover:bg-[#17143A] hover:text-white transition cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" /> Clear Cached Local Videos
          </button>
        </div>

        {/* Isolated Supabase Schema SQL Card */}
        <div className="rounded-[26px] border-2 border-[#17143A] bg-white p-5 sm:p-6 shadow-[5px_5px_0px_#17143A] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-varen-display text-xl flex items-center gap-2 uppercase">
                <Database className="h-5 w-5 text-[#5546FF]" />
                Isolated Supabase Migration (`cg_*` Prefix)
              </h2>
              <p className="text-xs font-semibold text-[#17143A]/70">
                Status: {schemaMissing ? 'Run SQL in Supabase Dashboard' : 'Connected & Isolated'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopySql}
              className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#17143A] bg-[#BFFF0A] px-4 py-2 text-xs font-extrabold text-[#17143A] cursor-pointer"
            >
              {copiedSql ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedSql ? 'Copied SQL!' : 'Copy cg_* Migration SQL'}
            </button>
          </div>
          <pre className="max-h-48 overflow-auto rounded-2xl border-2 border-[#17143A] bg-[#17143A] p-3.5 text-[10px] font-mono text-[#7FE3FF]">
            {CAPTIONGLOW_SETUP_SQL}
          </pre>
        </div>
      </div>
    </div>
  );
};
