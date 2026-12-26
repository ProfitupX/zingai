import {
  Activity,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Database,
  Film,
  HardDrive,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Wallet,
  XCircle,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { VarenButton } from '../components/VarenMotifs';
import { useAuth } from '../context/AuthContext';
import {
  LocalProjectSnapshot,
  deleteLocalProjectSnapshot,
  getLocalStorageStats,
  listLocalProjectSnapshots,
} from '../lib/localMediaStore';
import {
  CAPTIONGLOW_SETUP_SQL,
  CgPaymentProof,
  CgProjectLog,
  CgStylePreset,
  CgUsageEvent,
  deleteProjectLogFromSupabase,
  deleteStylePresetFromSupabase,
  fetchDashboardData,
} from '../lib/saasService';
import { ReelProject, StyleDNA } from '../types/timeline';
import { SaasRoute } from './LandingPage';

interface DashboardPageProps {
  onNavigate: (route: SaasRoute) => void;
  onOpenProjectInStudio: (project: ReelProject) => void;
  onApplyPresetInStudio: (style: StyleDNA) => void;
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return '0 KB';
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  onNavigate,
  onOpenProjectInStudio,
  onApplyPresetInStudio,
}) => {
  const { user, profile, schemaMissing, refreshProfile } = useAuth();
  const [projectLogs, setProjectLogs] = useState<CgProjectLog[]>([]);
  const [stylePresets, setStylePresets] = useState<CgStylePreset[]>([]);
  const [usageEvents, setUsageEvents] = useState<CgUsageEvent[]>([]);
  const [paymentProofs, setPaymentProofs] = useState<CgPaymentProof[]>([]);
  const [localProjects, setLocalProjects] = useState<LocalProjectSnapshot[]>([]);
  const [deviceStats, setDeviceStats] = useState({
    videoCount: 0,
    totalBytes: 0,
    projectCount: 0,
  });
  const [missingTables, setMissingTables] = useState(schemaMissing);
  const [copiedSql, setCopiedSql] = useState(false);

  const loadAll = async () => {
    setLocalProjects(listLocalProjectSnapshots());
    setDeviceStats(await getLocalStorageStats());
    if (user) {
      const dash = await fetchDashboardData(user.id);
      setProjectLogs(dash.projectLogs);
      setStylePresets(dash.stylePresets);
      setUsageEvents(dash.usageEvents);
      setPaymentProofs(dash.paymentProofs);
      setMissingTables(schemaMissing || dash.schemaMissing);
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, schemaMissing]);

  const handleCopySql = async () => {
    await navigator.clipboard.writeText(CAPTIONGLOW_SETUP_SQL);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 2500);
  };

  return (
    <div className="flex-1 overflow-y-auto overflow-x-hidden bg-[#F4F2FF] text-[#17143A]">
      {/* Top VAREN Header Banner */}
      <section className="bg-[#5546FF] text-white pt-24 sm:pt-28 pb-8 px-4 sm:px-6 lg:px-8 border-b-2 border-[#17143A]">
        <div className="mx-auto max-w-6xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#17143A] bg-[#BFFF0A] px-3 py-0.5 text-[10px] font-black uppercase text-[#17143A]">
              Pay-As-You-Go Studio Dashboard
            </span>
            <h1 className="font-varen-display text-3xl sm:text-5xl uppercase leading-none">
              HELLO, {profile?.full_name || user?.email?.split('@')[0] || 'CREATOR'}
            </h1>
            <p className="text-xs sm:text-sm text-white/85 font-medium">
              Videos &amp; MP4 exports run locally on your device. Preview edits free — unlock
              downloads anytime via UPI Wallet.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <VarenButton variant="pink" size="sm" onClick={() => onNavigate('pricing')}>
              Top Up Wallet
            </VarenButton>
            <VarenButton variant="lime" size="sm" onClick={() => onNavigate('studio')}>
              <span className="inline-flex items-center gap-1">
                <Plus className="h-3.5 w-3.5" /> New Short / Reel
              </span>
            </VarenButton>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* One-Click Schema Setup Alert if cg_* tables aren't created yet */}
        {missingTables && (
          <div className="rounded-[24px] border-2 border-[#17143A] bg-[#FFD426] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[5px_5px_0px_#17143A]">
            <div className="space-y-1 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 text-xs font-black uppercase text-[#17143A]">
                <Database className="h-4 w-4" /> Initialize Isolated Supabase `cg_*` Tables
              </div>
              <p className="text-xs font-medium text-[#17143A]/85">
                Copy and run our prefixed <code>cg_*</code> SQL migration in Supabase SQL Editor.
                All existing database tables remain completely untouched.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopySql}
                className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#17143A] bg-white px-4 py-2 text-xs font-extrabold text-[#17143A] hover:bg-[#BFFF0A] cursor-pointer"
              >
                {copiedSql ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedSql ? 'Copied SQL!' : 'Copy Setup SQL'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  await refreshProfile();
                  await loadAll();
                }}
                className="inline-flex items-center gap-1 rounded-full bg-[#17143A] px-3.5 py-2 text-xs font-extrabold text-white cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Recheck
              </button>
            </div>
          </div>
        )}

        {/* 4 Color-Blocked VAREN KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-[24px] border-2 border-[#17143A] bg-[#BFFF0A] p-5 shadow-[4px_4px_0px_#17143A] space-y-1.5">
            <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-[#17143A]/75">
              <Wallet className="h-3.5 w-3.5" /> Pay-Per-Video Wallet
            </span>
            <div className="font-varen-display text-4xl">₹{profile?.credits_balance ?? 0}</div>
            <span className="text-[11px] font-bold text-[#17143A]">No monthly lock-in</span>
          </div>

          <div className="rounded-[24px] border-2 border-[#17143A] bg-[#7FE3FF] p-5 shadow-[4px_4px_0px_#17143A] space-y-1.5">
            <span className="text-[10px] font-black uppercase tracking-wider text-[#17143A]/75">
              Reels Generated
            </span>
            <div className="font-varen-display text-4xl">{profile?.reels_created_count ?? 0}</div>
            <span className="text-[11px] font-bold text-[#17143A]">
              {profile?.exports_count ?? 0} MP4 exports rendered
            </span>
          </div>

          <div className="rounded-[24px] border-2 border-[#17143A] bg-[#FF7BCA] p-5 shadow-[4px_4px_0px_#17143A] space-y-1.5">
            <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-[#17143A]/75">
              <HardDrive className="h-3.5 w-3.5" /> On-Device Media Vault
            </span>
            <div className="font-varen-display text-4xl">{deviceStats.videoCount} Videos</div>
            <span className="text-[11px] font-bold text-[#17143A]">
              {formatBytes(deviceStats.totalBytes)} local storage
            </span>
          </div>

          <div className="rounded-[24px] border-2 border-[#17143A] bg-white p-5 shadow-[4px_4px_0px_#17143A] space-y-1.5">
            <span className="text-[10px] font-black uppercase tracking-wider text-[#5546FF]">
              Duration Rates
            </span>
            <div className="font-varen-display text-3xl text-[#5546FF]">₹29 / ₹49 / ₹79</div>
            <button
              type="button"
              onClick={() => onNavigate('pricing')}
              className="text-[11px] font-extrabold text-[#17143A] underline cursor-pointer"
            >
              View INR &amp; Global calculator →
            </button>
          </div>
        </div>

        {/* Main 2-Column Content */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Local Projects (Left 7 cols) */}
          <div className="lg:col-span-7 space-y-6">
            <div className="rounded-[26px] border-2 border-[#17143A] bg-white p-5 sm:p-6 shadow-[5px_5px_0px_#17143A] space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-varen-display text-2xl flex items-center gap-2 uppercase">
                  <Film className="h-5 w-5 text-[#5546FF]" />
                  Recent Local Reels ({localProjects.length})
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('studio')}
                  className="text-xs font-extrabold text-[#5546FF] hover:underline cursor-pointer"
                >
                  Open Studio →
                </button>
              </div>

              {localProjects.length === 0 ? (
                <div className="rounded-2xl border-2 border-dashed border-[#17143A]/25 bg-[#F4F2FF] p-6 text-center space-y-3">
                  <p className="text-xs font-bold text-[#17143A]/70">
                    No Reels saved on this device yet. Upload a clip in Shorts Studio!
                  </p>
                  <VarenButton variant="lime" size="sm" onClick={() => onNavigate('studio')}>
                    Create First Reel (₹29)
                  </VarenButton>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {localProjects.map((snap) => (
                    <div
                      key={snap.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border-2 border-[#17143A]/15 bg-[#F4F2FF] px-4 py-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold truncate">{snap.title}</div>
                        <div className="text-[11px] font-semibold text-[#17143A]/65">
                          {snap.durationSec.toFixed(1)}s • {snap.languageId} • {snap.templateName}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onOpenProjectInStudio(snap.project)}
                          className="inline-flex items-center gap-1 rounded-full bg-[#17143A] px-3.5 py-1.5 text-[11px] font-extrabold text-[#BFFF0A] hover:bg-[#5546FF] hover:text-white transition cursor-pointer"
                        >
                          Edit <ArrowRight className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            deleteLocalProjectSnapshot(snap.id);
                            loadAll();
                          }}
                          className="p-1.5 text-[#17143A]/50 hover:text-[#FF5A3C] cursor-pointer"
                          title="Delete local snapshot"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {projectLogs.length > 0 && (
              <div className="rounded-[26px] border-2 border-[#17143A] bg-white p-5 sm:p-6 shadow-[5px_5px_0px_#17143A] space-y-3">
                <h2 className="font-varen-display text-xl uppercase">
                  Supabase Reel Metadata Logs
                </h2>
                <div className="space-y-2">
                  {projectLogs.map((log) => (
                    <div
                      key={log.id}
                      className="flex items-center justify-between rounded-xl border border-[#17143A]/15 bg-[#F4F2FF] px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0 pr-2">
                        <span className="font-extrabold">{log.title}</span>
                        <span className="text-[#17143A]/65 ml-2 font-medium">
                          {log.duration_sec}s • {log.word_count} words •{' '}
                          <span className="uppercase font-extrabold text-[#5546FF]">{log.status}</span>
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!user) return;
                          await deleteProjectLogFromSupabase(user.id, log.id);
                          loadAll();
                        }}
                        className="text-[#17143A]/50 hover:text-[#FF5A3C] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right 5 cols: Cloned Styles + Ledger */}
          <div className="lg:col-span-5 space-y-6">
            <div className="rounded-[26px] border-2 border-[#17143A] bg-white p-5 sm:p-6 shadow-[5px_5px_0px_#17143A] space-y-3">
              <h2 className="font-varen-display text-2xl flex items-center gap-2 uppercase">
                <Sparkles className="h-5 w-5 text-[#5546FF]" />
                Saved Global Style Presets ({stylePresets.length})
              </h2>
              {stylePresets.length === 0 ? (
                <p className="text-xs font-medium text-[#17143A]/65">
                  Customize captions &amp; worldwide editing styles inside Studio to save presets
                  across devices.
                </p>
              ) : (
                <div className="space-y-2">
                  {stylePresets.map((preset) => (
                    <div
                      key={preset.id}
                      className="flex items-center justify-between rounded-2xl border border-[#17143A]/20 bg-[#C9C4FF]/45 px-3.5 py-2.5 text-xs"
                    >
                      <span className="font-extrabold truncate pr-2">{preset.preset_name}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onApplyPresetInStudio(preset.style_json);
                            onNavigate('studio');
                          }}
                          className="rounded-full bg-[#17143A] px-3 py-1 text-[10px] font-extrabold text-[#BFFF0A] cursor-pointer"
                        >
                          Use Style
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!user) return;
                            await deleteStylePresetFromSupabase(user.id, preset.id);
                            loadAll();
                          }}
                          className="text-[#17143A]/50 hover:text-[#FF5A3C] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-[26px] border-2 border-[#17143A] bg-white p-5 sm:p-6 shadow-[5px_5px_0px_#17143A] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-varen-display text-2xl flex items-center gap-2 uppercase">
                  <Wallet className="h-5 w-5 text-[#5546FF]" />
                  My UPI Payment Approvals ({paymentProofs.length})
                </h2>
                <button
                  type="button"
                  onClick={async () => {
                    await refreshProfile();
                    await loadAll();
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-[#17143A] bg-[#F4F2FF] px-2.5 py-1 text-[10px] font-extrabold hover:bg-[#BFFF0A] cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" /> Refresh
                </button>
              </div>
              {paymentProofs.length === 0 ? (
                <p className="text-xs font-medium text-[#17143A]/65">
                  UPI screenshots uploaded for Wallet Top-Up or Video Unlock appear here with live approval status.
                </p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {paymentProofs.map((proof) => (
                    <div
                      key={proof.id}
                      className="rounded-xl border border-[#17143A]/15 bg-[#F4F2FF] px-3 py-2 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold truncate">
                          {proof.purpose === 'wallet_topup'
                            ? `Wallet Top-Up ₹${proof.amount_inr}`
                            : `Reel Unlock • ${proof.project_title || 'Video'} (₹${proof.amount_inr})`}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border border-[#17143A] px-2 py-0.5 text-[10px] font-black uppercase shrink-0 ${
                            proof.status === 'approved' || proof.status === 'verified_auto'
                              ? 'bg-[#BFFF0A] text-[#17143A]'
                              : proof.status === 'rejected'
                                ? 'bg-[#FF5A3C] text-white'
                                : 'bg-[#FFD426] text-[#17143A]'
                          }`}
                        >
                          {proof.status === 'approved' || proof.status === 'verified_auto' ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : proof.status === 'rejected' ? (
                            <XCircle className="h-3 w-3" />
                          ) : (
                            <Clock className="h-3 w-3" />
                          )}
                          {proof.status === 'verified_auto' ? 'Approved' : proof.status}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[10px] font-semibold text-[#17143A]/65">
                        <span>{proof.utr_ref ? `UTR: ${proof.utr_ref}` : proof.screenshot_name}</span>
                        <span>{new Date(proof.created_at).toLocaleDateString()}</span>
                      </div>
                      {proof.admin_note && proof.status !== 'pending' && (
                        <div className="text-[10px] font-bold text-[#5546FF]">
                          Note: {proof.admin_note}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-[26px] border-2 border-[#17143A] bg-white p-5 sm:p-6 shadow-[5px_5px_0px_#17143A] space-y-3">
              <h2 className="font-varen-display text-2xl flex items-center gap-2 uppercase">
                <Activity className="h-5 w-5 text-[#FF5A3C]" />
                Wallet &amp; Usage Ledger
              </h2>
              {usageEvents.length === 0 ? (
                <p className="text-xs font-medium text-[#17143A]/65">
                  Recent pay-per-video ₹ charges, welcome bonus &amp; exports appear here.
                </p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {usageEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-center justify-between border-b border-[#17143A]/10 pb-2 text-xs gap-2"
                    >
                      <span className="font-semibold text-[#17143A]/85 truncate">
                        {ev.description}
                      </span>
                      <span
                        className={`font-mono font-extrabold shrink-0 ${
                          ev.credits_delta > 0
                            ? 'text-emerald-700'
                            : ev.credits_delta < 0
                              ? 'text-[#FF5A3C]'
                              : 'text-[#5546FF]'
                        }`}
                      >
                        {ev.credits_delta > 0
                          ? `+₹${ev.credits_delta}`
                          : ev.credits_delta < 0
                            ? `-₹${Math.abs(ev.credits_delta)}`
                            : 'SYNC'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
