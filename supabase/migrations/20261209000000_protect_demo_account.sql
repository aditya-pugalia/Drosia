-- The shared admin account's password is printed on the sign-in page, so anyone can sign in with it.
-- Stop visitors from changing its password or email, which would lock everyone else out.
-- Keep the email in step with src/demo-account.js. To reset the account yourself, drop this trigger first.
create or replace function public.protect_demo_account()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if lower(old.email) = 'admin@drosia.app'
    and (new.encrypted_password is distinct from old.encrypted_password
      or new.email is distinct from old.email) then
    raise exception 'The shared demo account can''t be changed.';
  end if;
  return new;
end;
$$;

revoke all on function public.protect_demo_account() from public, anon, authenticated;

drop trigger if exists protect_demo_account on auth.users;
create trigger protect_demo_account
  before update on auth.users
  for each row execute function public.protect_demo_account();
