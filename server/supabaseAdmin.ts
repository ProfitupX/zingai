import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { v4 as uuidv4 } from 'uuid';

const SUPABASE_URL =
  process.env.SUPABASE_URL ||
  process.env.VITE_SUPABASE_URL ||
  'https://uuzicmwgumndexxitqmv.supabase.co';

const SUPABASE_PUBLISHABLE_KEY =
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  'sb_publishable_ymD85nacsnEmJqAhWCRm-w_Tosgj9De';

function getServiceRoleKey(): string {
  return (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
}

export function getRequiredPriceInr(durationSec: number): number {
  const safe = Math.max(0, Number.isFinite(durationSec) ? durationSec : 0);
  if (safe <= 30) return 29;
  if (safe <= 45) return 49;
  return 79;
}

function getAdminClient(): SupabaseClient {
  const serviceKey = getServiceRoleKey();
  if (!serviceKey) {
    throw new Error(
      'SUPABASE_SERVICE_ROLE_KEY is missing in your local .env file. Add it to enable Local Admin management.'
    );
  }
  return createClient(SUPABASE_URL, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

function isMissingSchemaMsg(msg?: string, code?: string): boolean {
  const low = (msg || '').toLowerCase();
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    low.includes('does not exist') ||
    low.includes('could not find the table') ||
    low.includes('column')
  );
}

/**
 * Verifies user JWT + real paid/approved unlock receipt in Supabase before permitting SaaS MP4 export.
 */
export async function verifyUserVideoUnlockToken(params: {
  jwt: string;
  projectId: string;
  unlockToken?: string;
  durationSec: number;
}): Promise<{ ok: boolean; error?: string; userId?: string; verifiedAmountInr?: number }> {
  const token = (params.jwt || '').replace(/^Bearer\s+/i, '').trim();
  if (!token) {
    return {
      ok: false,
      error: 'Authentication required: please log in again before exporting MP4.',
    };
  }

  const unlockTok = (params.unlockToken || '').trim();
  if (!unlockTok) {
    return {
      ok: false,
      error:
        'Download locked: Complete UPI payment (8098824262@paytm) & await admin approval, or pay via verified Wallet balance.',
    };
  }

  const userClient = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    global: {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const { data: userRes, error: authErr } = await userClient.auth.getUser(token);
  if (authErr || !userRes?.user) {
    return {
      ok: false,
      error: 'Session expired or invalid. Please log in again and retry download.',
    };
  }

  const userId = userRes.user.id;
  const minInr = getRequiredPriceInr(params.durationSec);

  const { data: prof } = await userClient
    .from('cg_profiles')
    .select('is_blocked')
    .eq('id', userId)
    .maybeSingle();

  if (prof?.is_blocked) {
    return {
      ok: false,
      error: 'This account is currently restricted from exporting. Contact support.',
    };
  }

  const { data: unlockRow, error: unlockErr } = await userClient
    .from('cg_video_unlocks')
    .select('id, amount_inr, unlock_token, source')
    .eq('user_id', userId)
    .eq('project_id', params.projectId)
    .eq('unlock_token', unlockTok)
    .maybeSingle();

  if (unlockErr) {
    return {
      ok: false,
      error: isMissingSchemaMsg(unlockErr.message, unlockErr.code)
        ? 'Database payment tables not initialized. Run updated Supabase SQL migration.'
        : unlockErr.message,
    };
  }

  if (unlockRow && Number(unlockRow.amount_inr) >= minInr) {
    return {
      ok: true,
      userId,
      verifiedAmountInr: Number(unlockRow.amount_inr),
    };
  }

  const { data: proofRow } = await userClient
    .from('cg_payment_proofs')
    .select('id, status, amount_inr, unlock_token')
    .eq('user_id', userId)
    .eq('project_id', params.projectId)
    .eq('status', 'approved')
    .eq('unlock_token', unlockTok)
    .maybeSingle();

  if (proofRow && Number(proofRow.amount_inr) >= minInr) {
    return {
      ok: true,
      userId,
      verifiedAmountInr: Number(proofRow.amount_inr),
    };
  }

  return {
    ok: false,
    error: `Download locked: No approved ₹${minInr}+ unlock found for this Reel yet. Check pending approval status or pay via Wallet.`,
  };
}

/**
 * Owner-Local Admin: Check local configuration + Supabase schema readiness
 */
export async function getAdminConnectionStatus(): Promise<{
  ok: boolean;
  hasServiceRole: boolean;
  supabaseUrl: string;
  schemaMissing: boolean;
  error?: string;
}> {
  const hasServiceRole = Boolean(getServiceRoleKey());
  if (!hasServiceRole) {
    return {
      ok: false,
      hasServiceRole: false,
      supabaseUrl: SUPABASE_URL,
      schemaMissing: false,
      error: 'Add SUPABASE_SERVICE_ROLE_KEY to .env and restart local server.',
    };
  }

  try {
    const admin = getAdminClient();
    const [pRes, uRes] = await Promise.all([
      admin.from('cg_payment_proofs').select('id, screenshot_data_url', { count: 'exact', head: true }),
      admin.from('cg_video_unlocks').select('id', { count: 'exact', head: true }),
    ]);

    const schemaMissing =
      isMissingSchemaMsg(pRes.error?.message, pRes.error?.code) ||
      isMissingSchemaMsg(uRes.error?.message, uRes.error?.code);

    if (pRes.error || uRes.error) {
      return {
        ok: false,
        hasServiceRole: true,
        supabaseUrl: SUPABASE_URL,
        schemaMissing,
        error: pRes.error?.message || uRes.error?.message,
      };
    }

    return {
      ok: true,
      hasServiceRole: true,
      supabaseUrl: SUPABASE_URL,
      schemaMissing: false,
    };
  } catch (err) {
    return {
      ok: false,
      hasServiceRole: true,
      supabaseUrl: SUPABASE_URL,
      schemaMissing: false,
      error: err instanceof Error ? err.message : 'Admin connection failed',
    };
  }
}

export async function getAdminDashboardOverview() {
  const admin = getAdminClient();

  const [profilesRes, proofsRes, unlocksRes, reelsRes, eventsRes, waitlistRes] = await Promise.all([
    admin.from('cg_profiles').select('*').order('created_at', { ascending: false }).limit(500),
    admin.from('cg_payment_proofs').select('*').order('created_at', { ascending: false }).limit(300),
    admin.from('cg_video_unlocks').select('*').order('created_at', { ascending: false }).limit(200),
    admin.from('cg_project_logs').select('*').order('updated_at', { ascending: false }).limit(150),
    admin.from('cg_usage_events').select('*').order('created_at', { ascending: false }).limit(200),
    admin.from('cg_bigvideo_waitlist').select('*').order('created_at', { ascending: false }).limit(100),
  ]);

  if (profilesRes.error) throw new Error(profilesRes.error.message);
  if (proofsRes.error) throw new Error(proofsRes.error.message);

  const users = profilesRes.data || [];
  const proofs = proofsRes.data || [];
  const unlocks = unlocksRes.data || [];
  const reels = reelsRes.data || [];
  const events = eventsRes.data || [];
  const waitlist = waitlistRes.data || [];

  const userById = new Map<string, { email: string; full_name: string }>();
  for (const u of users) {
    userById.set(u.id, { email: u.email || '', full_name: u.full_name || '' });
  }

  const todayIsoPrefix = new Date().toISOString().slice(0, 10);
  let newUsersToday = 0;
  let blockedUsers = 0;
  let totalWalletHeldInr = 0;
  let totalReelsGenerated = 0;
  let totalExports = 0;

  for (const u of users) {
    if (typeof u.created_at === 'string' && u.created_at.startsWith(todayIsoPrefix)) {
      newUsersToday++;
    }
    if (u.is_blocked) blockedUsers++;
    totalWalletHeldInr += Number(u.credits_balance || 0);
    totalReelsGenerated += Number(u.reels_created_count || 0);
    totalExports += Number(u.exports_count || 0);
  }

  let pendingProofsCount = 0;
  let pendingAmountInr = 0;
  let approvedProofsCount = 0;
  let approvedRevenueInr = 0;
  let rejectedProofsCount = 0;

  const enrichedProofs = proofs.map((p) => {
    const owner = userById.get(p.user_id);
    const amt = Number(p.amount_inr || 0);
    if (p.status === 'pending') {
      pendingProofsCount++;
      pendingAmountInr += amt;
    } else if (p.status === 'approved' || p.status === 'verified_auto') {
      approvedProofsCount++;
      approvedRevenueInr += amt;
    } else if (p.status === 'rejected') {
      rejectedProofsCount++;
    }
    return {
      ...p,
      user_email: p.user_email || owner?.email || '',
      user_name: p.user_name || owner?.full_name || '',
    };
  });

  // Sort pending first, then newest
  enrichedProofs.sort((a, b) => {
    if (a.status === 'pending' && b.status !== 'pending') return -1;
    if (b.status === 'pending' && a.status !== 'pending') return 1;
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });

  const enrichedReels = reels.map((r) => ({
    ...r,
    user_email: userById.get(r.user_id)?.email || '',
  }));

  const enrichedEvents = events.map((ev) => ({
    ...ev,
    user_email: userById.get(ev.user_id)?.email || '',
  }));

  return {
    stats: {
      totalUsers: users.length,
      newUsersToday,
      blockedUsers,
      pendingProofsCount,
      pendingAmountInr,
      approvedProofsCount,
      approvedRevenueInr,
      rejectedProofsCount,
      totalWalletHeldInr,
      totalReelsGenerated,
      totalExports,
      waitlistCount: waitlist.length,
    },
    proofs: enrichedProofs,
    users,
    unlocks,
    reels: enrichedReels,
    events: enrichedEvents,
    waitlist,
  };
}

export async function adminApprovePaymentProof(
  proofId: string,
  opts: {
    adminNote?: string;
    approvedCreditInr?: number;
    reviewedBy?: string;
  }
) {
  const admin = getAdminClient();

  const { data: existing, error: fetchErr } = await admin
    .from('cg_payment_proofs')
    .select('*')
    .eq('id', proofId)
    .maybeSingle();

  if (fetchErr || !existing) {
    throw new Error(fetchErr?.message || 'Payment proof not found');
  }
  if (existing.status !== 'pending') {
    throw new Error(`Payment proof is already ${existing.status}`);
  }

  const nowIso = new Date().toISOString();
  const isWalletTopup = existing.purpose === 'wallet_topup';
  const creditAmount = isWalletTopup
    ? Math.max(1, Math.round(opts.approvedCreditInr ?? (existing.credit_amount_inr || existing.amount_inr)))
    : 0;
  const unlockToken = !isWalletTopup ? `pay_${uuidv4().replace(/-/g, '')}` : null;

  // Atomic pending->approved CAS lock prevents double-credit if clicked twice
  const { data: updatedProof, error: lockErr } = await admin
    .from('cg_payment_proofs')
    .update({
      status: 'approved',
      credit_amount_inr: creditAmount || existing.credit_amount_inr,
      unlock_token: unlockToken,
      admin_note: (opts.adminNote || 'Approved by Admin').trim(),
      reviewed_at: nowIso,
      reviewed_by: (opts.reviewedBy || 'local_owner').trim(),
    })
    .eq('id', proofId)
    .eq('status', 'pending')
    .select('*')
    .maybeSingle();

  if (lockErr || !updatedProof) {
    throw new Error(lockErr?.message || 'Could not lock pending proof (already processed)');
  }

  if (isWalletTopup) {
    const { data: prof, error: profErr } = await admin
      .from('cg_profiles')
      .select('credits_balance, total_topup_inr')
      .eq('id', existing.user_id)
      .single();

    if (profErr || !prof) {
      throw new Error(profErr?.message || 'User profile not found for wallet credit');
    }

    const nextBalance = Number(prof.credits_balance || 0) + creditAmount;
    const nextTopupTotal = Number(prof.total_topup_inr || 0) + Number(existing.amount_inr || 0);

    const { error: balErr } = await admin
      .from('cg_profiles')
      .update({
        credits_balance: nextBalance,
        total_topup_inr: nextTopupTotal,
        updated_at: nowIso,
      })
      .eq('id', existing.user_id);

    if (balErr) throw new Error(balErr.message);

    await admin.from('cg_usage_events').insert({
      user_id: existing.user_id,
      event_type: 'wallet_topup',
      credits_delta: creditAmount,
      description: `UPI Approved (+₹${creditAmount} credited • Paid ₹${existing.amount_inr}${
        existing.utr_ref ? ` • UTR ${existing.utr_ref}` : ''
      })`,
      metadata: { proof_id: proofId, paid_inr: existing.amount_inr },
    });
  } else {
    const projectId = existing.project_id || `proof_${existing.id}`;
    const { error: unlockErr } = await admin.from('cg_video_unlocks').insert({
      user_id: existing.user_id,
      project_id: projectId,
      project_title: existing.project_title || 'ZingAI Reel',
      amount_inr: Math.max(29, Number(existing.amount_inr || 29)),
      source: 'upi_manual_approved',
      unlock_token: unlockToken!,
      proof_id: existing.id,
    });

    if (unlockErr) throw new Error(unlockErr.message);

    await admin.from('cg_usage_events').insert({
      user_id: existing.user_id,
      event_type: 'mp4_download_unlock',
      credits_delta: 0,
      description: `UPI Approved MP4 Unlock (${existing.project_title || projectId} • ₹${existing.amount_inr})`,
      metadata: { proof_id: proofId, project_id: projectId, unlock_token: unlockToken },
    });
  }

  return updatedProof;
}

export async function adminRejectPaymentProof(
  proofId: string,
  opts: { adminNote: string; reviewedBy?: string }
) {
  const admin = getAdminClient();
  const reason = opts.adminNote.trim() || 'Payment verification failed / screenshot mismatch';
  const nowIso = new Date().toISOString();

  const { data: updated, error } = await admin
    .from('cg_payment_proofs')
    .update({
      status: 'rejected',
      admin_note: reason,
      reviewed_at: nowIso,
      reviewed_by: (opts.reviewedBy || 'local_owner').trim(),
    })
    .eq('id', proofId)
    .eq('status', 'pending')
    .select('*')
    .maybeSingle();

  if (error || !updated) {
    throw new Error(error?.message || 'Could not reject proof (not found or already reviewed)');
  }

  await admin.from('cg_usage_events').insert({
    user_id: updated.user_id,
    event_type: 'upi_proof_rejected',
    credits_delta: 0,
    description: `Payment Rejected (₹${updated.amount_inr}): ${reason}`,
    metadata: { proof_id: proofId },
  });

  return updated;
}

export async function adminAdjustUserWallet(
  userId: string,
  opts: { action: 'credit' | 'debit'; amountInr: number; note: string }
) {
  const admin = getAdminClient();
  const amt = Math.round(Math.abs(Number(opts.amountInr || 0)));
  if (!Number.isFinite(amt) || amt <= 0) {
    throw new Error('Adjustment amount must be greater than ₹0');
  }

  const { data: prof, error: profErr } = await admin
    .from('cg_profiles')
    .select('*')
    .eq('id', userId)
    .single();

  if (profErr || !prof) {
    throw new Error(profErr?.message || 'User not found');
  }

  const cur = Number(prof.credits_balance || 0);
  const delta = opts.action === 'credit' ? amt : -Math.min(cur, amt);
  const nextBalance = Math.max(0, cur + delta);
  const nowIso = new Date().toISOString();

  const { data: updatedUser, error: updErr } = await admin
    .from('cg_profiles')
    .update({
      credits_balance: nextBalance,
      total_topup_inr:
        opts.action === 'credit'
          ? Number(prof.total_topup_inr || 0) + amt
          : Number(prof.total_topup_inr || 0),
      updated_at: nowIso,
    })
    .eq('id', userId)
    .select('*')
    .single();

  if (updErr) throw new Error(updErr.message);

  await admin.from('cg_usage_events').insert({
    user_id: userId,
    event_type: opts.action === 'credit' ? 'admin_wallet_credit' : 'admin_wallet_debit',
    credits_delta: delta,
    description: `${opts.action === 'credit' ? 'Admin Credit' : 'Admin Debit'} (${
      opts.note.trim() || 'Manual adjustment'
    })`,
  });

  return updatedUser;
}

export async function adminSetUserBlocked(userId: string, isBlocked: boolean) {
  const admin = getAdminClient();
  const { data, error } = await admin
    .from('cg_profiles')
    .update({
      is_blocked: Boolean(isBlocked),
      updated_at: new Date().toISOString(),
    })
    .eq('id', userId)
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return data;
}
