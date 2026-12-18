-- Business department led by the Executive Lead, HR and Finance functions, an "attendance" permission and
-- delegated access: a department head or function manager sets their members' access (never more than their own).

-- 1. The Executive Lead may head a department (Business). ---------------------------------------------------------
create or replace function public.portal_save_department(
  p_id uuid, p_name text, p_description text, p_head uuid, p_permissions text[], p_sort_order integer
) returns uuid
language plpgsql security definer set search_path = '' as $$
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
    if not exists (select 1 from public.profiles where id = p_head and is_active) then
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
  if p_head is not null then
    update public.profiles set department_id = v_id where id = p_head;
  end if;
  return v_id;
end;
$$;

-- 2. New permission: company-wide attendance and schedules (e.g. for HR). ------------------------------------------
create or replace function private.all_permissions()
returns text[] language sql immutable set search_path = '' as $$
  select array[
    'requests', 'requests.delete', 'inbox', 'customers.view', 'customers.manage',
    'loyalty', 'content', 'products', 'media', 'settings', 'attendance'
  ]::text[];
$$;

-- 3. Preset titles HR Manager and Finance Manager. -------------------------------------------------------------
insert into public.positions (name, is_preset, sort_order) values ('HR Manager', true, 12), ('Finance Manager', true, 14)
on conflict (name) do update set is_preset = true, sort_order = excluded.sort_order;

-- 4. Business department (head: the Executive Lead) with the functions HR and Finance. -----------------------------
do $$
declare
  v_lead uuid := (select id from public.profiles where rank = 'founder' limit 1);
  v_dept uuid;
begin
  select id into v_dept from public.portal_departments where lower(name) = 'business';
  if v_dept is null then
    insert into public.portal_departments (name, description, head_id, permissions, sort_order)
    values ('Business', 'Dipimpin Executive Lead: SDM (HR) dan keuangan (Finance).', v_lead, '{}', 0)
    returning id into v_dept;
  end if;
  if v_lead is not null then
    update public.portal_departments set head_id = null where head_id = v_lead and id <> v_dept;
    update public.portal_departments set head_id = v_lead where id = v_dept;
    update public.profiles set department_id = v_dept, function_id = null where id = v_lead;
  end if;
  insert into public.portal_department_functions (department_id, name, description, permissions)
  values
    (v_dept, 'HR', 'Rekrutmen, data pegawai, jadwal kerja dan absensi.', '{attendance}'),
    (v_dept, 'Finance', 'Pembayaran pesanan, top up, pencairan saldo dan laporan keuangan.', '{loyalty,requests}')
  on conflict do nothing;
end;
$$;

-- 5. Notification for a changed access. ---------------------------------------------------------------------------
alter table public.portal_notifications drop constraint portal_notifications_kind_check;
alter table public.portal_notifications add constraint portal_notifications_kind_check check (kind = any (array[
  'post_mention', 'post_tag', 'post_comment', 'comment_reply', 'comment_mention', 'post_reaction', 'comment_reaction',
  'message_mention', 'story_reaction', 'profile_request', 'profile_reviewed', 'announcement', 'kudos',
  'meeting_request', 'meeting_reviewed', 'meeting_invite', 'meeting_updated', 'meeting_started', 'meeting_cancelled',
  'meeting_action', 'account_request', 'account_reviewed', 'access_changed'
]::text[]));

-- 6. Delegated access. ---------------------------------------------------------------------------------------------
-- p_permissions null = follow the function's / department's access. A head or manager may only hand out
-- permissions they hold themselves and can't touch a custom list the Executive Lead gave with more than that.
create or replace function public.portal_set_member_access(p_id uuid, p_permissions text[])
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_owner boolean := private.is_owner();
  v_mine text[] := coalesce(private.staff_permissions(), '{}'::text[]);
  v_current text[];
  v_perms text[];
begin
  if p_id = v_me then raise exception 'forbidden' using errcode = '42501'; end if;
  if not (private.can_lead(p_id)) then raise exception 'forbidden' using errcode = '42501'; end if;
  select permissions_override into v_current from public.profiles where id = p_id and rank <> 'founder';
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;

  if p_permissions is not null then
    v_perms := coalesce((select array_agg(distinct x order by x) from unnest(p_permissions) x), '{}'::text[]);
    if not (v_perms <@ private.all_permissions()) then raise exception 'invalid_permissions' using errcode = '22023'; end if;
    if not v_owner and not (v_perms <@ v_mine) then raise exception 'permission_not_yours' using errcode = '42501'; end if;
  end if;
  if not v_owner and v_current is not null and not (v_current <@ v_mine) then
    raise exception 'access_locked' using errcode = '42501';
  end if;
  if v_current is not distinct from v_perms then return; end if;

  update public.profiles set permissions_override = v_perms where id = p_id;
  insert into public.portal_notifications (user_id, actor_id, kind, data)
  values (p_id, v_me, 'access_changed', jsonb_build_object('permissions', to_jsonb(v_perms)));
end;
$$;

revoke all on function public.portal_set_member_access(uuid, text[]) from public, anon;
grant execute on function public.portal_set_member_access(uuid, text[]) to authenticated;
