-- Departments (owner's design, 2026-12-18).
-- * The founder is now called "Managing Director" in the UI (rank value stays 'founder') and is the only account with
--   general powers: accounts, positions, departments and every department's business access.
-- * Co-founder powers are gone: rank 'cofounder' no longer makes anyone an owner, and the existing co-founder account
--   (BL-0002, CMO) becomes a regular account heading the Marketing department as Marketing Director.
-- * A department has one head. The head, only for the members of their own department: resets / reads the assigned
--   password, deactivates / reactivates, approves profile changes and meeting requests, and asks for new staff
--   (portal_account_requests), which the Managing Director approves (the account is created then).
-- * Business access comes from the member's department (portal_departments.permissions), or a custom list set by the
--   Managing Director (profiles.permissions_override). Roles (staff_roles) are no longer used.

-- 1. Departments ------------------------------------------------------------------------------------------------
create table public.portal_departments (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 60),
  description text not null default '' check (char_length(description) <= 300),
  head_id uuid references public.profiles (id) on delete set null,
  permissions text[] not null default '{}',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.portal_departments is
  'Company departments. head_id leads the department''s members; permissions = business access of its members. Written only by portal_save_department / portal_delete_department (Managing Director).';
create unique index portal_departments_name_key on public.portal_departments (lower(btrim(name)));
create unique index portal_departments_head_key on public.portal_departments (head_id) where head_id is not null;
create trigger set_updated_at before update on public.portal_departments
  for each row execute function public.set_updated_at();
alter table public.portal_departments enable row level security;
create policy "Members read departments" on public.portal_departments
  for select to authenticated using ((select private.is_staff()));

alter table public.profiles add column department_id uuid references public.portal_departments (id) on delete set null;
create index profiles_department_id_idx on public.profiles (department_id);

-- 2. Only the founder (Managing Director) is an owner -------------------------------------------------------------
create or replace function private.derive_profile_role()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.is_owner := new.rank = 'founder';
  new.role := case
    when new.is_owner then 'admin'::public.app_role
    when new.department_id is not null or new.permissions_override is not null then 'editor'::public.app_role
    else 'viewer'::public.app_role
  end;
  if tg_op = 'INSERT' and new.employee_code is null then
    new.employee_code := 'BL-' || lpad(nextval('private.employee_code_seq')::text, 4, '0');
  end if;
  return new;
end;
$$;

create or replace function private.staff_permissions()
returns text[]
language sql
stable security definer
set search_path = ''
as $$
  select case
    when not p.is_active then '{}'::text[]
    when p.is_owner then private.all_permissions()
    when p.permissions_override is not null then p.permissions_override
    else coalesce(d.permissions, '{}'::text[])
  end
  from public.profiles p
  left join public.portal_departments d on d.id = p.department_id
  where p.id = (select auth.uid());
$$;

-- 3. Department heads ---------------------------------------------------------------------------------------------
/** The department the caller heads (null when none or inactive). */
create or replace function private.headed_department()
returns uuid
language sql
stable security definer
set search_path = ''
as $$
  select d.id from public.portal_departments d
  join public.profiles me on me.id = d.head_id and me.is_active
  where d.head_id = (select auth.uid());
$$;

create or replace function private.is_head()
returns boolean
language sql
stable security definer
set search_path = ''
as $$
  select private.headed_department() is not null;
$$;

/** The caller heads p_target's department (never themselves, never the Managing Director). */
create or replace function private.leads(p_target uuid)
returns boolean
language sql
stable security definer
set search_path = ''
as $$
  select coalesce((
    select t.department_id = private.headed_department() and t.rank <> 'founder'
    from public.profiles t
    where t.id = p_target and t.id <> (select auth.uid())
  ), false);
$$;

/** Managing Director (anyone) or the head of p_target's department. */
create or replace function private.can_lead(p_target uuid)
returns boolean
language sql
stable security definer
set search_path = ''
as $$
  select private.can_manage(p_target) or private.leads(p_target);
$$;

revoke all on function private.headed_department(), private.is_head(), private.leads(uuid), private.can_lead(uuid) from public;
grant execute on function private.headed_department(), private.is_head(), private.leads(uuid), private.can_lead(uuid) to authenticated;

-- 4. What heads may do for their department ---------------------------------------------------------------------
create or replace function public.portal_assigned_password(p_id uuid)
returns text
language plpgsql
stable security definer
set search_path = ''
as $$
declare
  secret text;
begin
  if not private.can_lead(p_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'portal_password:' || p_id;
  return secret;
end;
$$;

create or replace function public.portal_set_password(p_id uuid, p_password text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.can_lead(p_id) then raise exception 'forbidden' using errcode = '42501'; end if;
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

create or replace function public.portal_set_active(p_id uuid, p_active boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.can_lead(p_id) or p_id = auth.uid() then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.profiles set is_active = p_active where id = p_id;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  update auth.users set banned_until = case when p_active then null else 'infinity'::timestamptz end, updated_at = now()
    where id = p_id;
  if not p_active then
    delete from auth.sessions where user_id = p_id;
  end if;
end;
$$;

create or replace function public.portal_account_status()
returns table (id uuid, last_sign_in_at timestamptz, has_assigned_password boolean)
language plpgsql
stable security definer
set search_path = ''
as $$
begin
  if not (private.is_owner() or private.is_head()) then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
    select u.id, u.last_sign_in_at,
      exists (select 1 from vault.secrets s where s.name = 'portal_password:' || u.id)
    from auth.users u join public.profiles p on p.id = u.id
    where private.is_owner() or private.leads(u.id);
end;
$$;

-- Profile change requests: the head of the requester's department sees and reviews them too.
drop policy "Read own or pimpinan read all change requests" on public.profile_change_requests;
create policy "Read own, department head or Managing Director" on public.profile_change_requests
  for select to authenticated
  using (profile_id = (select auth.uid()) or (select private.is_owner()) or (select private.leads(profile_id)));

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
  if not private.can_lead(req.profile_id) then raise exception 'forbidden' using errcode = '42501'; end if;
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

/** Who reviews p_user's requests: the Managing Director and the head of p_user's department. */
create or replace function private.reviewers_of(p_user uuid)
returns uuid[]
language sql
stable security definer
set search_path = ''
as $$
  select coalesce(array_agg(distinct x), '{}'::uuid[]) from (
    select p.id x from public.profiles p where p.is_owner and p.is_active
    union
    select d.head_id from public.profiles t
      join public.portal_departments d on d.id = t.department_id
      join public.profiles h on h.id = d.head_id and h.is_active
      where t.id = p_user and t.rank <> 'founder'
  ) s
  where x is distinct from p_user;
$$;

create or replace function private.portal_notify_profile_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.portal_notifications (user_id, actor_id, kind, change_request_id)
      select x, new.profile_id, 'profile_request', new.id from unnest(private.reviewers_of(new.profile_id)) x;
  elsif old.status = 'pending' and new.status in ('approved', 'rejected') then
    delete from public.portal_notifications where kind = 'profile_request' and change_request_id = new.id;
    insert into public.portal_notifications (user_id, actor_id, kind, change_request_id, data)
      values (new.profile_id, new.reviewed_by, 'profile_reviewed', new.id,
              jsonb_build_object('approved', new.status = 'approved', 'note', new.review_note));
  elsif old.status = 'pending' and new.status = 'cancelled' then
    delete from public.portal_notifications where kind = 'profile_request' and change_request_id = new.id;
  end if;
  return null;
end;
$$;

-- Meetings: the head approves meetings requested by members of their department; a head's own meeting with only
-- their department is approved at once.
create or replace function private.meet_can_see(p_meeting uuid)
returns boolean
language sql
stable security definer
set search_path = ''
as $$
  select private.is_staff() and (
    private.is_owner()
    or private.meet_role(p_meeting) is not null
    or exists (select 1 from public.portal_meetings m where m.id = p_meeting and private.leads(m.host_id))
  );
$$;

create or replace function public.portal_meet_create(
  p_title text, p_agenda text, p_starts_at timestamptz, p_ends_at timestamptz, p_members uuid[],
  p_waiting_room boolean, p_mute_on_join boolean, p_screen_share text, p_chat_enabled boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  v_id uuid;
  v_members uuid[] := private.portal_people(p_members, me);
  v_auto boolean;
begin
  if not private.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  perform private.meet_check_fields(p_title, p_agenda, p_starts_at, p_ends_at, p_screen_share);
  if p_starts_at < now() - interval '10 minutes' then raise exception 'invalid_time' using errcode = '22023'; end if;
  if cardinality(v_members) < 1 or cardinality(v_members) > 19 then raise exception 'invalid_member_count' using errcode = '22023'; end if;
  v_auto := private.is_owner()
    or (private.is_head() and not exists (select 1 from unnest(v_members) x where not private.leads(x)));

  insert into public.portal_meetings (
    title, agenda, host_id, status, starts_at, ends_at, waiting_room, mute_on_join, screen_share, chat_enabled,
    reviewed_by, reviewed_at
  ) values (
    btrim(p_title), btrim(coalesce(p_agenda, '')), me, case when v_auto then 'approved' else 'pending' end,
    p_starts_at, p_ends_at, coalesce(p_waiting_room, true), coalesce(p_mute_on_join, false), p_screen_share,
    coalesce(p_chat_enabled, true), case when v_auto then me end, case when v_auto then now() end
  ) returning id into v_id;

  insert into public.portal_meeting_members (meeting_id, user_id, role, rsvp, admission, added_by)
  values (v_id, me, 'host', 'accepted', 'admitted', me);
  insert into public.portal_meeting_members (meeting_id, user_id, role, added_by)
  select v_id, x, 'participant', me from unnest(v_members) x;

  if v_auto then
    perform private.meet_notify(v_members, 'meeting_invite', v_id, jsonb_build_object('title', btrim(p_title), 'starts_at', p_starts_at));
  else
    perform private.meet_notify(private.reviewers_of(me), 'meeting_request', v_id,
      jsonb_build_object('title', btrim(p_title), 'starts_at', p_starts_at));
  end if;
  return v_id;
end;
$$;

create or replace function public.portal_meet_review(p_meeting uuid, p_approve boolean, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  mt public.portal_meetings;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if char_length(v_note) > 500 then raise exception 'invalid_note' using errcode = '22023'; end if;
  select * into mt from public.portal_meetings where id = p_meeting for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not (private.is_owner() or private.leads(mt.host_id)) then raise exception 'forbidden' using errcode = '42501'; end if;
  if mt.status <> 'pending' then raise exception 'already_reviewed' using errcode = 'P0001'; end if;

  update public.portal_meetings set
    status = case when p_approve then 'approved' else 'rejected' end,
    reviewed_by = (select auth.uid()),
    reviewed_at = now(),
    review_note = v_note
  where id = p_meeting;
  delete from public.portal_notifications where kind = 'meeting_request' and meeting_id = p_meeting;

  perform private.meet_notify(array[mt.host_id], 'meeting_reviewed', p_meeting,
    jsonb_build_object('title', mt.title, 'approved', p_approve, 'note', v_note));
  if p_approve then
    perform private.meet_notify(
      array(select user_id from public.portal_meeting_members where meeting_id = p_meeting and role <> 'host'),
      'meeting_invite', p_meeting, jsonb_build_object('title', mt.title, 'starts_at', mt.starts_at));
  end if;
end;
$$;

-- 5. Accounts: department instead of role, no co-founders -------------------------------------------------------
drop function public.portal_create_account(text, text, text, public.portal_rank, uuid, uuid, text[], text, date, text, date, text, text);
drop function public.portal_save_account(uuid, text, text, text, uuid, uuid, text[], date, text, date, text, text, text);
drop function public.portal_set_rank(uuid, public.portal_rank);

create or replace function public.portal_create_account(
  p_email text, p_password text, p_full_name text, p_position_id uuid, p_department_id uuid,
  p_permissions_override text[], p_employee_code text, p_join_date date, p_birth_place text, p_birth_date date,
  p_phone text, p_gender text
)
returns uuid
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
  perform private.portal_check_account(null, v_email, v_name, v_code, p_phone, p_birth_date, p_permissions_override);
  if v_gender is not null and v_gender not in ('male', 'female') then raise exception 'invalid_gender' using errcode = '22023'; end if;
  if p_department_id is not null and not exists (select 1 from public.portal_departments where id = p_department_id) then
    raise exception 'invalid_department' using errcode = '22023';
  end if;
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
    rank = 'staff',
    employee_code = coalesce(v_code, employee_code),
    position_id = p_position_id,
    department_id = p_department_id,
    staff_role_id = null,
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

create or replace function public.portal_save_account(
  p_id uuid, p_email text, p_full_name text, p_employee_code text, p_position_id uuid, p_department_id uuid,
  p_permissions_override text[], p_join_date date, p_birth_place text, p_birth_date date, p_phone text, p_bio text,
  p_gender text
)
returns void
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
  if p_department_id is not null and not exists (select 1 from public.portal_departments where id = p_department_id) then
    raise exception 'invalid_department' using errcode = '22023';
  end if;

  perform private.portal_set_email(p_id, v_email);
  update auth.users
    set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('full_name', v_name)
    where id = p_id;

  -- A head moved to another department stops heading the old one.
  update public.portal_departments set head_id = null
    where head_id = p_id and id is distinct from p_department_id;

  update public.profiles set
    full_name = v_name,
    employee_code = coalesce(v_code, employee_code),
    position_id = p_position_id,
    department_id = p_department_id,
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

revoke all on function public.portal_create_account(text, text, text, uuid, uuid, text[], text, date, text, date, text, text) from public, anon;
revoke all on function public.portal_save_account(uuid, text, text, text, uuid, uuid, text[], date, text, date, text, text, text) from public, anon;
grant execute on function public.portal_create_account(text, text, text, uuid, uuid, text[], text, date, text, date, text, text) to authenticated;
grant execute on function public.portal_save_account(uuid, text, text, text, uuid, uuid, text[], date, text, date, text, text, text) to authenticated;

-- 6. Department management (Managing Director) ------------------------------------------------------------------
create or replace function public.portal_save_department(
  p_id uuid, p_name text, p_description text, p_head uuid, p_permissions text[], p_sort_order integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := p_id;
  v_name text := btrim(coalesce(p_name, ''));
  v_perms text[] := coalesce(p_permissions, '{}'::text[]);
begin
  if not private.is_owner() then raise exception 'forbidden' using errcode = '42501'; end if;
  if char_length(v_name) not between 2 and 60 then raise exception 'invalid_name' using errcode = '22023'; end if;
  if char_length(coalesce(p_description, '')) > 300 then raise exception 'invalid_description' using errcode = '22023'; end if;
  if not (v_perms <@ private.all_permissions()) then raise exception 'invalid_permissions' using errcode = '22023'; end if;
  if exists (select 1 from public.portal_departments where lower(btrim(name)) = lower(v_name) and id is distinct from p_id) then
    raise exception 'department_taken' using errcode = '23505';
  end if;
  if p_head is not null then
    if not exists (select 1 from public.profiles where id = p_head and is_active and rank <> 'founder') then
      raise exception 'invalid_head' using errcode = '22023';
    end if;
    if exists (select 1 from public.portal_departments where head_id = p_head and id is distinct from p_id) then
      raise exception 'head_taken' using errcode = '23505';
    end if;
  end if;

  if v_id is null then
    insert into public.portal_departments (name, description, head_id, permissions, sort_order)
    values (v_name, btrim(coalesce(p_description, '')), p_head,
            coalesce((select array_agg(distinct x order by x) from unnest(v_perms) x), '{}'::text[]),
            coalesce(p_sort_order, (select coalesce(max(sort_order), 0) + 10 from public.portal_departments)))
    returning id into v_id;
  else
    update public.portal_departments set
      name = v_name,
      description = btrim(coalesce(p_description, '')),
      head_id = p_head,
      permissions = coalesce((select array_agg(distinct x order by x) from unnest(v_perms) x), '{}'::text[]),
      sort_order = coalesce(p_sort_order, sort_order)
    where id = v_id;
    if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  end if;
  -- The head is a member of the department they lead.
  if p_head is not null then
    update public.profiles set department_id = v_id where id = p_head;
  end if;
  return v_id;
end;
$$;

create or replace function public.portal_delete_department(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_owner() then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.portal_departments where id = p_id;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
end;
$$;

revoke all on function public.portal_save_department(uuid, text, text, uuid, text[], integer), public.portal_delete_department(uuid) from public, anon;
grant execute on function public.portal_save_department(uuid, text, text, uuid, text[], integer), public.portal_delete_department(uuid) to authenticated;

-- 7. New staff requested by a head, approved by the Managing Director ------------------------------------------
create table public.portal_account_requests (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.portal_departments (id) on delete cascade,
  requested_by uuid references public.profiles (id) on delete set null,
  full_name text not null check (char_length(full_name) between 2 and 120),
  email text not null check (char_length(email) <= 200),
  gender text check (gender in ('male', 'female')),
  position_name text not null check (char_length(position_name) between 2 and 60),
  join_date date,
  birth_place text check (char_length(birth_place) <= 80),
  birth_date date,
  phone text,
  note text not null default '' check (char_length(note) <= 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  review_note text check (char_length(review_note) <= 300),
  profile_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.portal_account_requests is
  'New staff asked for by a department head. The Managing Director approves (the account is created) or rejects. Written only by portal_request_account / portal_cancel_account_request / portal_review_account_request.';
create index portal_account_requests_department_idx on public.portal_account_requests (department_id, status);
create unique index portal_account_requests_pending_email_key on public.portal_account_requests (lower(email)) where status = 'pending';
create trigger set_updated_at before update on public.portal_account_requests
  for each row execute function public.set_updated_at();
alter table public.portal_account_requests enable row level security;
create policy "Managing Director, requester or department head read" on public.portal_account_requests
  for select to authenticated
  using (
    (select private.is_owner())
    or requested_by = (select auth.uid())
    or department_id = (select private.headed_department())
  );

alter table public.portal_notifications drop constraint portal_notifications_kind_check;
alter table public.portal_notifications add constraint portal_notifications_kind_check check (kind = any (array[
  'post_mention', 'post_tag', 'post_comment', 'comment_reply', 'comment_mention', 'post_reaction', 'comment_reaction',
  'message_mention', 'story_reaction', 'profile_request', 'profile_reviewed', 'announcement', 'kudos', 'meeting_request',
  'meeting_reviewed', 'meeting_invite', 'meeting_updated', 'meeting_started', 'meeting_cancelled', 'meeting_action',
  'account_request', 'account_reviewed'
]::text[]));

create or replace function public.portal_request_account(
  p_full_name text, p_email text, p_gender text, p_position_name text, p_join_date date, p_birth_place text,
  p_birth_date date, p_phone text, p_note text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dept uuid := private.headed_department();
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_name text := btrim(coalesce(p_full_name, ''));
  v_position text := btrim(coalesce(p_position_name, ''));
  v_gender text := nullif(btrim(coalesce(p_gender, '')), '');
  v_id uuid;
begin
  if v_dept is null then raise exception 'forbidden' using errcode = '42501'; end if;
  perform private.portal_check_account(null, v_email, v_name, null, p_phone, p_birth_date, null);
  if v_gender is not null and v_gender not in ('male', 'female') then raise exception 'invalid_gender' using errcode = '22023'; end if;
  if char_length(v_position) not between 2 and 60 then raise exception 'invalid_position' using errcode = '22023'; end if;
  if char_length(coalesce(p_note, '')) > 500 then raise exception 'invalid_note' using errcode = '22023'; end if;
  if exists (select 1 from public.portal_account_requests where lower(email) = v_email and status = 'pending') then
    raise exception 'request_pending' using errcode = '23505';
  end if;

  insert into public.portal_account_requests (
    department_id, requested_by, full_name, email, gender, position_name, join_date, birth_place, birth_date, phone, note
  ) values (
    v_dept, (select auth.uid()), v_name, v_email, v_gender, v_position, p_join_date,
    nullif(btrim(coalesce(p_birth_place, '')), ''), p_birth_date, p_phone, btrim(coalesce(p_note, ''))
  ) returning id into v_id;

  insert into public.portal_notifications (user_id, actor_id, kind, data)
    select p.id, (select auth.uid()), 'account_request',
      jsonb_build_object('request_id', v_id, 'name', v_name, 'department', (select name from public.portal_departments where id = v_dept))
    from public.profiles p where p.is_owner and p.is_active;
  return v_id;
end;
$$;

create or replace function public.portal_cancel_account_request(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.portal_account_requests set status = 'cancelled'
    where id = p_id and status = 'pending'
      and (requested_by = (select auth.uid()) or department_id = private.headed_department());
  if not found then raise exception 'not_pending' using errcode = 'P0002'; end if;
  delete from public.portal_notifications where kind = 'account_request' and data ->> 'request_id' = p_id::text;
end;
$$;

/**
 * Managing Director: approve (creates the account in the department, with p_password or a generated one that the
 * Managing Director and the head can read until the employee changes it) or reject. Returns the new account id.
 */
create or replace function public.portal_review_account_request(p_id uuid, p_approve boolean, p_note text, p_password text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  req public.portal_account_requests;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_password text := nullif(p_password, '');
  v_position uuid;
  v_new uuid;
begin
  if not private.is_owner() then raise exception 'forbidden' using errcode = '42501'; end if;
  if char_length(v_note) > 300 then raise exception 'invalid_note' using errcode = '22023'; end if;
  select * into req from public.portal_account_requests where id = p_id for update;
  if not found or req.status <> 'pending' then raise exception 'not_pending' using errcode = 'P0002'; end if;

  if p_approve then
    if v_password is null then
      v_password := substr(translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/=0OoIl1', 'kmnpqrstu'), 1, 10);
    end if;
    select id into v_position from public.positions where lower(btrim(name)) = lower(btrim(req.position_name)) limit 1;
    if v_position is null then
      insert into public.positions (name, sort_order)
        values (btrim(req.position_name), (select coalesce(max(sort_order), 0) + 10 from public.positions))
        returning id into v_position;
    end if;
    v_new := public.portal_create_account(
      req.email, v_password, req.full_name, v_position, req.department_id, null, null, req.join_date,
      req.birth_place, req.birth_date, req.phone, req.gender
    );
  end if;

  update public.portal_account_requests set
    status = case when p_approve then 'approved' else 'rejected' end,
    reviewed_by = (select auth.uid()),
    reviewed_at = now(),
    review_note = v_note,
    profile_id = v_new
  where id = p_id;

  delete from public.portal_notifications where kind = 'account_request' and data ->> 'request_id' = p_id::text;
  if req.requested_by is not null then
    insert into public.portal_notifications (user_id, actor_id, kind, data)
    values (req.requested_by, (select auth.uid()), 'account_reviewed',
      jsonb_build_object('request_id', p_id, 'name', req.full_name, 'approved', p_approve, 'note', v_note, 'profile_id', v_new));
  end if;
  return v_new;
end;
$$;

revoke all on function public.portal_request_account(text, text, text, text, date, text, date, text, text),
  public.portal_cancel_account_request(uuid), public.portal_review_account_request(uuid, boolean, text, text) from public, anon;
grant execute on function public.portal_request_account(text, text, text, text, date, text, date, text, text),
  public.portal_cancel_account_request(uuid), public.portal_review_account_request(uuid, boolean, text, text) to authenticated;

-- 8. Approval badge counts --------------------------------------------------------------------------------------
create or replace function public.portal_unread_counts()
returns table (chats integer, notifications integer, approvals integer)
language sql
stable
set search_path = ''
as $$
  select
    (select count(*)::integer from public.portal_conversation_members me
     where me.user_id = (select auth.uid()) and exists (
       select 1 from public.portal_messages x
       where x.conversation_id = me.conversation_id and x.created_at > me.last_read_at and x.kind = 'text'
         and x.sender_id is distinct from (select auth.uid()) and x.deleted_at is null)),
    (select count(*)::integer from public.portal_notifications n where n.user_id = (select auth.uid()) and n.read_at is null),
    (case when (select private.is_owner()) or (select private.is_head()) then
        (select count(*)::integer from public.profile_change_requests r
          where r.status = 'pending' and r.profile_id <> (select auth.uid())
            and ((select private.is_owner()) or private.leads(r.profile_id)))
      + (select count(*)::integer from public.portal_meetings mt
          where mt.status = 'pending' and mt.host_id <> (select auth.uid())
            and ((select private.is_owner()) or private.leads(mt.host_id)))
      + (case when (select private.is_owner())
          then (select count(*)::integer from public.portal_account_requests a where a.status = 'pending') else 0 end)
      else 0 end);
$$;

alter publication supabase_realtime add table public.portal_departments, public.portal_account_requests;

-- 9. Data: Managing Director, Marketing and IT --------------------------------------------------------------------
update public.positions set name = 'Managing Director' where name = 'Founder';
update public.positions set name = 'Marketing Director' where name = 'CMO';
insert into public.positions (name, sort_order)
  select 'IT Director', 25 where not exists (select 1 from public.positions where name = 'IT Director');

insert into public.portal_departments (name, description, permissions, sort_order) values
  ('Marketing',
   'Menjual jasa Borderlink, membuat konten dan sounding agar orang mau bergabung dan memakai jasa kita, serta menyusun strategi pemasaran.',
   array['content', 'customers.view', 'inbox', 'media', 'products'], 10),
  ('IT',
   'Mengembangkan dan merawat sistem platform, serta memperbarui isi platform secara berkala.',
   array['content', 'media', 'products', 'settings'], 20);

-- The co-founder account becomes a regular account heading Marketing.
update public.profiles set rank = 'staff' where rank = 'cofounder';
update public.profiles set department_id = (select id from public.portal_departments where name = 'Marketing')
  where employee_code = 'BL-0002';
update public.portal_departments set head_id = (select id from public.profiles where employee_code = 'BL-0002')
  where name = 'Marketing';
update public.profiles set staff_role_id = null where staff_role_id is not null;
