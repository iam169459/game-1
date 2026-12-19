-- Device Tycoon cloud schema (Phase 6)
-- Run in Supabase SQL editor. Reversible: see rollback.sql.

create extension if not exists pgcrypto;

-- ============ profiles (created automatically for every auth user) ============
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null,
  email text,
  created_at timestamptz not null default now(),
  last_login timestamptz,
  status text not null default 'active',
  prefs jsonb not null default '{}'::jsonb
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, username, email, last_login)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1), 'player'),
    new.email,
    now()
  )
  on conflict (id) do update set last_login = now();
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.touch_last_login()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set last_login = now() where id = new.id;
  return new;
end;
$$;

drop trigger if exists on_auth_user_login on auth.users;
create trigger on_auth_user_login
  after update on auth.users
  for each row execute function public.touch_last_login();

-- ============ companies (one row per save slot; authoritative state) ============
create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null default 'Company',
  slot int not null check (slot between 1 and 3),
  state jsonb not null,
  version int not null default 1,
  speed int not null default 1,
  paused boolean not null default false,
  abs_day bigint not null default 0,
  last_sim_at timestamptz not null default now(),
  active_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, slot)
);

-- ============ backup_records ============
create table if not exists public.backup_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  company_id uuid references public.companies(id) on delete cascade,
  slot int not null,
  type text not null check (type in ('auto_daily','auto_weekly','auto_monthly','manual','pre_restore','import')),
  name text not null,
  state jsonb not null,
  size int not null default 0,
  created_at timestamptz not null default now()
);

-- ============ simulation_events (offline reports, milestone alerts) ============
create table if not exists public.simulation_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  company_id uuid references public.companies(id) on delete cascade,
  kind text not null,
  data jsonb not null default '{}'::jsonb,
  seen boolean not null default false,
  created_at timestamptz not null default now()
);

-- ============ simulation_ticks (journal of catch-up runs) ============
create table if not exists public.simulation_ticks (
  id bigint generated always as identity primary key,
  company_id uuid not null references public.companies(id) on delete cascade,
  from_day bigint not null,
  to_day bigint not null,
  processed_at timestamptz not null default now(),
  duration_ms int not null default 0
);

-- ============ admin stats (security definer; callable only by admins) ============
create or replace function public.admin_stats()
returns jsonb language sql security definer set search_path = public stable as $$
  select jsonb_build_object(
    'accounts',       (select count(*) from auth.users),
    'active_players', (select count(*) from public.companies where active_until > now() - interval '15 minutes'),
    'companies',      (select count(*) from public.companies),
    'last_sim',       (select max(processed_at) from public.simulation_ticks),
    'ticks_24h',      (select count(*) from public.simulation_ticks where processed_at > now() - interval '24 hours'),
    'failed_24h',     (select count(*) from public.simulation_ticks where duration_ms < 0),
    'backups',        (select count(*) from public.backup_records),
    'backup_bytes',   (select coalesce(sum(size),0) from public.backup_records),
    'events_unseen',  (select count(*) from public.simulation_events where not seen)
  );
$$;

-- ============ Row Level Security ============
alter table public.profiles enable row level security;
alter table public.companies enable row level security;
alter table public.backup_records enable row level security;
alter table public.simulation_events enable row level security;
alter table public.simulation_ticks enable row level security;

drop policy if exists profiles_self on public.profiles;
create policy profiles_self on public.profiles
  for all using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists companies_self on public.companies;
create policy companies_self on public.companies
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists backups_self on public.backup_records;
create policy backups_self on public.backup_records
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists events_self on public.simulation_events;
create policy events_self on public.simulation_events
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- simulation_ticks is an internal worker journal. Do not grant client roles
-- broad read/write access; server functions use the service key, which bypasses RLS.
drop policy if exists ticks_self on public.simulation_ticks;

-- ============ indexes ============
create index if not exists companies_due_idx on public.companies (last_sim_at) where paused = false;
create index if not exists backups_user_idx on public.backup_records (user_id, created_at desc);
create index if not exists events_user_idx on public.simulation_events (user_id, seen, created_at desc);

-- The admin aggregate is called only by /api/admin using the service key.
-- Do not expose account or operational aggregates to ordinary client sessions.
revoke all on function public.admin_stats() from public, anon, authenticated;
grant execute on function public.admin_stats() to service_role;
