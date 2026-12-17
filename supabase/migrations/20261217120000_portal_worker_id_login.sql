-- Applied to Supabase project "Globeli Indonesia Platform" on 2026-12-17.
-- Company Portal: the worker ID (profiles.employee_code, e.g. BL-0001) is the main identity.
--   * Sign in with the worker ID, a username or the email (portal_login_email).
--   * Username is optional: blank means none (stored as null).

-- 1. Optional username ------------------------------------------------------------------------------------------
create or replace function private.portal_check_fields(
  p_id uuid,
  p_email text,
  p_username text,
  p_full_name text,
  p_employee_code text,
  p_phone text,
  p_birth_date date,
  p_permissions_override text[]
)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_full_name is null or char_length(p_full_name) not between 2 and 120 then
    raise exception 'invalid_full_name' using errcode = '22023';
  end if;
  if p_email is null or p_email !~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$' or char_length(p_email) > 200 then
    raise exception 'invalid_email' using errcode = '22023';
  end if;
  if coalesce(p_username, '') <> '' and p_username !~ '^[a-z0-9][a-z0-9._]{1,28}[a-z0-9]$' then
    raise exception 'invalid_username' using errcode = '22023';
  end if;
  if exists (select 1 from auth.users where lower(email) = p_email and id is distinct from p_id) then
    raise exception 'email_taken' using errcode = '23505';
  end if;
  if coalesce(p_username, '') <> '' and exists (
    select 1 from public.profiles where username = p_username and id is distinct from p_id
  ) then
    raise exception 'username_taken' using errcode = '23505';
  end if;
  if p_employee_code is not null and exists (
    select 1 from public.profiles where employee_code = p_employee_code and id is distinct from p_id
  ) then
    raise exception 'employee_code_taken' using errcode = '23505';
  end if;
  if p_employee_code is not null and p_employee_code !~ '^[A-Z0-9][A-Z0-9-]{1,19}$' then
    raise exception 'invalid_employee_code' using errcode = '22023';
  end if;
  if p_phone is not null and p_phone !~ '^\+[1-9][0-9]{6,14}$' then
    raise exception 'invalid_phone' using errcode = '22023';
  end if;
  if p_birth_date is not null and (p_birth_date < date '1940-01-01' or p_birth_date > current_date) then
    raise exception 'invalid_birth_date' using errcode = '22023';
  end if;
  if p_permissions_override is not null and not (p_permissions_override <@ private.all_permissions()) then
    raise exception 'invalid_permissions' using errcode = '22023';
  end if;
end;
$$;

-- portal_create_account / portal_save_account pass '' for "no username": store it as null.
create or replace function private.profile_blank_username()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.username := nullif(btrim(new.username), '');
  return new;
end;
$$;

create trigger profiles_blank_username
  before insert or update of username on public.profiles
  for each row execute function private.profile_blank_username();

-- 2. Sign in with worker ID, username or email ------------------------------------------------------------------
create or replace function public.portal_login_email(p_login text, p_password text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_login text := lower(btrim(coalesce(p_login, '')));
  attempt private.portal_login_attempts;
  v_email text;
  v_hash text;
  ok boolean := false;
  fails integer;
begin
  if v_login = '' or coalesce(p_password, '') = '' or char_length(v_login) > 200 or char_length(p_password) > 72 then
    return null;
  end if;
  select * into attempt from private.portal_login_attempts where login = v_login;
  if attempt.locked_until > now() then raise exception 'locked' using errcode = 'P0001'; end if;

  select u.email, u.encrypted_password into v_email, v_hash
  from public.profiles p join auth.users u on u.id = p.id
  where p.is_active
    and case
      when position('@' in v_login) > 0 then lower(u.email) = v_login
      else lower(p.employee_code) = v_login or p.username = v_login
    end
  order by (lower(p.employee_code) = v_login) desc nulls last
  limit 1;

  if v_hash is not null and v_hash <> '' then
    ok := extensions.crypt(p_password, v_hash) = v_hash;
  else
    perform extensions.crypt(p_password, extensions.gen_salt('bf', 10)); -- same cost for unknown logins
  end if;

  if ok then
    delete from private.portal_login_attempts where login = v_login;
    return v_email;
  end if;

  fails := case when attempt.login is null or attempt.updated_at < now() - interval '15 minutes' then 1
                else attempt.failures + 1 end;
  insert into private.portal_login_attempts (login, failures, locked_until, updated_at)
  values (v_login, fails, case when fails >= 5 then now() + interval '15 minutes' end, now())
  on conflict (login) do update
    set failures = excluded.failures, locked_until = excluded.locked_until, updated_at = excluded.updated_at;
  return null;
end;
$$;
comment on function public.portal_login_email(text, text) is
  'Company Portal sign-in: worker ID (employee_code), username or email + password → the account email (null when wrong). 5 failures lock the login for 15 minutes.';
