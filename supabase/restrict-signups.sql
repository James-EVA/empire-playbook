-- sign-up lock. v1 applied 30 Nov 2026 as migration restrict_signups_to_james (james only).
-- v2 applied 30 Nov 2026 as migration viewer_access_juno: james + juno (read-only viewer) can be created as users. nobody else.
create schema if not exists epb_private;
revoke all on schema epb_private from public, anon, authenticated;
grant usage on schema epb_private to supabase_auth_admin;
create or replace function epb_private.allowed_signup()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if lower(coalesce(new.email, '')) not in ('james@processperfect.com.au', 'juno@processperfect.com.au') then
    raise exception 'sign-ups are restricted for this app';
  end if;
  return new;
end $$;
revoke all on function epb_private.allowed_signup() from public, anon, authenticated;
grant execute on function epb_private.allowed_signup() to supabase_auth_admin;
drop trigger if exists epb_only_james on auth.users;
drop trigger if exists epb_allowed_signup on auth.users;
create trigger epb_allowed_signup before insert or update of email on auth.users for each row execute function epb_private.allowed_signup();
drop function if exists epb_private.only_james();
