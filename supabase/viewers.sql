-- read-only viewers. applied 30 Nov 2026 as part of migration viewer_access_juno. run after schema.sql + restrict-signups.sql.
-- a viewer can SELECT the owner's rows in every table. writes stay owner-only via the epb_owner policy (schema.sql).
-- to add a viewer: add their email to restrict-signups.sql AND insert a row here (and to app.js CFG.viewerEmails).
create table if not exists epb_private.viewers (
  owner_id uuid not null references auth.users(id) on delete cascade,
  viewer_email text not null check (viewer_email = lower(viewer_email)),
  created_at timestamptz not null default now(),
  primary key (owner_id, viewer_email)
);
alter table epb_private.viewers enable row level security;
revoke all on epb_private.viewers from public, anon, authenticated;

-- security definer so policies can read epb_private.viewers without granting the table to authenticated.
create or replace function epb_private.can_view(row_owner uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from epb_private.viewers v
    where v.owner_id = row_owner
      and v.viewer_email = lower(coalesce((select auth.jwt() ->> 'email'), ''))
  )
$$;
revoke all on function epb_private.can_view(uuid) from public, anon;
grant usage on schema epb_private to authenticated;
grant execute on function epb_private.can_view(uuid) to authenticated;

insert into epb_private.viewers (owner_id, viewer_email)
select id, 'juno@processperfect.com.au' from auth.users where lower(email) = 'james@processperfect.com.au'
on conflict do nothing;

do $$
declare t text;
begin
  foreach t in array array['sessions','forms','commitments','pages','entries','pillar_snapshots','role_sheets'] loop
    execute format('drop policy if exists epb_viewer_read on public.%I', t);
    execute format('create policy epb_viewer_read on public.%I for select to authenticated using (epb_private.can_view(owner_id))', t);
  end loop;
end $$;
