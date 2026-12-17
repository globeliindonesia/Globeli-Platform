-- Applied to Supabase project "Globeli Indonesia Platform" on 2026-12-17.
-- Company Portal, part 1: accounts (the CMS becomes the "Company Portal" for every employee).
--   * profiles.rank: founder (exactly one, can't be removed or demoted) / cofounder / staff.
--     profiles.is_owner is now DERIVED from rank (founder or cofounder) so every existing
--     private.is_owner() check keeps working. Founder and co-founders are the "pimpinan":
--     they manage accounts; a co-founder can't touch the founder; only the founder sets ranks.
--   * Employee profile: username (sign-in with username or email), employee_code (ID pegawai,
--     BL-0001...), position (jabatan, table positions), birth place/date, join date, phone,
--     photo (public bucket portal-avatars), bio, is_active, password status, last_seen_at.
--   * Access: a role (staff_roles) OR a custom permission list per account (permissions_override).
--     Every active account is a portal member (feed, chat, directory) even without business access.
--   * Accounts are created / changed / deleted by SECURITY DEFINER functions that write auth.users
--     directly, so no service role key is needed. The password management assigns is kept in Vault
--     so the founder / co-founders can look it up until the employee picks their own password.
--   * Employees can't edit their own profile: they file profile_change_requests that the founder or
--     a co-founder approves. Pimpinan edit directly.
--   * Sign-in by username: portal_login_email(login, password) returns the email only when the
--     password matches, with a lockout (5 wrong in 15 minutes).

-- 1. Rank + positions ------------------------------------------------------------------------------------------
create type public.portal_rank as enum ('founder', 'cofounder', 'staff');

create table public.positions (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 2 and 60),
  description text check (char_length(description) <= 300),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.positions is
  'Job titles (jabatan) shown under every employee name; the directory groups employees by position (sort_order).';
create trigger set_updated_at before update on public.positions
  for each row execute function public.set_updated_at();
alter table public.positions enable row level security;

insert into public.positions (name, description, sort_order) values
  ('Founder', 'Pendiri perusahaan.', 10),
  ('Co-Founder', 'Pendiri bersama.', 20),
  ('Operasional', 'Pembelian, pengemasan dan pengiriman.', 30),
  ('Customer Service', 'Melayani pertanyaan dan pesanan pelanggan.', 40),
  ('Keuangan', 'Pembayaran, saldo dan pembukuan.', 50),
  ('Marketing & Konten', 'Media sosial, konten dan promosi.', 60);

-- 2. Profile columns -------------------------------------------------------------------------------------------
create sequence private.employee_code_seq;

alter table public.profiles
  add column rank public.portal_rank not null default 'staff',
  add column username text check (username ~ '^[a-z0-9][a-z0-9._]{1,28}[a-z0-9]$'),
  add column employee_code text check (employee_code ~ '^[A-Z0-9][A-Z0-9-]{1,19}$'),
  add column position_id uuid references public.positions (id) on delete set null,
  add column birth_place text check (char_length(birth_place) <= 80),
  add column birth_date date check (birth_date >= date '1940-01-01'),
  add column join_date date check (join_date >= date '2000-01-01'),
  add column phone text check (phone ~ '^\+[1-9][0-9]{6,14}$'),
  add column avatar_path text check (char_length(avatar_path) <= 300),
  add column bio text check (char_length(bio) <= 300),
  add column permissions_override text[] check (permissions_override <@ private.all_permissions()),
  add column is_active boolean not null default true,
  add column password_source text check (password_source in ('assigned', 'own')),
  add column password_updated_at timestamptz,
  add column last_seen_at timestamptz;

create unique index profiles_username_key on public.profiles (username);
create unique index profiles_employee_code_key on public.profiles (employee_code);
create unique index profiles_one_founder on public.profiles (rank) where rank = 'founder';
create index profiles_position_idx on public.profiles (position_id);

comment on column public.profiles.rank is
  'founder (exactly one, permanent) / cofounder / staff. Founder + co-founders = pimpinan: all permissions, manage accounts.';
comment on column public.profiles.is_owner is 'Derived from rank (founder or cofounder). Do not set.';
comment on column public.profiles.permissions_override is
  'Custom access for this account. Null = use the role (staff_role_id).';
comment on column public.profiles.password_source is
  'assigned = set by pimpinan (copy kept in Vault, see portal_assigned_password), own = changed by the employee.';
comment on column public.profiles.avatar_path is 'Path in the public bucket portal-avatars (<profile id>/<file>).';

-- Derived columns: is_owner from rank, legacy role, employee code on insert.
create or replace function private.derive_profile_role()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.is_owner := new.rank in ('founder', 'cofounder');
  new.role := case
    when new.is_owner then 'admin'::public.app_role
    when new.staff_role_id is not null or new.permissions_override is not null then 'editor'::public.app_role
    else 'viewer'::public.app_role
  end;
  if tg_op = 'INSERT' and new.employee_code is null then
    new.employee_code := 'BL-' || lpad(nextval('private.employee_code_seq')::text, 4, '0');
  end if;
  return new;
end;
$$;

-- The founder account can't be demoted, deactivated or deleted (also blocks deleting its auth user).
drop trigger keep_one_owner on public.profiles;
drop function private.keep_one_owner();

create or replace function private.protect_founder()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.rank = 'founder' and (tg_op = 'DELETE' or new.rank <> 'founder' or not new.is_active) then
    raise exception 'founder_locked' using errcode = 'P0001';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
create trigger protect_founder before update or delete on public.profiles
  for each row execute function private.protect_founder();

-- Existing data: the temporary master account becomes a regular account with the Admin role
-- (the founder account takes over account management).
update public.profiles
  set rank = 'staff',
      staff_role_id = coalesce(staff_role_id, (select id from public.staff_roles where name = 'Admin'))
  where is_owner;

-- 3. Permission helpers ----------------------------------------------------------------------------------------
create or replace function private.staff_permissions()
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when not p.is_active then '{}'::text[]
    when p.is_owner then private.all_permissions()
    when p.permissions_override is not null then p.permissions_override
    else coalesce(r.permissions, '{}'::text[])
  end
  from public.profiles p
  left join public.staff_roles r on r.id = p.staff_role_id
  where p.id = (select auth.uid());
$$;

-- Every active portal account (feed, chat, directory). Business modules still need permissions.
create or replace function private.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and is_active);
$$;
comment on function private.is_staff() is 'True for every active Company Portal account.';

-- Founder or co-founder (pimpinan).
create or replace function private.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select is_owner and is_active from public.profiles where id = (select auth.uid())), false);
$$;

create or replace function private.is_founder()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select rank = 'founder' and is_active from public.profiles where id = (select auth.uid())), false);
$$;

-- May the signed-in user manage this account? Founder: everyone. Co-founder: everyone but the founder.
create or replace function private.can_manage(p_target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_founder()
    or (private.is_owner() and coalesce((select rank <> 'founder' from public.profiles where id = p_target), false));
$$;

revoke execute on function private.is_founder(), private.can_manage(uuid) from public, anon;
grant execute on function private.is_founder(), private.can_manage(uuid) to authenticated;

-- 4. Policies --------------------------------------------------------------------------------------------------
-- Profiles change only through the portal_* functions below (pimpinan) or approved change requests.
drop policy "Owner updates profiles" on public.profiles;

create policy "Members read positions" on public.positions
  for select to authenticated using ((select private.is_staff()));
create policy "Pimpinan manage positions" on public.positions
  for all to authenticated
  using ((select private.is_owner()))
  with check ((select private.is_owner()));

-- 5. Account helpers (definer, not callable from the API) ------------------------------------------------------
create or replace function private.portal_validate_password(p_password text, p_min integer)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_password is null or char_length(p_password) < p_min or char_length(p_password) > 72 then
    raise exception 'invalid_password' using errcode = '22023';
  end if;
end;
$$;

create or replace function private.portal_remember_password(p_user uuid, p_password text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  secret_id uuid;
begin
  select id into secret_id from vault.secrets where name = 'portal_password:' || p_user;
  if secret_id is null then
    perform vault.create_secret(p_password, 'portal_password:' || p_user, 'Company Portal password set by pimpinan');
  else
    perform vault.update_secret(secret_id, p_password);
  end if;
end;
$$;

create or replace function private.portal_forget_password(p_user uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from vault.secrets where name = 'portal_password:' || p_user;
$$;

-- Normalises and checks the shared account fields; raises a readable error code.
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
  if p_username is null or p_username !~ '^[a-z0-9][a-z0-9._]{1,28}[a-z0-9]$' then
    raise exception 'invalid_username' using errcode = '22023';
  end if;
  if exists (select 1 from auth.users where lower(email) = p_email and id is distinct from p_id) then
    raise exception 'email_taken' using errcode = '23505';
  end if;
  if exists (select 1 from public.profiles where username = p_username and id is distinct from p_id) then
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

-- 6. Account management (pimpinan) -----------------------------------------------------------------------------
create or replace function public.portal_create_account(
  p_email text,
  p_username text,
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
  p_phone text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid := gen_random_uuid();
  v_email text := lower(btrim(p_email));
  v_username text := lower(btrim(p_username));
  v_name text := btrim(p_full_name);
  v_code text := nullif(upper(btrim(p_employee_code)), '');
begin
  if not private.is_owner() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_rank = 'founder' or (p_rank = 'cofounder' and not private.is_founder()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform private.portal_check_fields(null, v_email, v_username, v_name, v_code, p_phone, p_birth_date, p_permissions_override);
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

  -- public.handle_new_user created the profile row (no customer flag).
  update public.profiles set
    full_name = v_name,
    rank = p_rank,
    username = v_username,
    employee_code = coalesce(v_code, employee_code),
    position_id = p_position_id,
    staff_role_id = p_staff_role_id,
    permissions_override = p_permissions_override,
    join_date = p_join_date,
    birth_place = nullif(btrim(p_birth_place), ''),
    birth_date = p_birth_date,
    phone = p_phone,
    password_source = 'assigned',
    password_updated_at = now()
  where id = new_id;

  perform private.portal_remember_password(new_id, p_password);
  return new_id;
end;
$$;

create or replace function public.portal_save_account(
  p_id uuid,
  p_email text,
  p_username text,
  p_full_name text,
  p_employee_code text,
  p_position_id uuid,
  p_staff_role_id uuid,
  p_permissions_override text[],
  p_join_date date,
  p_birth_place text,
  p_birth_date date,
  p_phone text,
  p_bio text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(p_email));
  v_username text := lower(btrim(p_username));
  v_name text := btrim(p_full_name);
  v_code text := nullif(upper(btrim(p_employee_code)), '');
  old_email text;
begin
  if not private.can_manage(p_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  select email into old_email from auth.users where id = p_id;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform private.portal_check_fields(p_id, v_email, v_username, v_name, v_code, p_phone, p_birth_date, p_permissions_override);
  if char_length(p_bio) > 300 then raise exception 'invalid_bio' using errcode = '22023'; end if;

  if lower(old_email) is distinct from v_email then
    update auth.users set email = v_email, email_confirmed_at = coalesce(email_confirmed_at, now()), updated_at = now()
      where id = p_id;
    update auth.identities set identity_data = identity_data || jsonb_build_object('email', v_email), updated_at = now()
      where user_id = p_id and provider = 'email';
  end if;
  update auth.users
    set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('full_name', v_name)
    where id = p_id;

  update public.profiles set
    email = v_email,
    username = v_username,
    full_name = v_name,
    employee_code = coalesce(v_code, employee_code),
    position_id = p_position_id,
    staff_role_id = p_staff_role_id,
    permissions_override = p_permissions_override,
    join_date = p_join_date,
    birth_place = nullif(btrim(p_birth_place), ''),
    birth_date = p_birth_date,
    phone = p_phone,
    bio = nullif(btrim(p_bio), '')
  where id = p_id;
end;
$$;

-- Founder only: make someone a co-founder or back to staff.
create or replace function public.portal_set_rank(p_id uuid, p_rank public.portal_rank)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_founder() or p_rank = 'founder' or p_id = auth.uid() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.profiles set rank = p_rank where id = p_id;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
end;
$$;

-- New password from pimpinan; signs the account out everywhere.
create or replace function public.portal_set_password(p_id uuid, p_password text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.can_manage(p_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  perform private.portal_validate_password(p_password, 6);
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf', 10)), updated_at = now()
    where id = p_id;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  update public.profiles set password_source = 'assigned', password_updated_at = now() where id = p_id;
  perform private.portal_remember_password(p_id, p_password);
  if p_id <> auth.uid() then
    delete from auth.sessions where user_id = p_id;
  end if;
end;
$$;

-- The password pimpinan assigned, while the employee hasn't chosen their own (null afterwards).
create or replace function public.portal_assigned_password(p_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  secret text;
begin
  if not private.can_manage(p_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'portal_password:' || p_id;
  return secret;
end;
$$;

create or replace function public.portal_set_active(p_id uuid, p_active boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.can_manage(p_id) or p_id = auth.uid() then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.profiles set is_active = p_active where id = p_id;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  update auth.users set banned_until = case when p_active then null else 'infinity'::timestamptz end, updated_at = now()
    where id = p_id;
  if not p_active then
    delete from auth.sessions where user_id = p_id;
  end if;
end;
$$;

create or replace function public.portal_delete_account(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.can_manage(p_id) or p_id = auth.uid() then raise exception 'forbidden' using errcode = '42501'; end if;
  if not exists (select 1 from public.profiles where id = p_id) then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform private.portal_forget_password(p_id);
  delete from auth.users where id = p_id;
end;
$$;

-- Last sign-in + whether a password copy exists, for the account list (pimpinan).
create or replace function public.portal_account_status()
returns table (id uuid, last_sign_in_at timestamptz, has_assigned_password boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_owner() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
    select u.id, u.last_sign_in_at,
      exists (select 1 from vault.secrets s where s.name = 'portal_password:' || u.id)
    from auth.users u join public.profiles p on p.id = u.id;
end;
$$;

-- 7. Self service ----------------------------------------------------------------------------------------------
create or replace function public.portal_change_my_password(p_current text, p_new text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  hash text;
begin
  if not private.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  select encrypted_password into hash from auth.users where id = me;
  if hash is null or extensions.crypt(coalesce(p_current, ''), hash) <> hash then
    raise exception 'wrong_password' using errcode = '28P01';
  end if;
  perform private.portal_validate_password(p_new, 8);
  if p_new = p_current then raise exception 'same_password' using errcode = '22023'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_new, extensions.gen_salt('bf', 10)), updated_at = now()
    where id = me;
  update public.profiles set password_source = 'own', password_updated_at = now() where id = me;
  perform private.portal_forget_password(me);
end;
$$;

-- "Last active", at most one write per minute.
create or replace function public.portal_touch()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.profiles set last_seen_at = now()
  where id = (select auth.uid()) and is_active
    and (last_seen_at is null or last_seen_at < now() - interval '1 minute');
$$;

-- 8. Sign in with username or email ----------------------------------------------------------------------------
create table private.portal_login_attempts (
  login text primary key,
  failures integer not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);
alter table private.portal_login_attempts enable row level security;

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
    and case when position('@' in v_login) > 0 then lower(u.email) = v_login else p.username = v_login end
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
  'Company Portal sign-in: username or email + password → the account email (null when wrong). 5 failures lock the login for 15 minutes.';

-- 9. Profile change requests (employees) -----------------------------------------------------------------------
create table public.profile_change_requests (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  changes jsonb not null check (jsonb_typeof(changes) = 'object'),
  note text check (char_length(note) <= 300),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  review_note text check (char_length(review_note) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.profile_change_requests is
  'Profile changes an employee asks for (name, photo, birth place/date, phone, bio); the founder or a co-founder approves.';
create trigger set_updated_at before update on public.profile_change_requests
  for each row execute function public.set_updated_at();
create unique index profile_change_requests_one_pending on public.profile_change_requests (profile_id)
  where status = 'pending';
create index profile_change_requests_status_idx on public.profile_change_requests (status, created_at desc);
alter table public.profile_change_requests enable row level security;

create policy "Read own or pimpinan read all change requests" on public.profile_change_requests
  for select to authenticated
  using (profile_id = (select auth.uid()) or (select private.is_owner()));

-- Checks the requested values and keeps only real changes. Keys: full_name, birth_place, birth_date, phone, bio, avatar_path.
create or replace function private.portal_profile_changes(p_profile uuid, p_changes jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  cur public.profiles;
  result jsonb := '{}'::jsonb;
  t text;
  d date;
begin
  if p_changes is null or jsonb_typeof(p_changes) <> 'object'
     or exists (select 1 from jsonb_object_keys(p_changes) k
                where k not in ('full_name', 'birth_place', 'birth_date', 'phone', 'bio', 'avatar_path')) then
    raise exception 'invalid_changes' using errcode = '22023';
  end if;
  select * into cur from public.profiles where id = p_profile;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;

  if p_changes ? 'full_name' then
    t := nullif(btrim(p_changes ->> 'full_name'), '');
    if t is null or char_length(t) not between 2 and 120 then raise exception 'invalid_full_name' using errcode = '22023'; end if;
    if t is distinct from cur.full_name then result := result || jsonb_build_object('full_name', t); end if;
  end if;
  if p_changes ? 'birth_place' then
    t := nullif(btrim(p_changes ->> 'birth_place'), '');
    if char_length(t) > 80 then raise exception 'invalid_birth_place' using errcode = '22023'; end if;
    if t is distinct from cur.birth_place then result := result || jsonb_build_object('birth_place', t); end if;
  end if;
  if p_changes ? 'birth_date' then
    t := nullif(btrim(p_changes ->> 'birth_date'), '');
    begin
      d := t::date;
    exception when others then
      raise exception 'invalid_birth_date' using errcode = '22023';
    end;
    if d is not null and (d < date '1940-01-01' or d > current_date) then
      raise exception 'invalid_birth_date' using errcode = '22023';
    end if;
    if d is distinct from cur.birth_date then result := result || jsonb_build_object('birth_date', d); end if;
  end if;
  if p_changes ? 'phone' then
    t := nullif(btrim(p_changes ->> 'phone'), '');
    if t is not null and t !~ '^\+[1-9][0-9]{6,14}$' then raise exception 'invalid_phone' using errcode = '22023'; end if;
    if t is distinct from cur.phone then result := result || jsonb_build_object('phone', t); end if;
  end if;
  if p_changes ? 'bio' then
    t := nullif(btrim(p_changes ->> 'bio'), '');
    if char_length(t) > 300 then raise exception 'invalid_bio' using errcode = '22023'; end if;
    if t is distinct from cur.bio then result := result || jsonb_build_object('bio', t); end if;
  end if;
  if p_changes ? 'avatar_path' then
    t := nullif(btrim(p_changes ->> 'avatar_path'), '');
    if t is not null and t !~ ('^' || p_profile::text || '/[A-Za-z0-9_-]{1,80}\.(webp|jpg|jpeg|png)$') then
      raise exception 'invalid_avatar' using errcode = '22023';
    end if;
    if t is distinct from cur.avatar_path then result := result || jsonb_build_object('avatar_path', t); end if;
  end if;
  return result;
end;
$$;

create or replace function private.portal_apply_profile_changes(p_profile uuid, c jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.profiles set
    full_name = case when c ? 'full_name' then c ->> 'full_name' else full_name end,
    birth_place = case when c ? 'birth_place' then c ->> 'birth_place' else birth_place end,
    birth_date = case when c ? 'birth_date' then (c ->> 'birth_date')::date else birth_date end,
    phone = case when c ? 'phone' then c ->> 'phone' else phone end,
    bio = case when c ? 'bio' then c ->> 'bio' else bio end,
    avatar_path = case when c ? 'avatar_path' then c ->> 'avatar_path' else avatar_path end
  where id = p_profile;
$$;

-- Employee: file (or add to) the pending request. Pimpinan: applied right away (returns null).
create or replace function public.portal_request_profile_change(p_changes jsonb, p_note text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  clean jsonb;
  pending public.profile_change_requests;
  request_id uuid;
begin
  if not private.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  if char_length(p_note) > 300 then raise exception 'invalid_note' using errcode = '22023'; end if;
  clean := private.portal_profile_changes(me, p_changes);
  if clean = '{}'::jsonb then raise exception 'no_changes' using errcode = '22023'; end if;

  if private.is_owner() then
    perform private.portal_apply_profile_changes(me, clean);
    if clean ? 'full_name' then
      update auth.users set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('full_name', clean ->> 'full_name')
        where id = me;
    end if;
    return null;
  end if;

  select * into pending from public.profile_change_requests where profile_id = me and status = 'pending' for update;
  if found then
    update public.profile_change_requests
      set changes = (pending.changes - array(select jsonb_object_keys(p_changes))) || clean,
          note = coalesce(nullif(btrim(p_note), ''), pending.note),
          created_at = now()
      where id = pending.id;
    return pending.id;
  end if;
  insert into public.profile_change_requests (profile_id, changes, note)
    values (me, clean, nullif(btrim(p_note), ''))
    returning id into request_id;
  return request_id;
end;
$$;

create or replace function public.portal_cancel_profile_change(p_request uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profile_change_requests set status = 'cancelled'
    where id = p_request and profile_id = auth.uid() and status = 'pending';
  if not found then raise exception 'not_pending' using errcode = 'P0002'; end if;
end;
$$;

create or replace function public.portal_review_profile_change(p_request uuid, p_approve boolean, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  req public.profile_change_requests;
  clean jsonb;
begin
  select * into req from public.profile_change_requests where id = p_request for update;
  if not found or req.status <> 'pending' then raise exception 'not_pending' using errcode = 'P0002'; end if;
  if not private.can_manage(req.profile_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  if char_length(p_note) > 300 then raise exception 'invalid_note' using errcode = '22023'; end if;

  if p_approve then
    clean := private.portal_profile_changes(req.profile_id, req.changes);
    perform private.portal_apply_profile_changes(req.profile_id, clean);
    if clean ? 'full_name' then
      update auth.users set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('full_name', clean ->> 'full_name')
        where id = req.profile_id;
    end if;
  end if;
  update public.profile_change_requests
    set status = case when p_approve then 'approved' else 'rejected' end,
        reviewed_by = auth.uid(),
        reviewed_at = now(),
        review_note = nullif(btrim(p_note), '')
    where id = req.id;
end;
$$;

-- Pimpinan: set someone's photo directly (path in portal-avatars under that profile's folder, or null).
create or replace function public.portal_set_avatar(p_id uuid, p_path text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean jsonb;
begin
  if not private.can_manage(p_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  clean := private.portal_profile_changes(p_id, jsonb_build_object('avatar_path', p_path));
  perform private.portal_apply_profile_changes(p_id, clean);
end;
$$;

-- 10. Grants ---------------------------------------------------------------------------------------------------
revoke execute on function
  private.portal_validate_password(text, integer),
  private.portal_remember_password(uuid, text),
  private.portal_forget_password(uuid),
  private.portal_check_fields(uuid, text, text, text, text, text, date, text[]),
  private.portal_profile_changes(uuid, jsonb),
  private.portal_apply_profile_changes(uuid, jsonb)
  from public, anon, authenticated;

revoke execute on function
  public.portal_create_account(text, text, text, text, public.portal_rank, uuid, uuid, text[], text, date, text, date, text),
  public.portal_save_account(uuid, text, text, text, text, uuid, uuid, text[], date, text, date, text, text),
  public.portal_set_rank(uuid, public.portal_rank),
  public.portal_set_password(uuid, text),
  public.portal_assigned_password(uuid),
  public.portal_set_active(uuid, boolean),
  public.portal_delete_account(uuid),
  public.portal_account_status(),
  public.portal_change_my_password(text, text),
  public.portal_touch(),
  public.portal_request_profile_change(jsonb, text),
  public.portal_cancel_profile_change(uuid),
  public.portal_review_profile_change(uuid, boolean, text),
  public.portal_set_avatar(uuid, text)
  from public, anon;
grant execute on function
  public.portal_create_account(text, text, text, text, public.portal_rank, uuid, uuid, text[], text, date, text, date, text),
  public.portal_save_account(uuid, text, text, text, text, uuid, uuid, text[], date, text, date, text, text),
  public.portal_set_rank(uuid, public.portal_rank),
  public.portal_set_password(uuid, text),
  public.portal_assigned_password(uuid),
  public.portal_set_active(uuid, boolean),
  public.portal_delete_account(uuid),
  public.portal_account_status(),
  public.portal_change_my_password(text, text),
  public.portal_touch(),
  public.portal_request_profile_change(jsonb, text),
  public.portal_cancel_profile_change(uuid),
  public.portal_review_profile_change(uuid, boolean, text),
  public.portal_set_avatar(uuid, text)
  to authenticated;

-- Sign-in runs before there is a session.
revoke execute on function public.portal_login_email(text, text) from public;
grant execute on function public.portal_login_email(text, text) to anon, authenticated;

-- 11. Profile photos: public bucket, members upload into their own folder, pimpinan anywhere --------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portal-avatars', 'portal-avatars', true, 5242880, array['image/webp', 'image/jpeg', 'image/png']);

create policy "Members upload own portal avatar" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'portal-avatars'
    and (select private.is_staff())
    and ((storage.foldername(name))[1] = (select auth.uid())::text or (select private.is_owner()))
  );
create policy "Members delete own portal avatar" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'portal-avatars'
    and ((storage.foldername(name))[1] = (select auth.uid())::text or (select private.is_owner()))
  );
