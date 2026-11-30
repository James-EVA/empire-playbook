-- applied 30 Nov 2026 as migration restrict_signups_to_james: only james@processperfect.com.au can ever be created as a user.
create schema if not exists epb_private;
revoke all on schema epb_private from public, anon, authenticated;
grant usage on schema epb_private to supabase_auth_admin;
create or replace function epb_private.only_james()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if lower(coalesce(new.email, '')) <> 'james@processperfect.com.au' then
    raise exception 'sign-ups are restricted for this app';
  end if;
  return new;
end $$;
revoke all on function epb_private.only_james() from public, anon, authenticated;
grant execute on function epb_private.only_james() to supabase_auth_admin;
drop trigger if exists epb_only_james on auth.users;
create trigger epb_only_james before insert or update of email on auth.users for each row execute function epb_private.only_james();
