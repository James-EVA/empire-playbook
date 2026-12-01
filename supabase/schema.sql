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

-- merge a partial save into the stored row. keys the client did not send stay as they are,
-- including keys added outside the app (for example pages.data.notes).
create or replace function public.epb_merge_save(p_table text, p_id uuid, p_patch jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  rec jsonb;
  data_patch jsonb;
begin
  if p_id is null or p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'missing patch';
  end if;
  p_patch := p_patch - 'id' - 'owner_id' - 'created_at' - 'updated_at';
  data_patch := coalesce(p_patch -> 'data', '{}'::jsonb);
  if jsonb_typeof(data_patch) <> 'object' then
    data_patch := '{}'::jsonb;
  end if;

  if p_table = 'pages' then
    update public.pages
       set data = data || data_patch
     where id = p_id
     returning to_jsonb(pages.*) into rec;
  elsif p_table = 'forms' then
    update public.forms
       set data = data || data_patch,
           status = case when p_patch ? 'status' then p_patch->>'status' else status end,
           due_at = case when p_patch ? 'due_at' then nullif(p_patch->>'due_at', '')::timestamptz else due_at end
     where id = p_id
     returning to_jsonb(forms.*) into rec;
  elsif p_table = 'entries' then
    update public.entries
       set data = data || data_patch
     where id = p_id
     returning to_jsonb(entries.*) into rec;
  elsif p_table = 'commitments' then
    update public.commitments set
      title = case when p_patch ? 'title' then p_patch->>'title' else title end,
      who = case when p_patch ? 'who' then p_patch->>'who' else who end,
      slot_start = case when p_patch ? 'slot_start' then nullif(p_patch->>'slot_start', '')::timestamptz else slot_start end,
      slot_end = case when p_patch ? 'slot_end' then nullif(p_patch->>'slot_end', '')::timestamptz else slot_end end,
      due_at = case when p_patch ? 'due_at' then nullif(p_patch->>'due_at', '')::timestamptz else due_at end,
      status = case when p_patch ? 'status' then p_patch->>'status' else status end,
      source = case when p_patch ? 'source' then p_patch->>'source' else source end,
      notes = case when p_patch ? 'notes' then p_patch->>'notes' else notes end,
      sort = case when p_patch ? 'sort' then (p_patch->>'sort')::int else sort end,
      done_at = case when p_patch ? 'done_at' then nullif(p_patch->>'done_at', '')::timestamptz else done_at end,
      session_id = case when p_patch ? 'session_id' then nullif(p_patch->>'session_id', '')::uuid else session_id end
    where id = p_id
    returning to_jsonb(commitments.*) into rec;
  elsif p_table = 'sessions' then
    update public.sessions set
      number = case when p_patch ? 'number' then (p_patch->>'number')::int else number end,
      starts_at = case when p_patch ? 'starts_at' then nullif(p_patch->>'starts_at', '')::timestamptz else starts_at end,
      minutes = case when p_patch ? 'minutes' then (p_patch->>'minutes')::int else minutes end,
      status = case when p_patch ? 'status' then p_patch->>'status' else status end,
      coach = case when p_patch ? 'coach' then p_patch->>'coach' else coach end,
      notes = case when p_patch ? 'notes' then p_patch->>'notes' else notes end,
      links = case when p_patch ? 'links' then links || coalesce(p_patch->'links', '{}'::jsonb) else links end
    where id = p_id
    returning to_jsonb(sessions.*) into rec;
  elsif p_table = 'role_sheets' then
    update public.role_sheets set
      person = case when p_patch ? 'person' then p_patch->>'person' else person end,
      role = case when p_patch ? 'role' then p_patch->>'role' else role end,
      reports_to = case when p_patch ? 'reports_to' then p_patch->>'reports_to' else reports_to end,
      description = case when p_patch ? 'description' then p_patch->>'description' else description end,
      critical_factors = case when p_patch ? 'critical_factors' then coalesce(p_patch->'critical_factors', '[]'::jsonb) else critical_factors end,
      critical_numbers = case when p_patch ? 'critical_numbers' then coalesce(p_patch->'critical_numbers', '[]'::jsonb) else critical_numbers end,
      lag_kpis = case when p_patch ? 'lag_kpis' then coalesce(p_patch->'lag_kpis', '[]'::jsonb) else lag_kpis end,
      last_week = case when p_patch ? 'last_week' then p_patch->>'last_week' else last_week end,
      week_of = case when p_patch ? 'week_of' then nullif(p_patch->>'week_of', '')::date else week_of end
    where id = p_id
    returning to_jsonb(role_sheets.*) into rec;
  elsif p_table = 'pillar_snapshots' then
    update public.pillar_snapshots set
      taken_at = case when p_patch ? 'taken_at' then nullif(p_patch->>'taken_at', '')::timestamptz else taken_at end,
      ratings = case when p_patch ? 'ratings' then ratings || coalesce(p_patch->'ratings', '{}'::jsonb) else ratings end
    where id = p_id
    returning to_jsonb(pillar_snapshots.*) into rec;
  else
    raise exception 'unknown table';
  end if;

  if rec is null then
    raise exception 'not found';
  end if;
  return rec;
end;
$$;

revoke all on function public.epb_merge_save(text, uuid, jsonb) from public;
revoke all on function public.epb_merge_save(text, uuid, jsonb) from anon;
grant execute on function public.epb_merge_save(text, uuid, jsonb) to authenticated;
