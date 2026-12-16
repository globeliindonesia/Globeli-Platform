-- Customer sign-up with email / phone + password (next to Google / Facebook), gender,
-- and the owner's rules for changing contact details:
--   * a verified phone number belongs to one account only;
--   * with two numbers a customer may remove one freely (another verified number must remain);
--   * a customer with a single number changes it through a request an admin approves
--     (the new number is OTP-verified first);
--   * email changes are OTP-verified first, then approved by an admin.

-- 1. Gender ------------------------------------------------------------------------------
alter table public.customers
  add column gender text check (gender in ('male', 'female'));
comment on column public.customers.gender is 'male / female ("Laki-laki" / "Perempuan" in the UI).';

-- 2. Password credentials -----------------------------------------------------------------
-- Customers who register with a password get a Supabase user WITHOUT a Supabase password:
-- the app checks this hash, then an OTP, and only then creates the session (service role).
-- So nobody can skip the OTP by calling the Supabase Auth API with the password.
create table public.customer_credentials (
  customer_id uuid primary key references public.customers (id) on delete cascade,
  password_hash text not null check (char_length(password_hash) <= 300),
  failed_attempts smallint not null default 0,
  locked_until timestamptz,
  password_changed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.customer_credentials is
  'Server-only (service role): scrypt password hashes of customers who signed up with email/phone + password, '
  'with a failed-attempt lockout. RLS on and no policies: anon and authenticated can never read or write it.';
alter table public.customer_credentials enable row level security;
revoke all on table public.customer_credentials from anon, authenticated;
create trigger set_updated_at before update on public.customer_credentials
  for each row execute function public.set_updated_at();

-- 3. New users: customers vs CMS staff ----------------------------------------------------
-- Google / Facebook users and email users created by the sign-up form (app_metadata.account =
-- 'customer', set server-side with the service role) get a customers row. Any other email user
-- (CMS staff, created in CMS → Staf & akses or in the Supabase dashboard) gets a profiles row.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  display_name text := left(coalesce(
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'name'
  ), 120);
  provider text := coalesce(new.raw_app_meta_data ->> 'provider', 'email');
  is_customer boolean := provider <> 'email' or new.raw_app_meta_data ->> 'account' = 'customer';
begin
  if not is_customer then
    insert into public.profiles (id, email, full_name, role)
    values (new.id, new.email, display_name, 'viewer');
  else
    insert into public.customers (id, full_name, email, avatar_url)
    values (
      new.id,
      display_name,
      left(lower(new.email), 200),
      left(coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture'), 1000)
    )
    on conflict (id) do nothing;
  end if;
  return new;
end;
$$;

-- 4. A verified number belongs to one account (it is also a login identifier) --------------
create unique index customer_phones_verified_phone on public.customer_phones (phone) where verified_at is not null;

-- 5. Removing a phone number ---------------------------------------------------------------
-- Unverified numbers: always. Verified numbers: only while another verified number remains.
-- Removing the primary number makes the remaining one primary.
create or replace function public.remove_my_phone(p_phone_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  ph public.customer_phones;
begin
  if uid is null or not exists (select 1 from public.customers where id = uid) then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  -- Same lock as the phone limit trigger.
  perform pg_advisory_xact_lock(hashtext('customer_phones' || uid::text));
  select * into ph from public.customer_phones where id = p_phone_id and customer_id = uid;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if ph.verified_at is not null and not exists (
    select 1 from public.customer_phones
    where customer_id = uid and id <> ph.id and verified_at is not null
  ) then
    raise exception 'last_verified_phone' using errcode = 'P0001';
  end if;
  delete from public.customer_phones where id = ph.id;
  if ph.is_primary then
    update public.customer_phones set is_primary = true
    where id = (
      select id from public.customer_phones
      where customer_id = uid
      order by verified_at is null, created_at
      limit 1
    );
  end if;
end;
$$;
revoke execute on function public.remove_my_phone(uuid) from public, anon;
grant execute on function public.remove_my_phone(uuid) to authenticated;

-- 6. Phone change requests (single number → admin approval) ----------------------------------
create table public.phone_change_requests (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete cascade,
  phone_id uuid references public.customer_phones (id) on delete set null,
  old_phone text not null check (old_phone ~ '^\+[1-9][0-9]{6,14}$'),
  new_phone text not null check (new_phone ~ '^\+[1-9][0-9]{6,14}$'),
  reason text check (reason is null or char_length(reason) <= 500),
  -- Set by the server after the OTP sent to new_phone was confirmed.
  verified_at timestamptz,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.phone_change_requests is
  'A customer with one phone number asks to replace it. Created by the server (service role) once the new '
  'number is OTP-verified; an admin approves with review_phone_change().';
create unique index phone_change_one_pending on public.phone_change_requests (customer_id) where status = 'pending';
create index phone_change_requests_customer_idx on public.phone_change_requests (customer_id);
create trigger set_updated_at before update on public.phone_change_requests
  for each row execute function public.set_updated_at();
alter table public.phone_change_requests enable row level security;

create policy "Customers read own phone changes" on public.phone_change_requests
  for select to authenticated using (customer_id = (select auth.uid()));
create policy "Customers cancel pending phone change" on public.phone_change_requests
  for delete to authenticated using (customer_id = (select auth.uid()) and status = 'pending');
create policy "Staff read phone changes" on public.phone_change_requests
  for select to authenticated using ((select private.staff_can('customers.view')));

create or replace function public.review_phone_change(p_request_id uuid, p_approve boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  req public.phone_change_requests;
begin
  if not private.staff_can('customers.manage') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into req from public.phone_change_requests where id = p_request_id and status = 'pending' for update;
  if not found then
    raise exception 'not_pending' using errcode = 'P0001';
  end if;
  if p_approve then
    if req.verified_at is null then
      raise exception 'not_verified' using errcode = 'P0001';
    end if;
    if exists (
      select 1 from public.customer_phones
      where phone = req.new_phone and verified_at is not null and customer_id <> req.customer_id
    ) then
      raise exception 'phone_taken' using errcode = 'P0001';
    end if;
    perform pg_advisory_xact_lock(hashtext('customer_phones' || req.customer_id::text));
    -- The new number may already sit on the account (unverified): drop that copy first.
    delete from public.customer_phones
      where customer_id = req.customer_id and phone = req.new_phone and id is distinct from req.phone_id;
    if req.phone_id is not null and exists (select 1 from public.customer_phones where id = req.phone_id) then
      update public.customer_phones set phone = req.new_phone, verified_at = now() where id = req.phone_id;
    else
      insert into public.customer_phones (customer_id, phone, verified_at, is_primary)
      values (
        req.customer_id, req.new_phone, now(),
        not exists (select 1 from public.customer_phones where customer_id = req.customer_id and is_primary)
      );
    end if;
  end if;
  update public.phone_change_requests
    set status = case when p_approve then 'approved' else 'rejected' end,
        reviewed_by = auth.uid(),
        reviewed_at = now()
    where id = req.id;
end;
$$;
revoke execute on function public.review_phone_change(uuid, boolean) from public, anon;
grant execute on function public.review_phone_change(uuid, boolean) to authenticated;

-- 7. Email change: OTP on the new address first ------------------------------------------
alter table public.email_change_requests add column verified_at timestamptz;
comment on column public.email_change_requests.verified_at is
  'Set by the server (service role) once the OTP sent to new_email was confirmed. Approval copies it to customers.email_verified_at.';

drop policy "Customers request email change" on public.email_change_requests;
create policy "Customers request email change" on public.email_change_requests
  for insert to authenticated
  with check (
    customer_id = (select auth.uid()) and status = 'pending'
    and reviewed_by is null and reviewed_at is null and verified_at is null
  );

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
      set email = lower(req.new_email), email_verified_at = req.verified_at
      where id = req.customer_id;
  end if;
end;
$$;
