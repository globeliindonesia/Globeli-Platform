-- Applied to Supabase project "Globeli Indonesia Platform" on 2026-12-16.
-- Phase 2: CMS access is decided by the owner ("master" account).
--   * staff_roles: roles the owner defines, each a set of permissions (checkboxes in CMS → Staf & akses)
--   * profiles.staff_role_id: one role per staff member; profiles.is_owner: master account(s), all permissions,
--     the only ones who manage staff, roles and the company email domain
--   * every staff RLS policy now checks private.staff_can('<permission>') instead of admin/editor
--   * profiles.role (app_role) is kept, derived from the new columns (admin = owner, editor = has a role,
--     viewer = no access) so nothing reads stale data; nothing in the app uses it any more
--   * access_settings.staff_email_domain: optional company email domain for CMS accounts

-- 1. Permission catalogue ------------------------------------------------------------------------------------
create or replace function private.all_permissions()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'requests', 'requests.delete', 'inbox', 'customers.view', 'customers.manage',
    'loyalty', 'content', 'products', 'media', 'settings'
  ]::text[];
$$;
comment on function private.all_permissions() is
  'Every CMS permission key. Keep in sync with PERMISSIONS in src/lib/permissions.ts.';

-- 2. Roles -----------------------------------------------------------------------------------------------------
create table public.staff_roles (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 2 and 60),
  description text check (char_length(description) <= 300),
  permissions text[] not null default '{}' check (permissions <@ private.all_permissions()),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.staff_roles is 'CMS roles defined by the owner: a name and a set of permissions.';
create trigger set_updated_at before update on public.staff_roles
  for each row execute function public.set_updated_at();
alter table public.staff_roles enable row level security;

insert into public.staff_roles (name, description, permissions, sort_order) values
  ('Admin', 'Semua menu CMS kecuali kelola staf (khusus master).',
    array['requests', 'requests.delete', 'inbox', 'customers.view', 'customers.manage', 'loyalty', 'content', 'products', 'media', 'settings'], 10),
  ('Customer service', 'Menangani pesanan, chat dan pertanyaan pelanggan.',
    array['requests', 'inbox', 'customers.view'], 20),
  ('Keuangan', 'Penawaran dan pembayaran, poin, saldo dan pencairan.',
    array['requests', 'customers.view', 'loyalty'], 30),
  ('Editor konten', 'Mengubah isi website, produk dan media.',
    array['content', 'products', 'media'], 40);

-- 3. Profiles: role + master flag ---------------------------------------------------------------------------
alter table public.profiles
  add column staff_role_id uuid references public.staff_roles (id) on delete set null,
  add column is_owner boolean not null default false;
comment on column public.profiles.staff_role_id is 'CMS role. Null = no access (the account can sign in but sees "no access").';
comment on column public.profiles.is_owner is 'Master account: every permission, manages staff, roles and access settings.';
comment on column public.profiles.role is
  'Derived, do not set: admin = master, editor = has a staff role, viewer = no access. Kept for compatibility.';
create index profiles_staff_role_idx on public.profiles (staff_role_id);

create or replace function private.derive_profile_role()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.role := case
    when new.is_owner then 'admin'::public.app_role
    when new.staff_role_id is not null then 'editor'::public.app_role
    else 'viewer'::public.app_role
  end;
  return new;
end;
$$;
create trigger derive_role before insert or update on public.profiles
  for each row execute function private.derive_profile_role();

-- Existing data: the only admin today is the temporary CMS account; it becomes the master.
update public.profiles set is_owner = true where role = 'admin';
update public.profiles
  set staff_role_id = (select id from public.staff_roles where name = 'Editor konten')
  where role = 'editor' and not is_owner;

-- There must always be at least one master account.
create or replace function private.keep_one_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.is_owner and (tg_op = 'DELETE' or not new.is_owner)
     and not exists (select 1 from public.profiles where is_owner and id <> old.id) then
    raise exception 'last_owner' using errcode = 'P0001';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
create trigger keep_one_owner before update of is_owner or delete on public.profiles
  for each row execute function private.keep_one_owner();

-- 4. Permission helpers ----------------------------------------------------------------------------------------
create or replace function private.staff_permissions()
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p.is_owner then private.all_permissions()
    else coalesce(r.permissions, '{}'::text[])
  end
  from public.profiles p
  left join public.staff_roles r on r.id = p.staff_role_id
  where p.id = (select auth.uid());
$$;

create or replace function private.staff_can(perm text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(perm = any (private.staff_permissions()), false);
$$;
comment on function private.staff_can(text) is
  'True if the signed-in staff member has the CMS permission (master: always). Used by RLS and RPCs.';

create or replace function private.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and (is_owner or staff_role_id is not null)
  );
$$;

create or replace function private.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select is_owner from public.profiles where id = (select auth.uid())), false);
$$;

revoke execute on function private.staff_permissions(), private.staff_can(text), private.is_staff(), private.is_owner()
  from public, anon;
grant execute on function private.staff_permissions(), private.staff_can(text), private.is_staff(), private.is_owner()
  to authenticated;

-- 5. Policies: staff_roles and profiles ------------------------------------------------------------------------
create policy "Staff read roles" on public.staff_roles
  for select to authenticated using ((select private.is_staff()));
create policy "Owner manages roles" on public.staff_roles
  for all to authenticated
  using ((select private.is_owner()))
  with check ((select private.is_owner()));

drop policy "Admins can read all profiles" on public.profiles;
drop policy "Admins can update profiles" on public.profiles;
create policy "Staff read staff profiles" on public.profiles
  for select to authenticated using ((select private.is_staff()));
create policy "Owner updates profiles" on public.profiles
  for update to authenticated
  using ((select private.is_owner()))
  with check ((select private.is_owner()));

-- 6. Policies: replace admin/editor checks with permissions ----------------------------------------------------
drop policy "Admins can insert countries" on public.countries;
drop policy "Admins can update countries" on public.countries;
create policy "Settings staff insert countries" on public.countries
  for insert to authenticated with check ((select private.staff_can('settings')));
create policy "Settings staff update countries" on public.countries
  for update to authenticated
  using ((select private.staff_can('settings')))
  with check ((select private.staff_can('settings')));

drop policy "Staff can read customers" on public.customers;
create policy "Staff read customers" on public.customers
  for select to authenticated
  using ((select private.staff_can('customers.view')) or (select private.staff_can('loyalty')));
drop policy "Staff can read customer phones" on public.customer_phones;
create policy "Staff read customer phones" on public.customer_phones
  for select to authenticated using ((select private.staff_can('customers.view')));
drop policy "Staff can read customer addresses" on public.customer_addresses;
create policy "Staff read customer addresses" on public.customer_addresses
  for select to authenticated using ((select private.staff_can('customers.view')));
drop policy "Staff read email changes" on public.email_change_requests;
create policy "Staff read email changes" on public.email_change_requests
  for select to authenticated using ((select private.staff_can('customers.view')));

drop policy "Admins delete questions" on public.inquiries;
drop policy "Staff read questions" on public.inquiries;
drop policy "Staff update questions" on public.inquiries;
create policy "Inbox staff read questions" on public.inquiries
  for select to authenticated using ((select private.staff_can('inbox')));
create policy "Inbox staff update questions" on public.inquiries
  for update to authenticated
  using ((select private.staff_can('inbox')))
  with check ((select private.staff_can('inbox')));
create policy "Inbox staff delete questions" on public.inquiries
  for delete to authenticated using ((select private.staff_can('inbox')));
drop policy "Staff add replies" on public.inquiry_replies;
drop policy "Staff read replies" on public.inquiry_replies;
create policy "Inbox staff read replies" on public.inquiry_replies
  for select to authenticated using ((select private.staff_can('inbox')));
create policy "Inbox staff add replies" on public.inquiry_replies
  for insert to authenticated
  with check ((select private.staff_can('inbox')) and staff_id = (select auth.uid()));

drop policy "Staff read all messages" on public.request_messages;
drop policy "Staff reply" on public.request_messages;
create policy "Request staff read messages" on public.request_messages
  for select to authenticated using ((select private.staff_can('requests')));
create policy "Request staff reply" on public.request_messages
  for insert to authenticated
  with check (
    sender_role = 'staff' and sender_id = (select auth.uid()) and (select private.staff_can('requests'))
  );

drop policy "Admins can delete requests" on public.shopping_requests;
drop policy "Staff can read requests" on public.shopping_requests;
drop policy "Staff can update requests" on public.shopping_requests;
create policy "Request staff read requests" on public.shopping_requests
  for select to authenticated using ((select private.staff_can('requests')));
create policy "Request staff update requests" on public.shopping_requests
  for update to authenticated
  using ((select private.staff_can('requests')))
  with check ((select private.staff_can('requests')));
create policy "Staff delete requests" on public.shopping_requests
  for delete to authenticated using ((select private.staff_can('requests.delete')));

drop policy "Admins can update site settings" on public.site_settings;
create policy "Settings staff update site settings" on public.site_settings
  for update to authenticated
  using ((select private.staff_can('settings')))
  with check ((select private.staff_can('settings')));

drop policy "Staff can read request photos" on storage.objects;
drop policy "Admins can delete request photos" on storage.objects;
create policy "Request staff read request photos" on storage.objects
  for select to authenticated
  using (bucket_id = 'request-photos' and (select private.staff_can('requests')));
create policy "Staff delete request photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'request-photos' and (select private.staff_can('requests.delete')));

-- 7. Email change review: permission instead of admin ---------------------------------------------------------
create or replace function public.review_email_change(p_request_id uuid, p_approve boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  req public.email_change_requests;
begin
  if not private.staff_can('customers.manage') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into req from public.email_change_requests where id = p_request_id and status = 'pending' for update;
  if not found then
    raise exception 'request not pending' using errcode = 'P0002';
  end if;
  update public.email_change_requests
    set status = case when p_approve then 'approved' else 'rejected' end,
        reviewed_by = auth.uid(),
        reviewed_at = now()
    where id = req.id;
  if p_approve then
    update public.customers
      set email = lower(req.new_email), email_verified_at = null
      where id = req.customer_id;
  end if;
end;
$$;

-- 8. Access settings (owner only) -----------------------------------------------------------------------------
create table public.access_settings (
  id smallint primary key default 1 check (id = 1),
  staff_email_domain text check (staff_email_domain ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.access_settings is
  'Single row. staff_email_domain: when set, only CMS accounts with an email at this domain may sign in (master accounts excepted).';
insert into public.access_settings (id) values (1);
create trigger set_updated_at before update on public.access_settings
  for each row execute function public.set_updated_at();
alter table public.access_settings enable row level security;
create policy "Signed-in users read access settings" on public.access_settings
  for select to authenticated using (true);
create policy "Owner updates access settings" on public.access_settings
  for update to authenticated
  using ((select private.is_owner()))
  with check ((select private.is_owner()));

-- 9. Staff directory with last sign-in (owner only; auth.users is not exposed) ---------------------------------
create or replace function public.staff_directory()
returns table (id uuid, last_sign_in_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_owner() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query select u.id, u.last_sign_in_at from auth.users u join public.profiles p on p.id = u.id;
end;
$$;
revoke execute on function public.staff_directory() from public, anon;
grant execute on function public.staff_directory() to authenticated;
