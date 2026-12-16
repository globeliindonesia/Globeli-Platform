-- Applied to Supabase project "Globeli Indonesia Platform" on 2026-12-16.
-- Fix: private.customer_defaults() was security definer, so private.is_privileged() was always true inside
-- it and customers could overwrite their own referral_code / signup_email. The trigger now runs as the
-- caller; only the auth.users lookup and the code generator run with elevated rights.

create or replace function private.signup_info(p_user uuid)
returns table (email text, provider text)
language sql
stable
security definer
set search_path = ''
as $$
  select u.email::text, u.raw_app_meta_data ->> 'provider' from auth.users u where u.id = p_user;
$$;

alter function private.new_referral_code() security definer;

create or replace function private.customer_defaults()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.referral_code := private.new_referral_code();
    select i.email, i.provider into new.signup_email, new.signup_provider from private.signup_info(new.id) i;
  elsif not private.is_privileged() then
    new.referral_code := old.referral_code;
    new.signup_email := old.signup_email;
    new.signup_provider := old.signup_provider;
  end if;
  return new;
end;
$$;
alter function private.customer_defaults() security invoker;
