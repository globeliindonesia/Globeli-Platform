-- Company Portal: usernames are retired (owner, 2026-12-17). Every account is identified by its worker ID
-- (employee_code, e.g. BL-0003) and its full name. Step 1 of 2:
--   * sign-in no longer accepts a username,
--   * new account RPCs without p_username (overloads, so the deployed app keeps working until the new code is live).
-- Step 2 (20261217160100) drops the old RPCs, the username trigger and the column once the new code is deployed.

-- 1. Field checks without the username -------------------------------------------------------------------------
create or replace function private.portal_check_account(
  p_id uuid,
  p_email text,
  p_full_name text,
  p_employee_code text,
  p_phone text,
  p_birth_date date,
  p_permissions_override text[]
) returns void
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
  if exists (select 1 from auth.users where lower(email) = p_email and id is distinct from p_id) then
    raise exception 'email_taken' using errcode = '23505';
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

-- 2. Create an account (no username) --------------------------------------------------------------------------
create or replace function public.portal_create_account(
  p_email text,
  p_password text,
  p_full_name text,
  p_rank public.portal_rank,
  p_position_id uuid,
  p_staff_role_id uuid,
  p_permissions_override text[],
  p_employee_code text,
  p_join_date date,
  p_birth_place text,
  p_birth_date date,
  p_phone text,
  p_gender text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid := gen_random_uuid();
  v_email text := lower(btrim(p_email));
  v_name text := btrim(p_full_name);
  v_code text := nullif(upper(btrim(p_employee_code)), '');
  v_gender text := nullif(btrim(p_gender), '');
begin
  if not private.is_owner() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_rank = 'founder' or (p_rank = 'cofounder' and not private.is_founder()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform private.portal_check_account(null, v_email, v_name, v_code, p_phone, p_birth_date, p_permissions_override);
  if v_gender is not null and v_gender not in ('male', 'female') then raise exception 'invalid_gender' using errcode = '22023'; end if;
  perform private.portal_validate_password(p_password, 6);

  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, email_change, email_change_token_new, recovery_token
  ) values (
    '00000000-0000-0000-0000-000000000000', new_id, 'authenticated', 'authenticated', v_email,
    extensions.crypt(p_password, extensions.gen_salt('bf', 10)), now(),
    '{"provider": "email", "providers": ["email"]}'::jsonb,
    jsonb_build_object('full_name', v_name, 'account', 'staff'),
    now(), now(), '', '', '', ''
  );
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (
    gen_random_uuid(), new_id, new_id::text,
    jsonb_build_object('sub', new_id::text, 'email', v_email, 'email_verified', true),
    'email', null, now(), now()
  );

  update public.profiles set
    full_name = v_name,
    rank = p_rank,
    employee_code = coalesce(v_code, employee_code),
    position_id = p_position_id,
    staff_role_id = p_staff_role_id,
    permissions_override = p_permissions_override,
    join_date = p_join_date,
    birth_place = nullif(btrim(p_birth_place), ''),
    birth_date = p_birth_date,
    phone = p_phone,
    gender = v_gender,
    password_source = 'assigned',
    password_updated_at = now()
  where id = new_id;

  perform private.portal_remember_password(new_id, p_password);
  return new_id;
end;
$$;

-- 3. Save an account (no username) ----------------------------------------------------------------------------
create or replace function public.portal_save_account(
  p_id uuid,
  p_email text,
  p_full_name text,
  p_employee_code text,
  p_position_id uuid,
  p_staff_role_id uuid,
  p_permissions_override text[],
  p_join_date date,
  p_birth_place text,
  p_birth_date date,
  p_phone text,
  p_bio text,
  p_gender text
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(p_email));
  v_name text := btrim(p_full_name);
  v_code text := nullif(upper(btrim(p_employee_code)), '');
  v_gender text := nullif(btrim(p_gender), '');
begin
  if not private.can_manage(p_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  if not exists (select 1 from auth.users where id = p_id) then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform private.portal_check_account(p_id, v_email, v_name, v_code, p_phone, p_birth_date, p_permissions_override);
  if char_length(p_bio) > 300 then raise exception 'invalid_bio' using errcode = '22023'; end if;
  if v_gender is not null and v_gender not in ('male', 'female') then raise exception 'invalid_gender' using errcode = '22023'; end if;

  perform private.portal_set_email(p_id, v_email);
  update auth.users
    set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('full_name', v_name)
    where id = p_id;

  update public.profiles set
    full_name = v_name,
    employee_code = coalesce(v_code, employee_code),
    position_id = p_position_id,
    staff_role_id = p_staff_role_id,
    permissions_override = p_permissions_override,
    join_date = p_join_date,
    birth_place = nullif(btrim(p_birth_place), ''),
    birth_date = p_birth_date,
    phone = p_phone,
    bio = nullif(btrim(p_bio), ''),
    gender = v_gender
  where id = p_id;
end;
$$;

-- 4. Sign-in: worker ID or email only --------------------------------------------------------------------------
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
      else lower(p.employee_code) = v_login
    end
  limit 1;

  if v_hash is not null and v_hash <> '' then
    ok := extensions.crypt(p_password, v_hash) = v_hash;
  else
    perform extensions.crypt(p_password, extensions.gen_salt('bf', 10));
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

-- 5. Grants ----------------------------------------------------------------------------------------------------
revoke execute on function
  private.portal_check_account(uuid, text, text, text, text, date, text[])
  from public, anon, authenticated;
revoke execute on function
  public.portal_create_account(text, text, text, public.portal_rank, uuid, uuid, text[], text, date, text, date, text, text),
  public.portal_save_account(uuid, text, text, text, uuid, uuid, text[], date, text, date, text, text, text)
  from public, anon;
grant execute on function
  public.portal_create_account(text, text, text, public.portal_rank, uuid, uuid, text[], text, date, text, date, text, text),
  public.portal_save_account(uuid, text, text, text, uuid, uuid, text[], date, text, date, text, text, text)
  to authenticated;
