-- Guest orders with item photos, request chat, admin-approved email changes,
-- OTP-protected phone removal, linking guest orders to accounts, Threads link.

-- 1. Threads link in CMS settings
alter table public.site_settings
  add column threads_url text check (threads_url is null or threads_url ~ '^https://');

-- 2. Item photos: private bucket. Anyone may upload (guests too) into a random folder;
--    only staff and the request's owner can read. No update/delete for visitors.
alter table public.shopping_requests
  add column photo_folder uuid;
comment on column public.shopping_requests.photo_folder is
  'Folder in storage bucket request-photos (<photo_folder>/<item>-<n>.webp). Item photo paths are in items[].photos.';
create index shopping_requests_photo_folder_idx on public.shopping_requests (photo_folder);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('request-photos', 'request-photos', false, 3145728, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

create policy "Anyone can upload request photos" on storage.objects
  for insert to anon, authenticated
  with check (
    bucket_id = 'request-photos'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/[0-9]{1,2}-[0-9]{1,2}-[a-z0-9]{4,12}\.(webp|jpg|png)$'
  );

create policy "Staff can read request photos" on storage.objects
  for select to authenticated
  using (bucket_id = 'request-photos' and (select private.current_user_role()) in ('admin', 'editor'));

create policy "Customers can read photos of their requests" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'request-photos'
    and exists (
      select 1 from public.shopping_requests r
      where r.user_id = (select auth.uid())
        and r.photo_folder::text = (storage.foldername(name))[1]
    )
  );

create policy "Admins can delete request photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'request-photos' and (select private.current_user_role()) = 'admin');

-- 3. Chat per request (account customers <-> staff)
create table public.request_messages (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.shopping_requests (id) on delete cascade,
  sender_role text not null check (sender_role in ('customer', 'staff')),
  sender_id uuid references auth.users (id) on delete set null,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
comment on table public.request_messages is 'Chat between a signed-in customer and staff about one shopping request.';
create index request_messages_request_idx on public.request_messages (request_id, created_at);

alter table public.request_messages enable row level security;

create policy "Customers read messages of their requests" on public.request_messages
  for select to authenticated
  using (exists (
    select 1 from public.shopping_requests r
    where r.id = request_id and r.user_id = (select auth.uid())
  ));
create policy "Customers write on their requests" on public.request_messages
  for insert to authenticated
  with check (
    sender_role = 'customer'
    and sender_id = (select auth.uid())
    and exists (
      select 1 from public.shopping_requests r
      where r.id = request_id and r.user_id = (select auth.uid())
    )
  );
create policy "Staff read all messages" on public.request_messages
  for select to authenticated
  using ((select private.current_user_role()) in ('admin', 'editor'));
create policy "Staff reply" on public.request_messages
  for insert to authenticated
  with check (
    sender_role = 'staff'
    and sender_id = (select auth.uid())
    and (select private.current_user_role()) in ('admin', 'editor')
  );

alter publication supabase_realtime add table public.request_messages;

-- 4. Email: editable during onboarding only; afterwards changes go through admin approval.
create or replace function private.guard_customer_verification()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.is_privileged() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.email_verified_at := null;
    return new;
  end if;
  -- After onboarding the email is locked for the customer.
  if old.profile_completed_at is not null then
    new.email := old.email;
  end if;
  if new.email is distinct from old.email then
    new.email_verified_at := null;
  else
    new.email_verified_at := old.email_verified_at;
  end if;
  return new;
end;
$$;

create table public.email_change_requests (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete cascade,
  old_email text,
  new_email text not null check (char_length(new_email) <= 200 and new_email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  reason text check (reason is null or char_length(reason) <= 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
comment on table public.email_change_requests is 'Customer asks to change their (single) email; an admin approves or rejects.';
create unique index email_change_one_pending on public.email_change_requests (customer_id) where status = 'pending';

alter table public.email_change_requests enable row level security;

create policy "Customers read own email changes" on public.email_change_requests
  for select to authenticated using (customer_id = (select auth.uid()));
create policy "Customers request email change" on public.email_change_requests
  for insert to authenticated
  with check (customer_id = (select auth.uid()) and status = 'pending' and reviewed_by is null and reviewed_at is null);
create policy "Customers cancel pending email change" on public.email_change_requests
  for delete to authenticated using (customer_id = (select auth.uid()) and status = 'pending');
create policy "Staff read email changes" on public.email_change_requests
  for select to authenticated using ((select private.current_user_role()) in ('admin', 'editor'));

-- Admin decision: applies the new email (unverified) when approved.
create or replace function public.review_email_change(p_request_id uuid, p_approve boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  req public.email_change_requests;
begin
  if (select private.current_user_role()) is distinct from 'admin' then
    raise exception 'admin only' using errcode = '42501';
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
revoke execute on function public.review_email_change(uuid, boolean) from public, anon;
grant execute on function public.review_email_change(uuid, boolean) to authenticated;

-- 5. Phones: customers can add numbers and remove unverified ones themselves.
--    A verified number is removed by the server after an email code; it can't be edited.
drop policy "Customers manage their own phones" on public.customer_phones;
create policy "Customers read their phones" on public.customer_phones
  for select to authenticated using (customer_id = (select auth.uid()));
create policy "Customers add phones" on public.customer_phones
  for insert to authenticated with check (customer_id = (select auth.uid()));
create policy "Customers set primary phone" on public.customer_phones
  for update to authenticated
  using (customer_id = (select auth.uid()))
  with check (customer_id = (select auth.uid()));
create policy "Customers remove unverified phones" on public.customer_phones
  for delete to authenticated
  using (customer_id = (select auth.uid()) and verified_at is null);

create or replace function private.guard_phone_verification()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.is_privileged() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.verified_at := null;
    return new;
  end if;
  if old.verified_at is not null and new.phone is distinct from old.phone then
    raise exception 'verified phone numbers cannot be edited' using errcode = '42501';
  end if;
  if new.phone is distinct from old.phone then
    new.verified_at := null;
  else
    new.verified_at := old.verified_at;
  end if;
  return new;
end;
$$;

-- 6. Guest orders join the account once the customer's primary number is verified.
create or replace function public.claim_guest_requests()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  primary_phone text;
  n integer;
begin
  if auth.uid() is null then
    return 0;
  end if;
  select phone into primary_phone
    from public.customer_phones
    where customer_id = auth.uid() and is_primary and verified_at is not null;
  if primary_phone is null then
    return 0;
  end if;
  update public.shopping_requests
    set user_id = auth.uid()
    where user_id is null and whatsapp = primary_phone;
  get diagnostics n = row_count;
  return n;
end;
$$;
comment on function public.claim_guest_requests() is
  'Links guest requests whose WhatsApp number equals the caller''s verified primary phone.';
revoke execute on function public.claim_guest_requests() from public, anon;
grant execute on function public.claim_guest_requests() to authenticated;
