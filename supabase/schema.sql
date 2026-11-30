-- empire playbook: schema + RLS. run once in the NEW project (SQL editor or MCP execute_sql).
-- access model: only the signed-in owner (james@processperfect.com.au) can read/write their rows. read-only viewers: see viewers.sql (select-only policy epb_viewer_read).
create extension if not exists pgcrypto;

create or replace function public.epb_is_owner(row_owner uuid)
returns boolean language sql stable security invoker set search_path = '' as $$
  select row_owner = (select auth.uid())
     and lower(coalesce((select auth.jwt() ->> 'email'), '')) = 'james@processperfect.com.au'
$$;

create or replace function public.epb_touch()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  number int not null,
  starts_at timestamptz not null,
  minutes int not null default 30,
  status text not null default 'booked' check (status in ('booked','done','cancelled')),
  coach text not null default 'MarieCris Beygel',
  notes text default '',
  links jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, number)
);

-- p46/50 session_focus_plan, p47/51 reflection, p48/52 return_to_coach
create table if not exists public.forms (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  session_id uuid not null references public.sessions(id) on delete cascade,
  kind text not null check (kind in ('return_to_coach','session_focus_plan','reflection')),
  data jsonb not null default '{}'::jsonb,
  status text not null default 'draft' check (status in ('draft','ready','sent_by_james')),
  due_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (session_id, kind)
);

create table if not exists public.commitments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  session_id uuid references public.sessions(id) on delete set null,
  title text not null,
  who text not null default 'James',
  slot_start timestamptz,
  slot_end timestamptz,
  due_at timestamptz,
  status text not null default 'todo' check (status in ('todo','scheduled','doing','done','dropped')),
  source text default '',
  notes text default '',
  sort int not null default 0,
  done_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- single handbook pages: library (p4), life_board (p6-7), life_dna (p11-15), pillars (p16-17), bank_zone (p18), branding (p20)
create table if not exists public.pages (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  key text not null,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, key)
);

-- repeating pages: unpacking + M.A.I.A (p22-29), mentoring / SGM (p30-45)
create table if not exists public.entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('unpacking','mentoring')),
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- pillar rating history (progress over the 12 months)
create table if not exists public.pillar_snapshots (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  taken_at timestamptz not null default now(),
  ratings jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- role definition standard: role description / critical factors / critical numbers / lag KPIs / last week
create table if not exists public.role_sheets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  person text not null,
  role text not null default '',
  reports_to text default '',
  description text default '',
  critical_factors jsonb not null default '[]'::jsonb,
  critical_numbers jsonb not null default '[]'::jsonb,
  lag_kpis jsonb not null default '[]'::jsonb,
  last_week text default '',
  week_of date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['sessions','forms','commitments','pages','entries','pillar_snapshots','role_sheets'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists epb_owner on public.%I', t);
    execute format('create policy epb_owner on public.%I for all to authenticated using (public.epb_is_owner(owner_id)) with check (public.epb_is_owner(owner_id))', t);
    execute format('drop trigger if exists epb_touch on public.%I', t);
    execute format('create trigger epb_touch before update on public.%I for each row execute function public.epb_touch()', t);
    execute format('create index if not exists %I on public.%I (owner_id)', t || '_owner_idx', t);
  end loop;
end $$;
create index if not exists forms_session_idx on public.forms (session_id);
create index if not exists commitments_session_idx on public.commitments (session_id);

revoke execute on function public.epb_is_owner(uuid) from anon;
