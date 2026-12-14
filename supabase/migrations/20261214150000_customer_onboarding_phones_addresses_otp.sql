-- Customer onboarding: multiple phones (max 2) and addresses (max 5), bio,
-- and email / phone verification by one-time code.
--
-- The single phone/address columns on public.customers move to their own tables.
-- public.customers had 0 rows when this ran, so dropping the columns loses no data.

-- 1. customers: drop single phone/address, add bio + verification + onboarding state
alter table public.customers
  drop column phone,
  drop column address,
  drop column address_line2,
  drop column district,
  drop column city,
  drop column province,
  drop column postal_code,
  drop column country_code,
  add column bio text check (bio is null or char_length(bio) <= 160),
  add column email_verified_at timestamptz,
  add column profile_completed_at timestamptz;

comment on column public.customers.bio is 'Short public bio, max 160 characters.';
comment on column public.customers.email_verified_at is 'Set only by the server (service role) after a correct email code. Reset when email changes.';
comment on column public.customers.profile_completed_at is 'Set when the customer finishes onboarding (/akun/lengkapi).';

-- 2. Phones
create table public.customer_phones (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete cascade,
  phone text not null check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  is_primary boolean not null default false,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (customer_id, phone)
);
comment on table public.customer_phones is 'Customer phone numbers in E.164 (max 2 per customer). verified_at is set only by the server.';
comment on column public.customer_phones.verified_at is 'Set only by the server (service role) after a correct SMS/WhatsApp code. Reset when the number changes.';
create unique index customer_phones_one_primary on public.customer_phones (customer_id) where is_primary;
create index customer_phones_customer_id_idx on public.customer_phones (customer_id);

-- 3. Addresses
create table public.customer_addresses (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete cascade,
  label text not null check (char_length(label) between 1 and 40),
  recipient_name text not null check (char_length(recipient_name) between 2 and 120),
  country_code char(2) not null references public.countries (code),
  address text not null check (char_length(address) between 5 and 300),
  address_line2 text check (address_line2 is null or char_length(address_line2) <= 200),
  district text check (district is null or char_length(district) <= 120),
  city text check (city is null or char_length(city) <= 120),
  province text check (province is null or char_length(province) <= 120),
  postal_code text not null check (postal_code ~ '^[0-9]{3,6}$'),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.customer_addresses is 'Customer delivery addresses (max 5, ID/SG/TW/AU). The customer picks one per request.';
create unique index customer_addresses_one_default on public.customer_addresses (customer_id) where is_default;
create index customer_addresses_customer_id_idx on public.customer_addresses (customer_id);

create trigger set_updated_at before update on public.customer_phones
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.customer_addresses
  for each row execute function public.set_updated_at();

-- 4. Limits (max 2 phones, max 5 addresses)
create or replace function private.enforce_customer_limits()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  max_rows int := case tg_table_name when 'customer_phones' then 2 else 5 end;
  n int;
begin
  -- Serialise concurrent inserts for the same customer.
  perform pg_advisory_xact_lock(hashtext(tg_table_name || new.customer_id::text));
  execute format('select count(*) from public.%I where customer_id = $1', tg_table_name)
    into n using new.customer_id;
  if n >= max_rows then
    raise exception 'limit of % rows reached', max_rows using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger enforce_limit before insert on public.customer_phones
  for each row execute function private.enforce_customer_limits();
create trigger enforce_limit before insert on public.customer_addresses
  for each row execute function private.enforce_customer_limits();

-- 5. Verification timestamps can only be set by the server (service role).
--    Customers keep RLS update rights on their rows, but these columns are guarded.
create or replace function private.is_privileged()
returns boolean
language sql
stable
set search_path = ''
as $$
  select current_user in ('service_role', 'postgres', 'supabase_admin');
$$;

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
  elsif new.email is distinct from old.email then
    new.email_verified_at := null;
  else
    new.email_verified_at := old.email_verified_at;
  end if;
  return new;
end;
$$;

create trigger guard_verification before insert or update on public.customers
  for each row execute function private.guard_customer_verification();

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
  elsif new.phone is distinct from old.phone then
    new.verified_at := null;
  else
    new.verified_at := old.verified_at;
  end if;
  return new;
end;
$$;

create trigger guard_verification before insert or update on public.customer_phones
  for each row execute function private.guard_phone_verification();

-- 6. RLS
alter table public.customer_phones enable row level security;
alter table public.customer_addresses enable row level security;

create policy "Customers manage their own phones" on public.customer_phones
  for all to authenticated
  using (customer_id = (select auth.uid()))
  with check (customer_id = (select auth.uid()));
create policy "Staff can read customer phones" on public.customer_phones
  for select to authenticated
  using ((select private.current_user_role()) in ('admin', 'editor'));

create policy "Customers manage their own addresses" on public.customer_addresses
  for all to authenticated
  using (customer_id = (select auth.uid()))
  with check (customer_id = (select auth.uid()));
create policy "Staff can read customer addresses" on public.customer_addresses
  for select to authenticated
  using ((select private.current_user_role()) in ('admin', 'editor'));

-- 7. One-time codes. Only the server (service role) touches this table:
--    RLS is on and there are no policies, so anon/authenticated see nothing.
create table public.verification_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  channel text not null check (channel in ('email', 'phone')),
  target text not null check (char_length(target) <= 200),
  code_hash text,
  attempts smallint not null default 0,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);
comment on table public.verification_codes is 'Email/phone one-time codes (hashed). Server-only: RLS on, no policies. code_hash is null when the provider (Twilio Verify) holds the code.';
create index verification_codes_lookup on public.verification_codes (user_id, channel, target, created_at desc);
alter table public.verification_codes enable row level security;

-- 8. Signup trigger: no phone/address columns anymore (unchanged otherwise).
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
begin
  insert into public.profiles (id, email, full_name, role)
  values (new.id, new.email, display_name, 'viewer');

  insert into public.customers (id, full_name, email, avatar_url)
  values (
    new.id,
    display_name,
    left(new.email, 200),
    left(coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture'), 1000)
  )
  on conflict (id) do nothing;

  return new;
end;
$$;
