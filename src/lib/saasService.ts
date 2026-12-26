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
  reels_created_count: number;
  exports_count: number;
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
    | 'wallet_topup';
  credits_delta: number;
  description: string;
  created_at: string;
}

export interface CgPaymentProof {
  id: string;
  user_id: string;
  purpose: 'single_video_unlock' | 'wallet_topup';
  amount_inr: number;
  upi_id: string;
  utr_ref: string;
  project_id?: string | null;
  screenshot_name: string;
  status: string;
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
  const nextCredits = Math.max(0, params.currentProfile.credits_balance + params.creditsDelta);
  const nextReels =
    params.currentProfile.reels_created_count + (params.incrementReels ? 1 : 0);
  const nextExports =
    params.currentProfile.exports_count + (params.incrementExports ? 1 : 0);

  const { data, error } = await supabase
    .from('cg_profiles')
    .update({
      credits_balance: nextCredits,
      reels_created_count: nextReels,
      exports_count: nextExports,
      updated_at: new Date().toISOString(),
    })
    .eq('id', params.userId)
    .select('*')
    .single();

  if (error) return { error: error.message };

  await supabase.from('cg_usage_events').insert({
    user_id: params.userId,
    event_type: params.eventType,
    credits_delta: params.creditsDelta,
    description: params.description,
  });

  return { profile: data as CgProfile };
}

export async function topUpWalletViaUpiProof(params: {
  userId: string;
  currentProfile: CgProfile;
  packId: WalletTopupPack['id'];
  utrRef: string;
  screenshotName: string;
}): Promise<{ profile?: CgProfile; error?: string }> {
  const pack = WALLET_TOPUP_PACKS.find((p) => p.id === params.packId) || WALLET_TOPUP_PACKS[0];
  const nextBalance = params.currentProfile.credits_balance + pack.creditInr;

  const { data, error } = await supabase
    .from('cg_profiles')
    .update({
      plan_tier: 'pay_as_you_go',
      credits_balance: nextBalance,
      updated_at: new Date().toISOString(),
    })
    .eq('id', params.userId)
    .select('*')
    .single();

  if (error) return { error: error.message };

  await Promise.all([
    supabase.from('cg_payment_proofs').insert({
      user_id: params.userId,
      purpose: 'wallet_topup',
      amount_inr: pack.payInr,
      upi_id: OWNER_UPI_ID,
      utr_ref: params.utrRef.trim(),
      screenshot_name: params.screenshotName,
      status: 'verified_auto',
    }),
    supabase.from('cg_usage_events').insert({
      user_id: params.userId,
      event_type: 'wallet_topup',
      credits_delta: pack.creditInr,
      description: `UPI Top-Up (${pack.name}: Paid ₹${pack.payInr}, Credited +₹${pack.creditInr})`,
    }),
  ]);

  return { profile: data as CgProfile };
}

export async function recordSingleVideoUpiProof(params: {
  userId: string;
  projectId: string;
  projectTitle: string;
  amountInr: number;
  utrRef: string;
  screenshotName: string;
}): Promise<{ error?: string }> {
  const { error } = await supabase.from('cg_payment_proofs').insert({
    user_id: params.userId,
    purpose: 'single_video_unlock',
    amount_inr: params.amountInr,
    upi_id: OWNER_UPI_ID,
    utr_ref: params.utrRef.trim(),
    project_id: params.projectId,
    screenshot_name: params.screenshotName,
    status: 'verified_auto',
  });

  if (!error) {
    await supabase.from('cg_usage_events').insert({
      user_id: params.userId,
      event_type: 'mp4_download_unlock',
      credits_delta: -params.amountInr,
      description: `UPI Unlock MP4 (${params.projectTitle} • ₹${params.amountInr})`,
    });
  }

  return { error: error?.message };
}

export async function unlockDownloadViaWallet(params: {
  userId: string;
  currentProfile: CgProfile;
  projectId: string;
  projectTitle: string;
  amountInr: number;
}): Promise<{ profile?: CgProfile; unlockToken?: string; error?: string }> {
  if (params.currentProfile.credits_balance < params.amountInr) {
    return {
      error: `Insufficient wallet balance (₹${params.currentProfile.credits_balance} available, ₹${params.amountInr} needed).`,
    };
  }

  const nextBalance = params.currentProfile.credits_balance - params.amountInr;
  const { data, error } = await supabase
    .from('cg_profiles')
    .update({
      credits_balance: nextBalance,
      updated_at: new Date().toISOString(),
    })
    .eq('id', params.userId)
    .select('*')
    .single();

  if (error) return { error: error.message };

  await supabase.from('cg_usage_events').insert({
    user_id: params.userId,
    event_type: 'mp4_download_unlock',
    credits_delta: -params.amountInr,
    description: `Wallet Unlock MP4 (${params.projectTitle} • ₹${params.amountInr})`,
  });

  try {
    const tokenRes = await fetch(apiUrl('/api/payments/wallet-unlock'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: params.projectId,
        amountInr: params.amountInr,
        userId: params.userId,
      }),
    });
    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.receiptId) {
      return { profile: data as CgProfile, error: tokenData.error || 'Wallet receipt failed' };
    }
    return { profile: data as CgProfile, unlockToken: tokenData.receiptId };
  } catch (err) {
    return {
      profile: data as CgProfile,
      error: err instanceof Error ? err.message : 'Server unlock request failed',
    };
  }
}

export async function topUpWalletBalance(
  userId: string,
  currentProfile: CgProfile,
  packId: WalletTopupPack['id']
): Promise<{ profile?: CgProfile; error?: string }> {
  return topUpWalletViaUpiProof({
    userId,
    currentProfile,
    packId,
    utrRef: 'MANUAL_PACK',
    screenshotName: 'direct_topup.png',
  });
}

export async function upgradePlanTier(
  userId: string,
  currentProfile: CgProfile,
  planTier: PlanTier
): Promise<{ profile?: CgProfile; error?: string }> {
  const plan = SAAS_PLANS.find((p) => p.id === planTier) || SAAS_PLANS[0];
  const nextCredits = Math.max(currentProfile.credits_balance, plan.monthlyCredits);

  const { data, error } = await supabase
    .from('cg_profiles')
    .update({
      plan_tier: planTier,
      credits_balance: nextCredits,
      updated_at: new Date().toISOString(),
    })
    .eq('id', userId)
    .select('*')
    .single();

  if (error) return { error: error.message };

  await supabase.from('cg_usage_events').insert({
    user_id: userId,
    event_type: 'plan_upgraded',
    credits_delta: nextCredits - currentProfile.credits_balance,
    description: `Activated ${plan.name} (Wallet ₹${nextCredits})`,
  });

  return { profile: data as CgProfile };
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
  schemaMissing: boolean;
}> {
  const [logsRes, stylesRes, eventsRes] = await Promise.all([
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
      .limit(15),
  ]);

  const schemaMissing =
    isMissingSchemaError(logsRes.error) ||
    isMissingSchemaError(stylesRes.error) ||
    isMissingSchemaError(eventsRes.error);

  return {
    projectLogs: (logsRes.data as CgProjectLog[]) || [],
    stylePresets: (stylesRes.data as CgStylePreset[]) || [],
    usageEvents: (eventsRes.data as CgUsageEvent[]) || [],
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
