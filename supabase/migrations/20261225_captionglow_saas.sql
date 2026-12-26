-- CaptionGlow SaaS Isolated Schema (prefixed cg_ so existing tables remain untouched)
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
  reels_created_count integer not null default 0 check (reels_created_count >= 0),
  exports_count integer not null default 0 check (exports_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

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
  with check ((select auth.uid()) = id);

drop policy if exists "cg_profiles_update_own" on public.cg_profiles;
create policy "cg_profiles_update_own"
  on public.cg_profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- 2. Reel Project Metadata Logs (Heavy video blobs stay in user's local laptop/mobile storage!)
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

-- 3. Saved Editing Style Presets (lightweight JSON only, synced across devices)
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
      'wallet_topup'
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
  with check ((select auth.uid()) = user_id);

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

-- 6. UPI Payment Screenshot Proofs (for Paytm/GPay/PhonePe UPI 8098824262@paytm audit)
create table if not exists public.cg_payment_proofs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  purpose text not null check (purpose in ('single_video_unlock', 'wallet_topup')),
  amount_inr integer not null check (amount_inr > 0),
  upi_id text not null default '8098824262@paytm',
  utr_ref text not null default '',
  project_id text,
  screenshot_name text not null,
  status text not null default 'verified_auto' check (status in ('pending', 'verified_auto', 'rejected')),
  created_at timestamptz not null default now()
);

create index if not exists cg_payment_proofs_user_id_idx
  on public.cg_payment_proofs (user_id, created_at desc);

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
  with check ((select auth.uid()) = user_id);

-- 7. Auto-provision cg_profiles row on new auth.users signup (in private non-exposed schema)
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
  values (new.id, 'welcome_bonus', 0, 'Created CaptionGlow SaaS Account (Free Preview Mode)');

  return new;
end;
$$;

revoke execute on function private.handle_new_cg_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created_cg on auth.users;
create trigger on_auth_user_created_cg
  after insert on auth.users
  for each row execute procedure private.handle_new_cg_user();

-- 8. Explicit Data API role grants
grant usage on schema public to anon, authenticated;
grant select, insert, update on public.cg_profiles to authenticated;
grant select, insert, update, delete on public.cg_project_logs to authenticated;
grant select, insert, delete on public.cg_style_presets to authenticated;
grant select, insert on public.cg_usage_events to authenticated;
grant insert on public.cg_bigvideo_waitlist to anon, authenticated;
grant select on public.cg_bigvideo_waitlist to authenticated;
grant select, insert on public.cg_payment_proofs to authenticated;
