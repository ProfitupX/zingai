import {
  Activity,
  AlertTriangle,
  Ban,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Database,
  ExternalLink,
  Film,
  IndianRupee,
  KeyRound,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Unlock,
  Users,
  Wallet,
  X,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { VarenButton } from '../components/VarenMotifs';
import { apiUrl } from '../lib/apiClient';
import {
  CAPTIONGLOW_SETUP_SQL,
  CgPaymentProof,
  CgProfile,
  CgProjectLog,
  CgUsageEvent,
  CgVideoUnlock,
  OWNER_UPI_ID,
} from '../lib/saasService';
import { SaasRoute } from './LandingPage';

interface AdminStatusResponse {
  ok: boolean;
  hasServiceRole: boolean;
  supabaseUrl: string;
  schemaMissing: boolean;
  error?: string;
}

interface AdminStats {
  totalUsers: number;
  newUsersToday: number;
  blockedUsers: number;
  pendingProofsCount: number;
  pendingAmountInr: number;
  approvedProofsCount: number;
  approvedRevenueInr: number;
  rejectedProofsCount: number;
  totalWalletHeldInr: number;
  totalReelsGenerated: number;
  totalExports: number;
  waitlistCount: number;
}

interface AdminOverviewData {
  stats: AdminStats;
  proofs: CgPaymentProof[];
  users: CgProfile[];
  unlocks: CgVideoUnlock[];
  reels: (CgProjectLog & { user_email?: string })[];
  events: (CgUsageEvent & { user_email?: string })[];
  waitlist: { id: string; email: string; use_case: string; created_at: string }[];
}

interface AdminPanelPageProps {
  onNavigate: (route: SaasRoute) => void;
}

export const AdminPanelPage: React.FC<AdminPanelPageProps> = ({ onNavigate }) => {
  const [status, setStatus] = useState<AdminStatusResponse | null>(null);
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'payments' | 'users' | 'reels' | 'ledger'>('payments');
  const [proofFilter, setProofFilter] = useState<'pending' | 'approved' | 'rejected' | 'all'>('pending');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedSql, setCopiedSql] = useState(false);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Per-proof review inputs
  const [creditOverrides, setCreditOverrides] = useState<Record<string, string>>({});
  const [adminNotes, setAdminNotes] = useState<Record<string, string>>({});

  // Lightbox screenshot zoom modal
  const [zoomProof, setZoomProof] = useState<CgPaymentProof | null>(null);

  // Manual wallet adjust modal
  const [walletUser, setWalletUser] = useState<CgProfile | null>(null);
  const [walletAction, setWalletAction] = useState<'credit' | 'debit'>('credit');
  const [walletAmount, setWalletAmount] = useState<number>(100);
  const [walletNote, setWalletNote] = useState<string>('Manual owner adjustment');
  const [walletBusy, setWalletBusy] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const stRes = await fetch(apiUrl('/api/admin/status'));
      const stData = (await stRes.json()) as AdminStatusResponse;
      if (!stRes.ok) {
        throw new Error((stData as unknown as { error?: string }).error || 'Admin API unavailable');
      }
      setStatus(stData);

      if (stData.hasServiceRole && !stData.schemaMissing) {
        const ovRes = await fetch(apiUrl('/api/admin/overview'));
        const ovData = await ovRes.json();
        if (!ovRes.ok) {
          throw new Error(ovData.error || 'Failed to load admin overview');
        }
        setOverview(ovData as AdminOverviewData);
      } else {
        setOverview(null);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to connect to Local Admin API');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const handleCopySql = async () => {
    await navigator.clipboard.writeText(CAPTIONGLOW_SETUP_SQL);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 2500);
  };

  const handleApproveProof = async (proof: CgPaymentProof) => {
    setActionBusyId(proof.id);
    setErrorMsg(null);
    try {
      const overrideVal = Number(creditOverrides[proof.id] || '');
      const approvedCreditInr =
        proof.purpose === 'wallet_topup' && Number.isFinite(overrideVal) && overrideVal > 0
          ? overrideVal
          : undefined;

      const res = await fetch(apiUrl(`/api/admin/proofs/${proof.id}/approve`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminNote: adminNotes[proof.id] || 'Verified & Approved by Owner',
          approvedCreditInr,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Approve failed');
      showToast(
        proof.purpose === 'wallet_topup'
          ? `Approved ₹${proof.amount_inr} → Wallet credited for ${proof.user_email || 'user'}!`
          : `Approved ₹${proof.amount_inr} MP4 unlock for ${proof.user_email || 'user'}!`
      );
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to approve proof');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleRejectProof = async (proof: CgPaymentProof) => {
    setActionBusyId(proof.id);
    setErrorMsg(null);
    try {
      const res = await fetch(apiUrl(`/api/admin/proofs/${proof.id}/reject`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminNote:
            adminNotes[proof.id]?.trim() || 'Payment not received on UPI / screenshot unclear',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Reject failed');
      showToast(`Rejected payment proof #${proof.id.slice(0, 8)}`);
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to reject proof');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleWalletAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!walletUser) return;
    setWalletBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(apiUrl(`/api/admin/users/${walletUser.id}/wallet`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: walletAction,
          amountInr: walletAmount,
          note: walletNote,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Wallet adjustment failed');
      showToast(
        `${walletAction === 'credit' ? '+Credited' : '-Debited'} ₹${walletAmount} for ${
          walletUser.email
        }`
      );
      setWalletUser(null);
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Wallet update failed');
    } finally {
      setWalletBusy(false);
    }
  };

  const handleToggleBlock = async (u: CgProfile) => {
    setActionBusyId(u.id);
    try {
      const res = await fetch(apiUrl(`/api/admin/users/${u.id}/block`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isBlocked: !u.is_blocked }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update status');
      showToast(`${u.email} ${!u.is_blocked ? 'blocked' : 'unblocked'}`);
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to toggle block');
    } finally {
      setActionBusyId(null);
    }
  };

  const filteredProofs = useMemo(() => {
    const list = overview?.proofs || [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((p) => {
      if (proofFilter !== 'all') {
        if (proofFilter === 'approved') {
          if (p.status !== 'approved' && p.status !== 'verified_auto') return false;
        } else if (p.status !== proofFilter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        (p.user_email || '').toLowerCase().includes(q) ||
        (p.user_name || '').toLowerCase().includes(q) ||
        (p.utr_ref || '').toLowerCase().includes(q) ||
        (p.project_title || '').toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q)
      );
    });
  }, [overview?.proofs, proofFilter, searchQuery]);

  const filteredUsers = useMemo(() => {
    const list = overview?.users || [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (u) =>
        u.email.toLowerCase().includes(q) ||
        (u.full_name || '').toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q)
    );
  }, [overview?.users, searchQuery]);

  const stats = overview?.stats;

  return (
    <div className="flex-1 overflow-y-auto overflow-x-hidden bg-[#F4F2FF] text-[#17143A]">
      {/* Owner Local Admin Header */}
      <section className="bg-[#17143A] text-white pt-24 sm:pt-28 pb-8 px-4 sm:px-6 lg:px-8 border-b-2 border-[#17143A]">
        <div className="mx-auto max-w-7xl flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#17143A] bg-[#BFFF0A] px-3 py-0.5 text-[10px] font-black uppercase text-[#17143A]">
              <ShieldCheck className="h-3.5 w-3.5" /> Owner Local Only • Admin Console
            </span>
            <h1 className="font-varen-display text-3xl sm:text-5xl uppercase leading-none">
              ZINGAI PAYMENTS &amp; USERS ADMIN
            </h1>
            <p className="text-xs sm:text-sm text-white/80 font-medium">
              Approve UPI proofs (<strong>{OWNER_UPI_ID}</strong>), credit verified Creator
              Wallets, inspect user activity, and manage access locally. Not exposed in public SaaS builds.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <VarenButton variant="lime" size="sm" onClick={loadAll}>
              <span className="inline-flex items-center gap-1.5">
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                Refresh Live DB
              </span>
            </VarenButton>
            <VarenButton variant="pink" size="sm" onClick={() => onNavigate('promo_maker')}>
              <span className="inline-flex items-center gap-1">
                <Sparkles className="h-3.5 w-3.5" /> Promo &amp; Logo Kit
              </span>
            </VarenButton>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-7 space-y-6">
        {toastMsg && (
          <div className="rounded-2xl border-2 border-[#17143A] bg-[#BFFF0A] px-4 py-3 text-xs sm:text-sm font-black shadow-[4px_4px_0px_#17143A] flex items-center justify-between">
            <span>✓ {toastMsg}</span>
            <button type="button" onClick={() => setToastMsg(null)} className="cursor-pointer">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-2xl border-2 border-[#17143A] bg-[#FF5A3C]/20 px-4 py-3 text-xs font-extrabold flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-[#FF5A3C] shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Setup Guide if Service Role Key or Updated SQL Migration isn't ready yet */}
        {status && (!status.hasServiceRole || status.schemaMissing) && (
          <div className="rounded-[26px] border-2 border-[#17143A] bg-[#FFD426] p-5 sm:p-6 shadow-[6px_6px_0px_#17143A] space-y-4">
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
              <div className="space-y-2 max-w-3xl">
                <div className="inline-flex items-center gap-1.5 text-xs font-black uppercase">
                  <KeyRound className="h-4 w-4" /> One-Time Local Admin Setup
                </div>
                {!status.hasServiceRole && (
                  <div className="rounded-xl border border-[#17143A] bg-white p-3.5 text-xs space-y-1.5">
                    <p className="font-black text-[#5546FF]">
                      1. Add Supabase Secret / Service Role Key to your local <code>.env</code> file:
                    </p>
                    <pre className="rounded-lg bg-[#17143A] text-[#BFFF0A] px-3 py-2 text-[11px] overflow-x-auto">
                      SUPABASE_SERVICE_ROLE_KEY=paste_your_supabase_secret_or_service_role_key_here
                    </pre>
                    <p className="text-[11px] font-semibold text-[#17143A]/75">
                      Find it in Supabase Dashboard → Project Settings → API Keys (strictly stays on
                      your local PC in <code>.env</code>, never pushed to GitHub or hosted frontend). Restart{' '}
                      <code>npm run dev:local</code> after saving!
                    </p>
                  </div>
                )}
                {(status.schemaMissing || !status.ok) && (
                  <div className="rounded-xl border border-[#17143A] bg-white p-3.5 text-xs space-y-2">
                    <p className="font-black text-[#5546FF]">
                      2. Run the updated idempotent SQL migration in Supabase SQL Editor:
                    </p>
                    <p className="text-[11px] font-semibold text-[#17143A]/75">
                      Adds <code>cg_video_unlocks</code>, wallet protection trigger, atomic{' '}
                      <code>spend_wallet_for_video</code> RPC, and manual payment review fields to{' '}
                      <code>cg_payment_proofs</code>.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopySql}
                        className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#17143A] bg-[#BFFF0A] px-4 py-1.5 text-xs font-black cursor-pointer"
                      >
                        {copiedSql ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        {copiedSql ? 'Copied Setup SQL!' : 'Copy Full SQL Migration'}
                      </button>
                      <button
                        type="button"
                        onClick={loadAll}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#17143A] px-4 py-1.5 text-xs font-black text-white cursor-pointer"
                      >
                        <Database className="h-3.5 w-3.5" /> Recheck Connection
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 4 Admin KPI Cards */}
        {stats && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div
              className={`rounded-[24px] border-2 border-[#17143A] p-5 shadow-[4px_4px_0px_#17143A] space-y-1 ${
                stats.pendingProofsCount > 0 ? 'bg-[#FFD426]' : 'bg-white'
              }`}
            >
              <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider">
                <Clock className="h-3.5 w-3.5" /> Pending UPI Approvals
              </span>
              <div className="font-varen-display text-4xl">{stats.pendingProofsCount}</div>
              <span className="text-[11px] font-bold">
                ₹{stats.pendingAmountInr.toLocaleString('en-IN')} waiting verification
              </span>
            </div>

            <div className="rounded-[24px] border-2 border-[#17143A] bg-[#BFFF0A] p-5 shadow-[4px_4px_0px_#17143A] space-y-1">
              <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider">
                <IndianRupee className="h-3.5 w-3.5" /> Approved Revenue
              </span>
              <div className="font-varen-display text-4xl">
                ₹{stats.approvedRevenueInr.toLocaleString('en-IN')}
              </div>
              <span className="text-[11px] font-bold">
                {stats.approvedProofsCount} approved • {stats.rejectedProofsCount} rejected
              </span>
            </div>

            <div className="rounded-[24px] border-2 border-[#17143A] bg-[#7FE3FF] p-5 shadow-[4px_4px_0px_#17143A] space-y-1">
              <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider">
                <Users className="h-3.5 w-3.5" /> Total SaaS Users
              </span>
              <div className="font-varen-display text-4xl">{stats.totalUsers}</div>
              <span className="text-[11px] font-bold">
                +{stats.newUsersToday} today • {stats.blockedUsers} blocked
              </span>
            </div>

            <div className="rounded-[24px] border-2 border-[#17143A] bg-[#FF7BCA] p-5 shadow-[4px_4px_0px_#17143A] space-y-1">
              <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider">
                <Wallet className="h-3.5 w-3.5" /> User Wallets &amp; Reels
              </span>
              <div className="font-varen-display text-4xl">
                ₹{stats.totalWalletHeldInr.toLocaleString('en-IN')}
              </div>
              <span className="text-[11px] font-bold">
                {stats.totalReelsGenerated} reels • {stats.totalExports} exports
              </span>
            </div>
          </div>
        )}

        {/* Navigation Tabs + Search */}
        {overview && (
          <div className="space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    {
                      id: 'payments',
                      label: `Payment Approvals (${stats?.pendingProofsCount ?? 0} Pending)`,
                      icon: Clock,
                    },
                    {
                      id: 'users',
                      label: `Users & Wallets (${overview.users.length})`,
                      icon: Users,
                    },
                    {
                      id: 'reels',
                      label: `Unlocks & Reels (${overview.unlocks.length})`,
                      icon: Film,
                    },
                    {
                      id: 'ledger',
                      label: `Ledger & Waitlist (${overview.waitlist.length})`,
                      icon: Activity,
                    },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`inline-flex items-center gap-1.5 rounded-full border-2 border-[#17143A] px-4 py-2 text-xs font-black transition cursor-pointer ${
                        activeTab === tab.id
                          ? 'bg-[#17143A] text-[#BFFF0A] shadow-[3px_3px_0px_#5546FF]'
                          : 'bg-white text-[#17143A] hover:bg-[#C9C4FF]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {(activeTab === 'payments' || activeTab === 'users') && (
                <div className="relative w-full md:w-72">
                  <Search className="h-3.5 w-3.5 text-[#5546FF] absolute left-3.5 top-3" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search email, name, UTR..."
                    className="w-full rounded-full border-2 border-[#17143A] bg-white pl-9 pr-4 py-2 text-xs font-semibold focus:outline-none"
                  />
                </div>
              )}
            </div>

            {/* TAB 1: PAYMENT PROOFS QUEUE */}
            {activeTab === 'payments' && (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  {(['pending', 'approved', 'rejected', 'all'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setProofFilter(f)}
                      className={`rounded-full border border-[#17143A] px-3 py-1 text-[11px] font-black uppercase cursor-pointer ${
                        proofFilter === f ? 'bg-[#BFFF0A]' : 'bg-white hover:bg-[#C9C4FF]/50'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>

                {filteredProofs.length === 0 ? (
                  <div className="rounded-[24px] border-2 border-[#17143A] bg-white p-10 text-center text-sm font-bold text-[#17143A]/65">
                    No {proofFilter === 'all' ? '' : proofFilter} payment proofs found.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredProofs.map((proof) => {
                      const isPending = proof.status === 'pending';
                      const isBusy = actionBusyId === proof.id;
                      const defaultCredit = proof.credit_amount_inr || proof.amount_inr;

                      return (
                        <div
                          key={proof.id}
                          className="rounded-[24px] border-2 border-[#17143A] bg-white p-4 sm:p-5 shadow-[5px_5px_0px_#17143A] grid grid-cols-1 lg:grid-cols-12 gap-4 items-center"
                        >
                          {/* Screenshot Preview */}
                          <div className="lg:col-span-3 flex items-center gap-3">
                            {proof.screenshot_data_url ? (
                              <button
                                type="button"
                                onClick={() => setZoomProof(proof)}
                                className="group relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl border-2 border-[#17143A] bg-[#17143A] cursor-pointer"
                                title="Click to zoom payment screenshot"
                              >
                                <img
                                  src={proof.screenshot_data_url}
                                  alt="UPI receipt"
                                  className="h-full w-full object-cover group-hover:scale-105 transition"
                                />
                                <span className="absolute bottom-1 right-1 rounded-full bg-[#17143A]/85 p-1 text-[#BFFF0A]">
                                  <ZoomIn className="h-3.5 w-3.5" />
                                </span>
                              </button>
                            ) : (
                              <div className="h-24 w-24 shrink-0 rounded-2xl border-2 border-dashed border-[#17143A]/30 bg-[#F4F2FF] flex items-center justify-center text-[10px] font-bold text-center p-2">
                                {proof.screenshot_name}
                              </div>
                            )}
                            <div className="min-w-0 space-y-1">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full border border-[#17143A] px-2.5 py-0.5 text-[10px] font-black uppercase ${
                                  proof.status === 'pending'
                                    ? 'bg-[#FFD426]'
                                    : proof.status === 'rejected'
                                      ? 'bg-[#FF5A3C] text-white'
                                      : 'bg-[#BFFF0A]'
                                }`}
                              >
                                {proof.status === 'verified_auto' ? 'approved' : proof.status}
                              </span>
                              <div className="font-varen-display text-2xl">₹{proof.amount_inr}</div>
                              <div className="text-[11px] font-extrabold text-[#5546FF] uppercase">
                                {proof.purpose === 'wallet_topup'
                                  ? `Wallet Credit (+₹${defaultCredit})`
                                  : 'Single Reel Unlock'}
                              </div>
                            </div>
                          </div>

                          {/* User & UTR Metadata */}
                          <div className="lg:col-span-4 space-y-1 text-xs">
                            <div className="font-black text-sm truncate">
                              {proof.user_name || 'Creator'}{' '}
                              <span className="font-semibold text-[#5546FF]">
                                ({proof.user_email || proof.user_id.slice(0, 8)})
                              </span>
                            </div>
                            <div className="font-semibold text-[#17143A]/75">
                              UTR / Ref:{' '}
                              <code className="rounded bg-[#F4F2FF] px-1.5 py-0.5 font-mono font-bold">
                                {proof.utr_ref || 'Not entered'}
                              </code>
                            </div>
                            {proof.project_title && (
                              <div className="font-semibold text-[#17143A]/75 truncate">
                                Reel: <strong>{proof.project_title}</strong> ({proof.project_id})
                              </div>
                            )}
                            <div className="text-[11px] font-medium text-[#17143A]/60">
                              Submitted: {new Date(proof.created_at).toLocaleString()} • File:{' '}
                              {proof.screenshot_name}
                            </div>
                            {proof.admin_note && !isPending && (
                              <div className="text-[11px] font-bold text-[#5546FF]">
                                Review Note: {proof.admin_note}
                              </div>
                            )}
                          </div>

                          {/* Admin Review Controls */}
                          <div className="lg:col-span-5 flex flex-col gap-2">
                            {isPending ? (
                              <>
                                <div className="flex flex-wrap gap-2">
                                  {proof.purpose === 'wallet_topup' && (
                                    <div className="flex items-center rounded-xl border border-[#17143A] bg-[#F4F2FF] px-2.5 py-1 text-xs">
                                      <span className="font-bold mr-1">Credit ₹:</span>
                                      <input
                                        type="number"
                                        min={1}
                                        value={creditOverrides[proof.id] ?? String(defaultCredit)}
                                        onChange={(e) =>
                                          setCreditOverrides((prev) => ({
                                            ...prev,
                                            [proof.id]: e.target.value,
                                          }))
                                        }
                                        className="w-20 bg-transparent font-black focus:outline-none"
                                      />
                                    </div>
                                  )}
                                  <input
                                    type="text"
                                    value={adminNotes[proof.id] || ''}
                                    onChange={(e) =>
                                      setAdminNotes((prev) => ({
                                        ...prev,
                                        [proof.id]: e.target.value,
                                      }))
                                    }
                                    placeholder="Admin note / rejection reason..."
                                    className="flex-1 min-w-[160px] rounded-xl border border-[#17143A]/40 bg-[#F4F2FF] px-3 py-1.5 text-xs font-medium focus:bg-white focus:outline-none"
                                  />
                                </div>
                                <div className="flex flex-wrap gap-2">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleApproveProof(proof)}
                                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full border-2 border-[#17143A] bg-[#BFFF0A] px-4 py-2 text-xs font-black hover:bg-[#d2ff4d] disabled:opacity-50 cursor-pointer"
                                  >
                                    <CheckCircle2 className="h-4 w-4" />
                                    {proof.purpose === 'wallet_topup'
                                      ? 'Approve & Credit Wallet'
                                      : 'Approve & Unlock MP4'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleRejectProof(proof)}
                                    className="inline-flex items-center justify-center gap-1 rounded-full border-2 border-[#17143A] bg-[#FF5A3C] px-4 py-2 text-xs font-black text-white hover:bg-[#e4462a] disabled:opacity-50 cursor-pointer"
                                  >
                                    <XCircle className="h-4 w-4" /> Reject
                                  </button>
                                </div>
                              </>
                            ) : (
                              <div className="text-right text-[11px] font-bold text-[#17143A]/65">
                                {proof.reviewed_at
                                  ? `Reviewed ${new Date(proof.reviewed_at).toLocaleString()}`
                                  : 'Processed'}
                                {proof.unlock_token && (
                                  <div className="font-mono text-[10px] text-emerald-700 mt-0.5">
                                    Unlock Token: {proof.unlock_token}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: USERS & WALLET MANAGEMENT */}
            {activeTab === 'users' && (
              <div className="rounded-[24px] border-2 border-[#17143A] bg-white shadow-[5px_5px_0px_#17143A] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#17143A] text-white uppercase text-[10px] font-black">
                      <tr>
                        <th className="px-4 py-3">User</th>
                        <th className="px-4 py-3">Wallet Balance</th>
                        <th className="px-4 py-3">Top-Up / Spent</th>
                        <th className="px-4 py-3">Reels / Exports</th>
                        <th className="px-4 py-3">Joined</th>
                        <th className="px-4 py-3">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#17143A]/10">
                      {filteredUsers.map((u) => (
                        <tr key={u.id} className="hover:bg-[#F4F2FF]/70">
                          <td className="px-4 py-3">
                            <div className="font-extrabold flex items-center gap-1.5">
                              {u.full_name || 'Creator'}
                              {u.is_blocked && (
                                <span className="rounded-full bg-[#FF5A3C] px-2 py-0.5 text-[9px] font-black text-white">
                                  BLOCKED
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] font-semibold text-[#5546FF]">{u.email}</div>
                          </td>
                          <td className="px-4 py-3 font-varen-display text-lg text-[#17143A]">
                            ₹{u.credits_balance}
                          </td>
                          <td className="px-4 py-3 font-semibold text-[11px]">
                            Topup: ₹{u.total_topup_inr ?? 0} • Spent: ₹{u.total_spent_inr ?? 0}
                          </td>
                          <td className="px-4 py-3 font-bold">
                            {u.reels_created_count} reels / {u.exports_count} MP4s
                          </td>
                          <td className="px-4 py-3 text-[11px] font-medium text-[#17143A]/70">
                            {new Date(u.created_at).toLocaleDateString()}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setWalletUser(u);
                                  setWalletAction('credit');
                                  setWalletAmount(100);
                                  setWalletNote('Manual owner wallet credit');
                                }}
                                className="rounded-full border border-[#17143A] bg-[#BFFF0A] px-3 py-1 text-[10px] font-black cursor-pointer hover:bg-[#d2ff4d]"
                              >
                                +/– Wallet ₹
                              </button>
                              <button
                                type="button"
                                disabled={actionBusyId === u.id}
                                onClick={() => handleToggleBlock(u)}
                                className={`inline-flex items-center gap-1 rounded-full border border-[#17143A] px-2.5 py-1 text-[10px] font-black cursor-pointer ${
                                  u.is_blocked ? 'bg-[#7FE3FF]' : 'bg-white hover:bg-[#FF5A3C] hover:text-white'
                                }`}
                              >
                                {u.is_blocked ? <Unlock className="h-3 w-3" /> : <Ban className="h-3 w-3" />}
                                {u.is_blocked ? 'Unblock' : 'Block'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB 3: UNLOCKS & REELS ACTIVITY */}
            {activeTab === 'reels' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="rounded-[24px] border-2 border-[#17143A] bg-white p-5 shadow-[5px_5px_0px_#17143A] space-y-3">
                  <h2 className="font-varen-display text-2xl uppercase">
                    Verified Video Unlocks ({overview.unlocks.length})
                  </h2>
                  <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                    {overview.unlocks.map((ul) => (
                      <div
                        key={ul.id}
                        className="rounded-xl border border-[#17143A]/15 bg-[#F4F2FF] px-3.5 py-2.5 text-xs flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-extrabold truncate">
                            {ul.project_title || ul.project_id}
                          </div>
                          <div className="text-[10px] font-semibold text-[#17143A]/65">
                            Source: <span className="uppercase font-black text-[#5546FF]">{ul.source}</span> •{' '}
                            {new Date(ul.created_at).toLocaleString()}
                          </div>
                        </div>
                        <span className="font-varen-display text-lg text-[#17143A] shrink-0">
                          ₹{ul.amount_inr}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-[24px] border-2 border-[#17143A] bg-white p-5 shadow-[5px_5px_0px_#17143A] space-y-3">
                  <h2 className="font-varen-display text-2xl uppercase">
                    Recent Reels Generated ({overview.reels.length})
                  </h2>
                  <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                    {overview.reels.map((r) => (
                      <div
                        key={r.id}
                        className="rounded-xl border border-[#17143A]/15 bg-[#F4F2FF] px-3.5 py-2.5 text-xs flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-extrabold truncate">{r.title}</div>
                          <div className="text-[10px] font-semibold text-[#17143A]/65 truncate">
                            {r.user_email} • {r.duration_sec}s • {r.language_id} • {r.word_count} words
                          </div>
                        </div>
                        <span className="rounded-full border border-[#17143A] bg-white px-2.5 py-0.5 text-[10px] font-black uppercase shrink-0">
                          {r.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: WALLET LEDGER & BIG VIDEO WAITLIST */}
            {activeTab === 'ledger' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 rounded-[24px] border-2 border-[#17143A] bg-white p-5 shadow-[5px_5px_0px_#17143A] space-y-3">
                  <h2 className="font-varen-display text-2xl uppercase">
                    Platform Wallet &amp; Usage Ledger ({overview.events.length})
                  </h2>
                  <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                    {overview.events.map((ev) => (
                      <div
                        key={ev.id}
                        className="flex items-center justify-between gap-2 border-b border-[#17143A]/10 pb-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold truncate">{ev.description}</div>
                          <div className="text-[10px] font-semibold text-[#17143A]/60">
                            {ev.user_email || ev.user_id.slice(0, 8)} •{' '}
                            {new Date(ev.created_at).toLocaleString()}
                          </div>
                        </div>
                        <span
                          className={`font-mono font-black shrink-0 ${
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
                              : ev.event_type}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-5 rounded-[24px] border-2 border-[#17143A] bg-white p-5 shadow-[5px_5px_0px_#17143A] space-y-3">
                  <h2 className="font-varen-display text-2xl uppercase">
                    Big Video Waitlist ({overview.waitlist.length})
                  </h2>
                  <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                    {overview.waitlist.map((w) => (
                      <div
                        key={w.id}
                        className="rounded-xl border border-[#17143A]/15 bg-[#F4F2FF] px-3.5 py-2.5 text-xs space-y-0.5"
                      >
                        <div className="font-extrabold flex items-center justify-between gap-2">
                          <span className="truncate">{w.email}</span>
                          <ExternalLink className="h-3 w-3 text-[#5546FF] shrink-0" />
                        </div>
                        {w.use_case && <div className="text-[11px] font-medium">{w.use_case}</div>}
                        <div className="text-[10px] text-[#17143A]/60">
                          {new Date(w.created_at).toLocaleString()}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Full-Size Screenshot Lightbox */}
      {zoomProof && (
        <div
          onClick={() => setZoomProof(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#17143A]/90 p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-[28px] border-2 border-[#17143A] bg-white p-5 space-y-4 shadow-[8px_8px_0px_#BFFF0A]"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-varen-display text-2xl">
                  ₹{zoomProof.amount_inr} PROOF • {zoomProof.user_email}
                </h3>
                <p className="text-xs font-bold text-[#5546FF]">
                  UTR: {zoomProof.utr_ref || 'None'} • Purpose: {zoomProof.purpose}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setZoomProof(null)}
                className="rounded-full border-2 border-[#17143A] p-1.5 hover:bg-[#FF7BCA] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-[70vh] overflow-auto rounded-2xl border-2 border-[#17143A] bg-[#17143A] p-2">
              <img
                src={zoomProof.screenshot_data_url}
                alt="Zoomed payment proof"
                className="mx-auto max-w-full rounded-xl"
              />
            </div>
            {zoomProof.status === 'pending' && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await handleApproveProof(zoomProof);
                    setZoomProof(null);
                  }}
                  className="flex-1 rounded-full border-2 border-[#17143A] bg-[#BFFF0A] py-2.5 text-xs font-black cursor-pointer"
                >
                  Approve ₹{zoomProof.amount_inr} Now ✓
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await handleRejectProof(zoomProof);
                    setZoomProof(null);
                  }}
                  className="rounded-full border-2 border-[#17143A] bg-[#FF5A3C] px-5 py-2.5 text-xs font-black text-white cursor-pointer"
                >
                  Reject ✕
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Manual Wallet Adjustment Modal */}
      {walletUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#17143A]/80 p-4">
          <form
            onSubmit={handleWalletAdjustSubmit}
            className="w-full max-w-md rounded-[28px] border-2 border-[#17143A] bg-[#F4F2FF] p-6 space-y-4 shadow-[8px_8px_0px_#BFFF0A]"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-varen-display text-2xl">ADJUST USER WALLET</h3>
                <p className="text-xs font-bold text-[#5546FF]">
                  {walletUser.email} • Current: ₹{walletUser.credits_balance}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWalletUser(null)}
                className="rounded-full border-2 border-[#17143A] bg-white p-1.5 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setWalletAction('credit')}
                className={`rounded-full border-2 border-[#17143A] py-2 text-xs font-black cursor-pointer ${
                  walletAction === 'credit' ? 'bg-[#BFFF0A]' : 'bg-white'
                }`}
              >
                + Credit Wallet
              </button>
              <button
                type="button"
                onClick={() => setWalletAction('debit')}
                className={`rounded-full border-2 border-[#17143A] py-2 text-xs font-black cursor-pointer ${
                  walletAction === 'debit' ? 'bg-[#FF5A3C] text-white' : 'bg-white'
                }`}
              >
                – Debit Wallet
              </button>
            </div>

            <div className="space-y-2">
              <label className="block text-[10px] font-black uppercase">Amount (₹ INR)</label>
              <input
                type="number"
                min={1}
                value={walletAmount}
                onChange={(e) => setWalletAmount(Number(e.target.value))}
                className="w-full rounded-xl border-2 border-[#17143A] bg-white px-3 py-2 text-sm font-black focus:outline-none"
              />
              <label className="block text-[10px] font-black uppercase pt-1">Reason / Note</label>
              <input
                type="text"
                value={walletNote}
                onChange={(e) => setWalletNote(e.target.value)}
                className="w-full rounded-xl border-2 border-[#17143A] bg-white px-3 py-2 text-xs font-semibold focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={walletBusy}
              className="w-full rounded-full border-2 border-[#17143A] bg-[#17143A] py-3 text-xs font-black text-[#BFFF0A] cursor-pointer"
            >
              {walletBusy
                ? 'Updating Wallet...'
                : `${walletAction === 'credit' ? 'Add' : 'Deduct'} ₹${walletAmount} →`}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
