import type { User } from '@supabase/supabase-js';
import setupSqlRaw from '../../supabase/migrations/20261225_captionglow_saas.sql?raw';
import { ReelProject, StyleDNA } from '../types/timeline';
import { apiUrl } from './apiClient';
import { supabase } from './supabase';

export const CAPTIONGLOW_SETUP_SQL = setupSqlRaw;

export const OWNER_UPI_ID = '8098824262@paytm';
export const OWNER_UPI_NAME = 'ZingAI Studio';

export function buildUpiPaymentLink(amountInr: number, note: string): string {
  const safeAmt = Math.max(1, Math.round(amountInr));
  return `upi://pay?pa=${encodeURIComponent(OWNER_UPI_ID)}&pn=${encodeURIComponent(
    OWNER_UPI_NAME
  )}&am=${safeAmt}&cu=INR&tn=${encodeURIComponent(note.slice(0, 50))}`;
}

export type PlanTier = 'pay_as_you_go' | 'free' | 'creator' | 'pro_agency';

export type DurationTierId = 'tier_30' | 'tier_45' | 'tier_60';

export interface VideoDurationTier {
  id: DurationTierId;
  name: string;
  rangeLabel: string;
  minSec: number;
  maxSec: number;
  priceInr: number;
  priceUsd: number;
  tagline: string;
  badge: string;
  cardBg: string;
  features: string[];
  highlighted?: boolean;
}

export const VIDEO_DURATION_TIERS: VideoDurationTier[] = [
  {
    id: 'tier_30',
    name: 'Quick Reel',
    rangeLabel: '0 – 30s Raw Upload',
    minSec: 0,
    maxSec: 30,
    priceInr: 29,
    priceUsd: 0.99,
    badge: 'Hook & Punch',
    cardBg: '#F4F2FF',
    tagline: 'Crisp short hooks up to 30s raw footage with instant pause/stutter cleaning.',
    features: [
      'Free Unlimited Preview Before Payment',
      'Auto-Removes Silences, Stutters & Retakes',
      'Worldwide Auto Editing Style + Unique BGM/SFX',
      'AI Vector Motion Graphics, SVG Illustrations & Romanized Captions',
      'Pay Only ₹29 via UPI / Wallet to Download 1080p MP4',
    ],
  },
  {
    id: 'tier_45',
    name: 'Creator Sweet Spot',
    rangeLabel: '30 – 45s Raw Upload',
    minSec: 30,
    maxSec: 45,
    priceInr: 49,
    priceUsd: 1.49,
    badge: 'Most Popular',
    cardBg: '#BFFF0A',
    highlighted: true,
    tagline: 'Mid-length Reels priced strictly on uploaded raw video length (30–45s).',
    features: [
      'Auto-Cuts Mistakes First Into Fluent Storytelling',
      'Unique Topic-Specific BGM & Studio SFX Per Video',
      '14 Mixed Typography + 10 Motion Caption Animations',
      'Manual Timeline Trim, Split & Custom AI Scene Regenerator',
      'Strict Payment Unlock: Direct UPI (QR/App) or Wallet',
    ],
  },
  {
    id: 'tier_60',
    name: 'Deep Story (Max 60s)',
    rangeLabel: '45 – 60s Raw Upload',
    minSec: 45,
    maxSec: 60,
    priceInr: 79,
    priceUsd: 2.49,
    badge: 'Max 60s Raw',
    cardBg: '#FF7BCA',
    tagline: 'Full 60-second raw recordings tightened, captioned & B-roll edited.',
    features: [
      'Full 45–60s Word Sync & Hesitation Removal',
      'Bespoke Animated SVG Illustrations & Split-PiP Motion Scenes',
      'Tanglish, Hinglish, Teluglish & Global Scripts',
      '100% Local Privacy Storage on Your Device',
      'Strict Payment Unlock: Direct UPI (QR/App) or Wallet',
    ],
  },
];

export interface WalletTopupPack {
  id: 'pack_starter' | 'pack_creator' | 'pack_agency';
  name: string;
  badge: string;
  payInr: number;
  creditInr: number;
  payUsd: number;
  approxReels: string;
}

export const WALLET_TOPUP_PACKS: WalletTopupPack[] = [
  {
    id: 'pack_starter',
    name: 'Single & Starter Pack',
    badge: 'Zero Lock-In',
    payInr: 79,
    creditInr: 79,
    payUsd: 2.49,
    approxReels: '2× 30s or 1× 60s Reel',
  },
  {
    id: 'pack_creator',
    name: 'Creator Wallet Pass',
    badge: '+₹20 Bonus',
    payInr: 199,
    creditInr: 219,
    payUsd: 5.99,
    approxReels: 'Up to 7× 30s Reels',
  },
  {
    id: 'pack_agency',
    name: 'Studio Bulk Wallet',
    badge: '+₹80 Bonus',
    payInr: 499,
    creditInr: 579,
    payUsd: 12.99,
    approxReels: 'Up to 20× 30s Reels',
  },
];

export function getVideoPriceQuote(durationSec: number): {
  tierId: DurationTierId;
  tierName: string;
  rangeLabel: string;
  priceInr: number;
  priceUsd: number;
} {
  const safeSec = Math.max(0, Number.isFinite(durationSec) ? durationSec : 0);
  if (safeSec <= 30) {
    return {
      tierId: 'tier_30',
      tierName: 'Quick Reel',
      rangeLabel: '0–30 sec',
      priceInr: 29,
      priceUsd: 0.99,
    };
  }
  if (safeSec <= 45) {
    return {
      tierId: 'tier_45',
      tierName: 'Creator Sweet Spot',
      rangeLabel: '30–45 sec',
      priceInr: 49,
      priceUsd: 1.49,
    };
  }
  return {
    tierId: 'tier_60',
    tierName: 'Deep Story',
    rangeLabel: '45–60s+',
    priceInr: 79,
    priceUsd: 2.49,
  };
}

export interface SaasPlanConfig {
  id: PlanTier;
  name: string;
  badge: string;
  monthlyInr: number;
  monthlyUsd: number;
  monthlyCredits: number;
  description: string;
  features: string[];
  highlighted?: boolean;
}

export const SAAS_PLANS: SaasPlanConfig[] = [
  {
    id: 'pay_as_you_go',
    name: 'Pay Per Video',
    badge: 'No Subscription',
    monthlyInr: 29,
    monthlyUsd: 0.99,
    monthlyCredits: 58,
    highlighted: true,
    description: 'Zero monthly subscription. Only ₹29 (≤30s), ₹49 (30–45s), or ₹79 (45–60s) per Reel.',
    features: VIDEO_DURATION_TIERS[1].features,
  },
];

export interface CgProfile {
  id: string;
  email: string;
  full_name: string;
  plan_tier: PlanTier;
  credits_balance: number;
  total_topup_inr?: number;
  total_spent_inr?: number;
  reels_created_count: number;
  exports_count: number;
  is_blocked?: boolean;
  last_active_at?: string;
  created_at: string;
  updated_at: string;
}

export interface CgProjectLog {
  id: string;
  user_id: string;
  title: string;
  language_id: string;
  template_id: string;
  duration_sec: number;
  word_count: number;
  status: 'draft' | 'ready' | 'exported';
  local_project_id: string;
  created_at: string;
  updated_at: string;
}

export interface CgStylePreset {
  id: string;
  user_id: string;
  preset_name: string;
  style_json: StyleDNA;
  created_at: string;
}

export interface CgUsageEvent {
  id: string;
  user_id: string;
  event_type:
    | 'welcome_bonus'
    | 'reel_generated'
    | 'mp4_exported'
    | 'mp4_download_unlock'
    | 'style_cloned'
    | 'plan_upgraded'
    | 'wallet_topup'
    | 'admin_wallet_credit'
    | 'admin_wallet_debit'
    | 'upi_proof_submitted'
    | 'upi_proof_rejected';
  credits_delta: number;
  description: string;
  created_at: string;
}

export interface CgPaymentProof {
  id: string;
  user_id: string;
  user_email?: string;
  user_name?: string;
  purpose: 'single_video_unlock' | 'wallet_topup';
  pack_id?: string | null;
  amount_inr: number;
  credit_amount_inr?: number;
  upi_id: string;
  utr_ref: string;
  project_id?: string | null;
  project_title?: string;
  screenshot_name: string;
  screenshot_data_url?: string;
  status: 'pending' | 'approved' | 'rejected' | 'verified_auto';
  admin_note?: string;
  unlock_token?: string | null;
  reviewed_at?: string | null;
  reviewed_by?: string | null;
  created_at: string;
}

export interface CgVideoUnlock {
  id: string;
  user_id: string;
  project_id: string;
  project_title: string;
  amount_inr: number;
  source: 'wallet' | 'upi_manual_approved' | 'admin_grant';
  unlock_token: string;
  proof_id?: string | null;
  created_at: string;
}

export function isMissingSchemaError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const msg = (error.message || '').toLowerCase();
  return (
    error.code === 'PGRST205' ||
    error.code === '42P01' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table')
  );
}

export async function ensureCgProfile(user: User): Promise<{
  profile: CgProfile | null;
  schemaMissing: boolean;
  error?: string;
}> {
  const { data, error } = await supabase
    .from('cg_profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (error) {
    if (isMissingSchemaError(error)) {
      return { profile: null, schemaMissing: true };
    }
    return { profile: null, schemaMissing: false, error: error.message };
  }

  if (data) {
    return { profile: data as CgProfile, schemaMissing: false };
  }

  // Fallback insert if user already existed in auth.users before cg_ trigger was installed
  const fallbackName =
    typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : '';

  const { data: inserted, error: insertErr } = await supabase
    .from('cg_profiles')
    .insert({
      id: user.id,
      email: user.email || '',
      full_name: fallbackName,
      plan_tier: 'pay_as_you_go',
      credits_balance: 0,
    })
    .select('*')
    .single();

  if (insertErr) {
    return {
      profile: null,
      schemaMissing: isMissingSchemaError(insertErr),
      error: insertErr.message,
    };
  }

  await supabase.from('cg_usage_events').insert({
    user_id: user.id,
    event_type: 'welcome_bonus',
    credits_delta: 0,
    description: 'Created ZingAI SaaS Account (Free Studio Preview)',
  });

  return { profile: inserted as CgProfile, schemaMissing: false };
}

export async function updateCgProfileName(
  userId: string,
  fullName: string
): Promise<{ profile?: CgProfile; error?: string }> {
  const { data, error } = await supabase
    .from('cg_profiles')
    .update({ full_name: fullName.trim(), updated_at: new Date().toISOString() })
    .eq('id', userId)
    .select('*')
    .single();

  if (error) return { error: error.message };
  return { profile: data as CgProfile };
}

export async function recordBusinessUsage(params: {
  userId: string;
  currentProfile: CgProfile;
  eventType: CgUsageEvent['event_type'];
  creditsDelta: number;
  description: string;
  incrementReels?: boolean;
  incrementExports?: boolean;
}): Promise<{ profile?: CgProfile; error?: string }> {
  const nextReels =
    params.currentProfile.reels_created_count + (params.incrementReels ? 1 : 0);
  const nextExports =
    params.currentProfile.exports_count + (params.incrementExports ? 1 : 0);

  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from('cg_profiles')
    .update({
      reels_created_count: nextReels,
      exports_count: nextExports,
      last_active_at: nowIso,
      updated_at: nowIso,
    })
    .eq('id', params.userId)
    .select('*')
    .single();

  if (error) return { error: error.message };

  await supabase.from('cg_usage_events').insert({
    user_id: params.userId,
    event_type: params.eventType,
    credits_delta: Math.min(0, params.creditsDelta),
    description: params.description,
  });

  return { profile: data as CgProfile };
}

/**
 * Compresses an uploaded UPI payment screenshot image into a crisp JPEG data URL
 * so the Owner Local Admin Panel can zoom/verify receipts reliably across deploys.
 */
export async function compressScreenshotToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objUrl = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const maxDim = 1080;
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objUrl);
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(objUrl);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      } catch (err) {
        URL.revokeObjectURL(objUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      reject(new Error('Could not decode screenshot image'));
    };
    img.src = objUrl;
  });
}

export async function submitWalletTopupProof(params: {
  userId: string;
  userEmail: string;
  userName: string;
  amountInr: number;
  creditAmountInr: number;
  packId?: WalletTopupPack['id'] | 'custom';
  utrRef: string;
  screenshotName: string;
  screenshotDataUrl: string;
}): Promise<{ proof?: CgPaymentProof; error?: string; schemaMissing?: boolean }> {
  const { data, error } = await supabase
    .from('cg_payment_proofs')
    .insert({
      user_id: params.userId,
      user_email: params.userEmail,
      user_name: params.userName,
      purpose: 'wallet_topup',
      pack_id: params.packId || 'custom',
      amount_inr: Math.round(params.amountInr),
      credit_amount_inr: Math.round(params.creditAmountInr),
      upi_id: OWNER_UPI_ID,
      utr_ref: params.utrRef.trim(),
      screenshot_name: params.screenshotName,
      screenshot_data_url: params.screenshotDataUrl,
      status: 'pending',
    })
    .select('*')
    .single();

  if (error) {
    return { error: error.message, schemaMissing: isMissingSchemaError(error) };
  }

  await supabase.from('cg_usage_events').insert({
    user_id: params.userId,
    event_type: 'upi_proof_submitted',
    credits_delta: 0,
    description: `Submitted UPI Wallet Proof (Paid ₹${Math.round(params.amountInr)} → +₹${Math.round(
      params.creditAmountInr
    )} pending admin approval)`,
  });

  return { proof: data as CgPaymentProof };
}

export async function submitSingleVideoUpiProof(params: {
  userId: string;
  userEmail: string;
  userName: string;
  projectId: string;
  projectTitle: string;
  amountInr: number;
  utrRef: string;
  screenshotName: string;
  screenshotDataUrl: string;
}): Promise<{ proof?: CgPaymentProof; error?: string; schemaMissing?: boolean }> {
  const { data, error } = await supabase
    .from('cg_payment_proofs')
    .insert({
      user_id: params.userId,
      user_email: params.userEmail,
      user_name: params.userName,
      purpose: 'single_video_unlock',
      amount_inr: Math.round(params.amountInr),
      credit_amount_inr: 0,
      upi_id: OWNER_UPI_ID,
      utr_ref: params.utrRef.trim(),
      project_id: params.projectId,
      project_title: params.projectTitle,
      screenshot_name: params.screenshotName,
      screenshot_data_url: params.screenshotDataUrl,
      status: 'pending',
    })
    .select('*')
    .single();

  if (error) {
    return { error: error.message, schemaMissing: isMissingSchemaError(error) };
  }

  await supabase.from('cg_usage_events').insert({
    user_id: params.userId,
    event_type: 'upi_proof_submitted',
    credits_delta: 0,
    description: `Submitted UPI MP4 Proof (${params.projectTitle} • ₹${Math.round(
      params.amountInr
    )} pending approval)`,
  });

  return { proof: data as CgPaymentProof };
}

/**
 * Atomic server-enforced wallet deduction in Postgres (`spend_wallet_for_video` RPC).
 * Deducts the real duration-tiered INR amount from `cg_profiles.credits_balance`
 * and mints a verified `cg_video_unlocks` receipt.
 */
export async function unlockDownloadViaWallet(params: {
  userId: string;
  currentProfile: CgProfile;
  projectId: string;
  projectTitle: string;
  durationSec: number;
  amountInr: number;
}): Promise<{ profile?: CgProfile; unlockToken?: string; error?: string }> {
  if (params.currentProfile.is_blocked) {
    return { error: 'Account restricted from exports. Contact support.' };
  }

  const { data: rpcRes, error: rpcErr } = await supabase.rpc('spend_wallet_for_video', {
    p_project_id: params.projectId,
    p_project_title: params.projectTitle || 'ZingAI Reel',
    p_duration_sec: Math.max(1, Number(params.durationSec || 0)),
  });

  if (rpcErr) {
    return {
      error: isMissingSchemaError(rpcErr)
        ? 'Updated wallet SQL migration is required in Supabase first.'
        : rpcErr.message,
    };
  }

  const payload = rpcRes as {
    ok?: boolean;
    error?: string;
    unlock_token?: string;
    new_balance?: number;
  } | null;

  if (!payload?.ok || !payload.unlock_token) {
    return { error: payload?.error || 'Could not deduct wallet balance for video unlock.' };
  }

  const { data: freshProfile } = await supabase
    .from('cg_profiles')
    .select('*')
    .eq('id', params.userId)
    .maybeSingle();

  return {
    profile: (freshProfile as CgProfile) || {
      ...params.currentProfile,
      credits_balance: payload.new_balance ?? params.currentProfile.credits_balance,
    },
    unlockToken: payload.unlock_token,
  };
}

export async function fetchPaymentProofStatus(proofId: string): Promise<CgPaymentProof | null> {
  const { data, error } = await supabase
    .from('cg_payment_proofs')
    .select('*')
    .eq('id', proofId)
    .maybeSingle();
  if (error || !data) return null;
  return data as CgPaymentProof;
}

export async function fetchMyPaymentProofs(userId: string): Promise<CgPaymentProof[]> {
  const { data, error } = await supabase
    .from('cg_payment_proofs')
    .select(
      'id, user_id, purpose, pack_id, amount_inr, credit_amount_inr, upi_id, utr_ref, project_id, project_title, screenshot_name, status, admin_note, unlock_token, reviewed_at, created_at'
    )
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(25);
  if (error || !data) return [];
  return data as CgPaymentProof[];
}

export async function fetchVideoUnlockForProject(
  userId: string,
  projectId: string
): Promise<CgVideoUnlock | null> {
  const { data, error } = await supabase
    .from('cg_video_unlocks')
    .select('*')
    .eq('user_id', userId)
    .eq('project_id', projectId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!error && data) return data as CgVideoUnlock;

  // Fallback check if approved proof exists with unlock_token
  const { data: proof } = await supabase
    .from('cg_payment_proofs')
    .select('id, user_id, project_id, project_title, amount_inr, unlock_token, created_at')
    .eq('user_id', userId)
    .eq('project_id', projectId)
    .eq('status', 'approved')
    .not('unlock_token', 'is', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (proof?.unlock_token) {
    return {
      id: proof.id,
      user_id: proof.user_id,
      project_id: proof.project_id || projectId,
      project_title: proof.project_title || 'ZingAI Reel',
      amount_inr: proof.amount_inr,
      source: 'upi_manual_approved',
      unlock_token: proof.unlock_token,
      proof_id: proof.id,
      created_at: proof.created_at,
    };
  }
  return null;
}

export async function logReelMetadataToSupabase(
  userId: string,
  project: ReelProject,
  status: 'draft' | 'ready' | 'exported'
): Promise<void> {
  const wordCount = project.segments.reduce((n, s) => n + s.words.length, 0);
  const { data: existing } = await supabase
    .from('cg_project_logs')
    .select('id')
    .eq('user_id', userId)
    .eq('local_project_id', project.id)
    .maybeSingle();

  if (existing?.id) {
    await supabase
      .from('cg_project_logs')
      .update({
        title: project.title,
        language_id: project.languageId,
        template_id: project.style.id,
        duration_sec: +project.durationSec.toFixed(2),
        word_count: wordCount,
        status,
        updated_at: new Date().toISOString(),
      })
      .eq('id', existing.id)
      .eq('user_id', userId);
  } else {
    await supabase.from('cg_project_logs').insert({
      user_id: userId,
      title: project.title,
      language_id: project.languageId,
      template_id: project.style.id,
      duration_sec: +project.durationSec.toFixed(2),
      word_count: wordCount,
      status,
      local_project_id: project.id,
    });
  }
}

export async function fetchDashboardData(userId: string): Promise<{
  projectLogs: CgProjectLog[];
  stylePresets: CgStylePreset[];
  usageEvents: CgUsageEvent[];
  paymentProofs: CgPaymentProof[];
  videoUnlocks: CgVideoUnlock[];
  schemaMissing: boolean;
}> {
  const [logsRes, stylesRes, eventsRes, proofsRes, unlocksRes] = await Promise.all([
    supabase
      .from('cg_project_logs')
      .select('*')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .limit(20),
    supabase
      .from('cg_style_presets')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(20),
    supabase
      .from('cg_usage_events')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(25),
    supabase
      .from('cg_payment_proofs')
      .select(
        'id, user_id, purpose, pack_id, amount_inr, credit_amount_inr, upi_id, utr_ref, project_id, project_title, screenshot_name, status, admin_note, unlock_token, reviewed_at, created_at'
      )
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(20),
    supabase
      .from('cg_video_unlocks')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(20),
  ]);

  const schemaMissing =
    isMissingSchemaError(logsRes.error) ||
    isMissingSchemaError(stylesRes.error) ||
    isMissingSchemaError(eventsRes.error) ||
    isMissingSchemaError(proofsRes.error) ||
    isMissingSchemaError(unlocksRes.error);

  return {
    projectLogs: (logsRes.data as CgProjectLog[]) || [],
    stylePresets: (stylesRes.data as CgStylePreset[]) || [],
    usageEvents: (eventsRes.data as CgUsageEvent[]) || [],
    paymentProofs: (proofsRes.data as CgPaymentProof[]) || [],
    videoUnlocks: (unlocksRes.data as CgVideoUnlock[]) || [],
    schemaMissing,
  };
}

export async function saveStylePresetToSupabase(
  userId: string,
  style: StyleDNA
): Promise<void> {
  await supabase.from('cg_style_presets').insert({
    user_id: userId,
    preset_name: style.presetName,
    style_json: style,
  });
}

export async function deleteStylePresetFromSupabase(
  userId: string,
  presetId: string
): Promise<void> {
  await supabase
    .from('cg_style_presets')
    .delete()
    .eq('id', presetId)
    .eq('user_id', userId);
}

export async function deleteProjectLogFromSupabase(
  userId: string,
  logId: string
): Promise<void> {
  await supabase
    .from('cg_project_logs')
    .delete()
    .eq('id', logId)
    .eq('user_id', userId);
}

export async function joinBigVideoWaitlist(
  email: string,
  useCase: string,
  userId?: string
): Promise<{ ok: boolean; error?: string; schemaMissing?: boolean }> {
  const { error } = await supabase.from('cg_bigvideo_waitlist').insert({
    email: email.trim(),
    use_case: useCase.trim(),
    user_id: userId || null,
  });
  if (error) {
    return {
      ok: false,
      schemaMissing: isMissingSchemaError(error),
      error: error.message,
    };
  }
  return { ok: true };
}
