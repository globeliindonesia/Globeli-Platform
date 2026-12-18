-- Department functions (owner's decision, 2026-12-18): the IT department has no IT Director; it stays one department
-- with two functions, Platform (Platform Manager) and Software (Software Manager), each with its own manager and
-- business access.
-- * portal_department_functions: function of a department (name, description, manager_id, permissions).
-- * profiles.function_id: the member's function (must belong to the member's department; cleared when they move).
-- * Access: permissions_override, else the function's permissions, else the department's.
-- * A function manager leads the members of their function exactly like a head leads the department (leads(),
--   reviewers_of(), meetings, account requests). is_head() now means "heads a department or manages a function".

-- 1. Functions -------------------------------------------------------------------------------------------------
create table public.portal_department_functions (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.portal_departments (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 60),
  description text not null default '' check (char_length(description) <= 300),
  manager_id uuid references public.profiles (id) on delete set null,
  permissions text[] not null default '{}',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.portal_department_functions is
  'Functions inside a department (e.g. IT: Platform, Software). manager_id leads the function''s members; permissions = business access of its members. Written only by portal_save_function / portal_delete_function (Managing Director).';
create unique index portal_department_functions_name_key on public.portal_department_functions (department_id, lower(btrim(name)));
create unique index portal_department_functions_manager_key on public.portal_department_functions (manager_id) where manager_id is not null;
create index portal_department_functions_department_idx on public.portal_department_functions (department_id);
create trigger set_updated_at before update on public.portal_department_functions
  for each row execute function public.set_updated_at();
alter table public.portal_department_functions enable row level security;
create policy "Members read department functions" on public.portal_department_functions
  for select to authenticated using ((select private.is_staff()));

alter table public.profiles add column function_id uuid references public.portal_department_functions (id) on delete set null;
create index profiles_function_id_idx on public.profiles (function_id);

/** Keeps profiles.function_id inside the member's department: moving department drops the function. */
create or replace function private.profile_function_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dept uuid;
begin
  if new.function_id is null then return new; end if;
  select department_id into v_dept from public.portal_department_functions where id = new.function_id;
  if v_dept is distinct from new.department_id then
    if tg_op = 'UPDATE' and old.department_id is distinct from new.department_id
       and old.function_id is not distinct from new.function_id then
      new.function_id := null;
    else
      raise exception 'invalid_function' using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;
create trigger profile_function_guard before insert or update of department_id, function_id on public.profiles
  for each row execute function private.profile_function_guard();

/** A head who leaves their department stops heading it; a manager who leaves their function stops managing it. */
create or replace function private.profile_leader_cleanup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.department_id is distinct from new.department_id then
    update public.portal_departments set head_id = null where head_id = new.id and id is distinct from new.department_id;
  end if;
  if old.function_id is distinct from new.function_id then
    update public.portal_department_functions set manager_id = null where manager_id = new.id and id is distinct from new.function_id;
  end if;
  return null;
end;
$$;
create trigger profile_leader_cleanup after update of department_id, function_id on public.profiles
  for each row execute function private.profile_leader_cleanup();

-- 2. Access: override, else function, else department --------------------------------------------------------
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
    when f.id is not null then f.permissions
    else coalesce(d.permissions, '{}'::text[])
  end
  from public.profiles p
  left join public.portal_departments d on d.id = p.department_id
  left join public.portal_department_functions f on f.id = p.function_id
  where p.id = (select auth.uid());
$$;

-- 3. Function managers lead their members ---------------------------------------------------------------------
/** The function the caller manages (null when none or inactive). */
create or replace function private.managed_function()
returns uuid
language sql
stable security definer
set search_path = ''
as $$
  select f.id from public.portal_department_functions f
  join public.profiles me on me.id = f.manager_id and me.is_active
  where f.manager_id = (select auth.uid());
$$;

/** The caller heads a department or manages a function. */
create or replace function private.is_head()
returns boolean
language sql
stable security definer
set search_path = ''
as $$
  select private.headed_department() is not null or private.managed_function() is not null;
$$;

/** The caller heads p_target's department or manages p_target's function (never themselves or the Managing Director). */
create or replace function private.leads(p_target uuid)
returns boolean
language sql
stable security definer
set search_path = ''
as $$
  select coalesce((
    select t.rank <> 'founder' and (
      t.department_id = private.headed_department() or t.function_id = private.managed_function()
    )
    from public.profiles t
    where t.id = p_target and t.id <> (select auth.uid())
  ), false);
$$;

revoke all on function private.managed_function() from public;
grant execute on function private.managed_function() to authenticated;

/** Who reviews p_user's requests: the Managing Director, the head of p_user's department and their function manager. */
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
    union
    select f.manager_id from public.profiles t
      join public.portal_department_functions f on f.id = t.function_id
      join public.profiles m on m.id = f.manager_id and m.is_active
      where t.id = p_user and t.rank <> 'founder'
  ) s
  where x is distinct from p_user;
$$;

-- 4. Function management (Managing Director) ------------------------------------------------------------------
create or replace function public.portal_save_function(
  p_id uuid, p_department_id uuid, p_name text, p_description text, p_manager uuid, p_permissions text[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := p_id;
  v_dept uuid := p_department_id;
  v_name text := btrim(coalesce(p_name, ''));
  v_perms text[] := coalesce(p_permissions, '{}'::text[]);
begin
  if not private.is_owner() then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_id is not null then
    select department_id into v_dept from public.portal_department_functions where id = v_id;
    if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  elsif not exists (select 1 from public.portal_departments where id = v_dept) then
    raise exception 'invalid_department' using errcode = '22023';
  end if;
  if char_length(v_name) not between 2 and 60 then raise exception 'invalid_name' using errcode = '22023'; end if;
  if char_length(coalesce(p_description, '')) > 300 then raise exception 'invalid_description' using errcode = '22023'; end if;
  if not (v_perms <@ private.all_permissions()) then raise exception 'invalid_permissions' using errcode = '22023'; end if;
  if exists (select 1 from public.portal_department_functions
             where department_id = v_dept and lower(btrim(name)) = lower(v_name) and id is distinct from v_id) then
    raise exception 'function_taken' using errcode = '23505';
  end if;
  if p_manager is not null then
    if not exists (select 1 from public.profiles where id = p_manager and is_active and rank <> 'founder') then
      raise exception 'invalid_manager' using errcode = '22023';
    end if;
    if exists (select 1 from public.portal_department_functions where manager_id = p_manager and id is distinct from v_id) then
      raise exception 'manager_taken' using errcode = '23505';
    end if;
  end if;

  v_perms := coalesce((select array_agg(distinct x order by x) from unnest(v_perms) x), '{}'::text[]);
  if v_id is null then
    insert into public.portal_department_functions (department_id, name, description, manager_id, permissions, sort_order)
    values (v_dept, v_name, btrim(coalesce(p_description, '')), p_manager, v_perms,
            (select coalesce(max(sort_order), 0) + 10 from public.portal_department_functions where department_id = v_dept))
    returning id into v_id;
  else
    update public.portal_department_functions set
      name = v_name, description = btrim(coalesce(p_description, '')), manager_id = p_manager, permissions = v_perms
    where id = v_id;
  end if;
  -- The manager is a member of the function (and so of its department).
  if p_manager is not null then
    update public.profiles set department_id = v_dept, function_id = v_id where id = p_manager;
  end if;
  return v_id;
end;
$$;

create or replace function public.portal_delete_function(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_owner() then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.portal_department_functions where id = p_id;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
end;
$$;

/** Managing Director: put an account in a function of its department (null = no function). */
create or replace function public.portal_set_function(p_id uuid, p_function uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_owner() then raise exception 'forbidden' using errcode = '42501'; end if;
  if exists (select 1 from public.profiles where id = p_id and rank = 'founder') and p_function is not null then
    raise exception 'invalid_function' using errcode = '22023';
  end if;
  update public.profiles set function_id = p_function where id = p_id;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
end;
$$;

revoke all on function public.portal_save_function(uuid, uuid, text, text, uuid, text[]), public.portal_delete_function(uuid),
  public.portal_set_function(uuid, uuid) from public, anon;
grant execute on function public.portal_save_function(uuid, uuid, text, text, uuid, text[]), public.portal_delete_function(uuid),
  public.portal_set_function(uuid, uuid) to authenticated;

-- 5. New staff requested by a function manager land in their function ---------------------------------------
alter table public.portal_account_requests
  add column function_id uuid references public.portal_department_functions (id) on delete set null;

drop policy "Managing Director, requester or department head read" on public.portal_account_requests;
create policy "Managing Director, requester, department head or function manager read" on public.portal_account_requests
  for select to authenticated
  using (
    (select private.is_owner())
    or requested_by = (select auth.uid())
    or department_id = (select private.headed_department())
    or function_id = (select private.managed_function())
  );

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
  v_function uuid;
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_name text := btrim(coalesce(p_full_name, ''));
  v_position text := btrim(coalesce(p_position_name, ''));
  v_gender text := nullif(btrim(coalesce(p_gender, '')), '');
  v_label text;
  v_id uuid;
begin
  if v_dept is null then
    v_function := private.managed_function();
    select department_id into v_dept from public.portal_department_functions where id = v_function;
  end if;
  if v_dept is null then raise exception 'forbidden' using errcode = '42501'; end if;
  perform private.portal_check_account(null, v_email, v_name, null, p_phone, p_birth_date, null);
  if v_gender is not null and v_gender not in ('male', 'female') then raise exception 'invalid_gender' using errcode = '22023'; end if;
  if char_length(v_position) not between 2 and 60 then raise exception 'invalid_position' using errcode = '22023'; end if;
  if char_length(coalesce(p_note, '')) > 500 then raise exception 'invalid_note' using errcode = '22023'; end if;
  if exists (select 1 from public.portal_account_requests where lower(email) = v_email and status = 'pending') then
    raise exception 'request_pending' using errcode = '23505';
  end if;

  insert into public.portal_account_requests (
    department_id, function_id, requested_by, full_name, email, gender, position_name, join_date, birth_place,
    birth_date, phone, note
  ) values (
    v_dept, v_function, (select auth.uid()), v_name, v_email, v_gender, v_position, p_join_date,
    nullif(btrim(coalesce(p_birth_place, '')), ''), p_birth_date, p_phone, btrim(coalesce(p_note, ''))
  ) returning id into v_id;

  select d.name || coalesce(' · ' || f.name, '') into v_label
    from public.portal_departments d
    left join public.portal_department_functions f on f.id = v_function
    where d.id = v_dept;
  insert into public.portal_notifications (user_id, actor_id, kind, data)
    select p.id, (select auth.uid()), 'account_request', jsonb_build_object('request_id', v_id, 'name', v_name, 'department', v_label)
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
      and (requested_by = (select auth.uid()) or department_id = private.headed_department()
           or function_id = private.managed_function());
  if not found then raise exception 'not_pending' using errcode = 'P0002'; end if;
  delete from public.portal_notifications where kind = 'account_request' and data ->> 'request_id' = p_id::text;
end;
$$;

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
    if req.function_id is not null then
      update public.profiles set function_id = req.function_id where id = v_new;
    end if;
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

alter publication supabase_realtime add table public.portal_department_functions;

-- 6. Data: IT has two functions instead of an IT Director --------------------------------------------------------
delete from public.positions p
  where p.name = 'IT Director' and not exists (select 1 from public.profiles x where x.position_id = p.id);
insert into public.positions (name, sort_order)
  select v.name, v.sort_order from (values ('Platform Manager', 25), ('Software Manager', 26)) v(name, sort_order)
  where not exists (select 1 from public.positions p where lower(p.name) = lower(v.name));

update public.portal_departments set
  description = 'Mengembangkan dan merawat sistem platform, serta memperbarui isi platform secara berkala. Dipimpin dua manager: Platform dan Software.',
  permissions = array['settings']
where name = 'IT';

insert into public.portal_department_functions (department_id, name, description, permissions, sort_order)
select d.id, v.name, v.description, v.permissions, v.sort_order
from public.portal_departments d,
  (values
    ('Platform', 'Merawat platform agar selalu berjalan baik dan memperbarui isi platform secara berkala. Dipimpin Platform Manager.',
     array['content', 'media', 'products', 'settings'], 10),
    ('Software', 'Mengembangkan sistem dan fitur baru platform. Dipimpin Software Manager.', array['settings'], 20)
  ) v(name, description, permissions, sort_order)
where d.name = 'IT';
