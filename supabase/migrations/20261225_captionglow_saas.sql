-- ZingAI SaaS Isolated Schema (prefixed cg_ so existing tables remain untouched)
-- Fully idempotent: safe to run on a fresh database OR re-run to upgrade existing cg_* tables.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- 1. User Business Profile, Pay-Per-Video Wallet (INR ₹) & Usage Counters
create table if not exists public.cg_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null default '',
  plan_tier text not null default 'pay_as_you_go',
  credits_balance integer not null default 0 check (credits_balance >= 0),
  total_topup_inr integer not null default 0 check (total_topup_inr >= 0),
  total_spent_inr integer not null default 0 check (total_spent_inr >= 0),
  reels_created_count integer not null default 0 check (reels_created_count >= 0),
  exports_count integer not null default 0 check (exports_count >= 0),
  is_blocked boolean not null default false,
  last_active_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.cg_profiles
  add column if not exists total_topup_inr integer not null default 0,
  add column if not exists total_spent_inr integer not null default 0,
  add column if not exists is_blocked boolean not null default false,
  add column if not exists last_active_at timestamptz not null default now();

alter table public.cg_profiles
  alter column plan_tier set default 'pay_as_you_go',
  alter column credits_balance set default 0;

alter table public.cg_profiles
  drop constraint if exists cg_profiles_plan_tier_check;
alter table public.cg_profiles
  add constraint cg_profiles_plan_tier_check
  check (plan_tier in ('pay_as_you_go', 'free', 'creator', 'pro_agency'));

alter table public.cg_profiles enable row level security;

drop policy if exists "cg_profiles_select_own" on public.cg_profiles;
create policy "cg_profiles_select_own"
  on public.cg_profiles for select
  to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "cg_profiles_insert_own" on public.cg_profiles;
create policy "cg_profiles_insert_own"
  on public.cg_profiles for insert
  to authenticated
  with check ((select auth.uid()) = id and credits_balance = 0 and total_topup_inr = 0 and total_spent_inr = 0 and is_blocked = false);

drop policy if exists "cg_profiles_update_own" on public.cg_profiles;
create policy "cg_profiles_update_own"
  on public.cg_profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Guard wallet & moderation fields against direct client-side manipulation
create or replace function private.protect_cg_profile_wallet()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(current_setting('app.wallet_rpc', true), '') <> 'allow'
     and current_user not in ('postgres', 'supabase_admin')
     and coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    if new.credits_balance is distinct from old.credits_balance
       or new.total_topup_inr is distinct from old.total_topup_inr
       or new.total_spent_inr is distinct from old.total_spent_inr
       or new.is_blocked is distinct from old.is_blocked then
      raise exception 'Direct wallet modification is not permitted';
    end if;
  end if;
  return new;
end;
$$;

revoke execute on function private.protect_cg_profile_wallet() from public, anon, authenticated;

drop trigger if exists trg_protect_cg_profile_wallet on public.cg_profiles;
create trigger trg_protect_cg_profile_wallet
  before update on public.cg_profiles
  for each row execute procedure private.protect_cg_profile_wallet();

-- 2. Reel Project Metadata Logs (Heavy video blobs stay in user's local device storage!)
create table if not exists public.cg_project_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  language_id text not null default 'tanglish',
  template_id text not null default 'afterglow_editorial',
  duration_sec numeric(8, 2) not null default 0,
  word_count integer not null default 0,
  status text not null default 'ready' check (status in ('draft', 'ready', 'exported')),
  local_project_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists cg_project_logs_user_id_idx
  on public.cg_project_logs (user_id, updated_at desc);

alter table public.cg_project_logs enable row level security;

drop policy if exists "cg_project_logs_select_own" on public.cg_project_logs;
create policy "cg_project_logs_select_own"
  on public.cg_project_logs for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "cg_project_logs_insert_own" on public.cg_project_logs;
create policy "cg_project_logs_insert_own"
  on public.cg_project_logs for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "cg_project_logs_update_own" on public.cg_project_logs;
create policy "cg_project_logs_update_own"
  on public.cg_project_logs for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "cg_project_logs_delete_own" on public.cg_project_logs;
create policy "cg_project_logs_delete_own"
  on public.cg_project_logs for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 3. Saved Editing Style Presets
create table if not exists public.cg_style_presets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  preset_name text not null,
  style_json jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists cg_style_presets_user_id_idx
  on public.cg_style_presets (user_id, created_at desc);

alter table public.cg_style_presets enable row level security;

drop policy if exists "cg_style_presets_select_own" on public.cg_style_presets;
create policy "cg_style_presets_select_own"
  on public.cg_style_presets for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "cg_style_presets_insert_own" on public.cg_style_presets;
create policy "cg_style_presets_insert_own"
  on public.cg_style_presets for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "cg_style_presets_delete_own" on public.cg_style_presets;
create policy "cg_style_presets_delete_own"
  on public.cg_style_presets for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 4. Pay-Per-Video Wallet & Usage Events Ledger
create table if not exists public.cg_usage_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null,
  credits_delta integer not null default 0,
  description text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.cg_usage_events
  drop constraint if exists cg_usage_events_event_type_check;
alter table public.cg_usage_events
  add constraint cg_usage_events_event_type_check
  check (
    event_type in (
      'welcome_bonus',
      'reel_generated',
      'mp4_exported',
      'mp4_download_unlock',
      'style_cloned',
      'plan_upgraded',
      'wallet_topup',
      'admin_wallet_credit',
      'admin_wallet_debit',
      'upi_proof_submitted',
      'upi_proof_rejected'
    )
  );

create index if not exists cg_usage_events_user_id_idx
  on public.cg_usage_events (user_id, created_at desc);

alter table public.cg_usage_events enable row level security;

drop policy if exists "cg_usage_events_select_own" on public.cg_usage_events;
create policy "cg_usage_events_select_own"
  on public.cg_usage_events for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "cg_usage_events_insert_own" on public.cg_usage_events;
create policy "cg_usage_events_insert_own"
  on public.cg_usage_events for insert
  to authenticated
  with check ((select auth.uid()) = user_id and credits_delta <= 0);

-- 5. Big Video -> Reels Factory (Coming Soon) Early Access Waitlist
create table if not exists public.cg_bigvideo_waitlist (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  email text not null,
  use_case text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists cg_bigvideo_waitlist_user_id_idx
  on public.cg_bigvideo_waitlist (user_id);

alter table public.cg_bigvideo_waitlist enable row level security;

drop policy if exists "cg_waitlist_insert_any" on public.cg_bigvideo_waitlist;
create policy "cg_waitlist_insert_any"
  on public.cg_bigvideo_waitlist for insert
  to anon, authenticated
  with check (user_id is null or (select auth.uid()) = user_id);

drop policy if exists "cg_waitlist_select_own" on public.cg_bigvideo_waitlist;
create policy "cg_waitlist_select_own"
  on public.cg_bigvideo_waitlist for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- 6. UPI Payment Screenshot Proofs (Manual Admin Review Queue for 8098824262@paytm)
create table if not exists public.cg_payment_proofs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  user_email text not null default '',
  user_name text not null default '',
  purpose text not null check (purpose in ('single_video_unlock', 'wallet_topup')),
  pack_id text,
  amount_inr integer not null check (amount_inr > 0),
  credit_amount_inr integer not null default 0 check (credit_amount_inr >= 0),
  upi_id text not null default '8098824262@paytm',
  utr_ref text not null default '',
  project_id text,
  project_title text not null default '',
  screenshot_name text not null,
  screenshot_data_url text not null default '',
  status text not null default 'pending',
  admin_note text not null default '',
  unlock_token text,
  reviewed_at timestamptz,
  reviewed_by text,
  created_at timestamptz not null default now()
);

alter table public.cg_payment_proofs
  add column if not exists user_email text not null default '',
  add column if not exists user_name text not null default '',
  add column if not exists pack_id text,
  add column if not exists credit_amount_inr integer not null default 0,
  add column if not exists project_title text not null default '',
  add column if not exists screenshot_data_url text not null default '',
  add column if not exists admin_note text not null default '',
  add column if not exists unlock_token text,
  add column if not exists reviewed_at timestamptz,
  add column if not exists reviewed_by text;

do $$
declare r record;
begin
  for r in
    select c.conname
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public'
      and t.relname = 'cg_payment_proofs'
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) like '%status%'
  loop
    execute format('alter table public.cg_payment_proofs drop constraint %I', r.conname);
  end loop;
end $$;

alter table public.cg_payment_proofs
  alter column status set default 'pending';

alter table public.cg_payment_proofs
  add constraint cg_payment_proofs_status_check
  check (status in ('pending', 'approved', 'rejected', 'verified_auto'));

create index if not exists cg_payment_proofs_user_id_idx
  on public.cg_payment_proofs (user_id, created_at desc);

create index if not exists cg_payment_proofs_status_created_idx
  on public.cg_payment_proofs (status, created_at desc);

alter table public.cg_payment_proofs enable row level security;

drop policy if exists "cg_payment_proofs_select_own" on public.cg_payment_proofs;
create policy "cg_payment_proofs_select_own"
  on public.cg_payment_proofs for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "cg_payment_proofs_insert_own" on public.cg_payment_proofs;
create policy "cg_payment_proofs_insert_own"
  on public.cg_payment_proofs for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and status = 'pending'
    and unlock_token is null
    and reviewed_at is null
  );

-- 7. Verified Video Export Unlock Receipts (created ONLY by Wallet RPC or Admin approval)
create table if not exists public.cg_video_unlocks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id text not null,
  project_title text not null default '',
  amount_inr integer not null check (amount_inr >= 29),
  source text not null check (source in ('wallet', 'upi_manual_approved', 'admin_grant')),
  unlock_token text not null unique,
  proof_id uuid references public.cg_payment_proofs(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists cg_video_unlocks_user_proj_idx
  on public.cg_video_unlocks (user_id, project_id);

alter table public.cg_video_unlocks enable row level security;

drop policy if exists "cg_video_unlocks_select_own" on public.cg_video_unlocks;
create policy "cg_video_unlocks_select_own"
  on public.cg_video_unlocks for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- 8. Atomic Wallet Spend RPC (real duration-tiered INR debit inside Postgres transaction)
create or replace function public.spend_wallet_for_video(
  p_project_id text,
  p_project_title text,
  p_duration_sec numeric
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_price integer;
  v_prof public.cg_profiles%rowtype;
  v_existing public.cg_video_unlocks%rowtype;
  v_new_balance integer;
  v_token text;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if coalesce(trim(p_project_id), '') = '' then
    raise exception 'Project ID is required';
  end if;

  v_price := case
    when coalesce(p_duration_sec, 0) <= 30 then 29
    when coalesce(p_duration_sec, 0) <= 45 then 49
    else 79
  end;

  select *
  into v_existing
  from public.cg_video_unlocks
  where user_id = v_uid
    and project_id = p_project_id
    and amount_inr >= v_price
  order by created_at desc
  limit 1;

  select *
  into v_prof
  from public.cg_profiles
  where id = v_uid
  for update;

  if not found then
    raise exception 'Creator profile not found';
  end if;

  if v_prof.is_blocked then
    raise exception 'Account is currently restricted by admin';
  end if;

  if v_existing.id is not null then
    return jsonb_build_object(
      'ok', true,
      'already_unlocked', true,
      'unlock_token', v_existing.unlock_token,
      'amount_inr', v_existing.amount_inr,
      'new_balance', v_prof.credits_balance
    );
  end if;

  if v_prof.credits_balance < v_price then
    return jsonb_build_object(
      'ok', false,
      'error', format('Insufficient wallet balance (₹%s available, ₹%s required). Top up via UPI first.', v_prof.credits_balance, v_price),
      'required_inr', v_price,
      'current_balance', v_prof.credits_balance
    );
  end if;

  v_new_balance := v_prof.credits_balance - v_price;
  v_token := 'wal_' || replace(gen_random_uuid()::text, '-', '');

  perform set_config('app.wallet_rpc', 'allow', true);

  update public.cg_profiles
  set
    credits_balance = v_new_balance,
    total_spent_inr = total_spent_inr + v_price,
    last_active_at = now(),
    updated_at = now()
  where id = v_uid;

  insert into public.cg_video_unlocks (
    user_id, project_id, project_title, amount_inr, source, unlock_token
  ) values (
    v_uid, p_project_id, coalesce(nullif(trim(p_project_title), ''), 'ZingAI Reel'), v_price, 'wallet', v_token
  );

  insert into public.cg_usage_events (
    user_id, event_type, credits_delta, description, metadata
  ) values (
    v_uid,
    'mp4_download_unlock',
    -v_price,
    format('Wallet Unlock MP4 (%s • ₹%s)', coalesce(nullif(trim(p_project_title), ''), 'Reel'), v_price),
    jsonb_build_object('project_id', p_project_id, 'unlock_token', v_token)
  );

  return jsonb_build_object(
    'ok', true,
    'already_unlocked', false,
    'unlock_token', v_token,
    'amount_inr', v_price,
    'new_balance', v_new_balance
  );
end;
$$;

revoke all on function public.spend_wallet_for_video(text, text, numeric) from public, anon;
grant execute on function public.spend_wallet_for_video(text, text, numeric) to authenticated;

-- 9. Auto-provision cg_profiles row on new auth.users signup
create or replace function private.handle_new_cg_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.cg_profiles (id, email, full_name, plan_tier, credits_balance)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    'pay_as_you_go',
    0
  )
  on conflict (id) do nothing;

  insert into public.cg_usage_events (user_id, event_type, credits_delta, description)
  values (new.id, 'welcome_bonus', 0, 'Created ZingAI SaaS Account (Free Studio Preview)');

  return new;
end;
$$;

revoke execute on function private.handle_new_cg_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created_cg on auth.users;
create trigger on_auth_user_created_cg
  after insert on auth.users
  for each row execute procedure private.handle_new_cg_user();

-- 10. Explicit Data API role grants
grant usage on schema public to anon, authenticated;
grant select, insert, update on public.cg_profiles to authenticated;
grant select, insert, update, delete on public.cg_project_logs to authenticated;
grant select, insert, delete on public.cg_style_presets to authenticated;
grant select, insert on public.cg_usage_events to authenticated;
grant insert on public.cg_bigvideo_waitlist to anon, authenticated;
grant select on public.cg_bigvideo_waitlist to authenticated;
grant select, insert on public.cg_payment_proofs to authenticated;
grant select on public.cg_video_unlocks to authenticated;
