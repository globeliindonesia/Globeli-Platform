-- Customer accounts (Google / Facebook login), site contact settings editable in the CMS,
-- and the business rule "meetup is only available with handcarry".

-- 1. New users: no automatic admin anymore --------------------------------------------
-- Customers now sign up with Google / Facebook, so "first user becomes admin" would hand
-- the CMS to whoever signs in first. Every new user is a viewer; admins are promoted by
-- an existing admin (CMS > Pengguna) or once via SQL for the very first admin.
-- Each new user also gets a customer profile, prefilled from the OAuth provider.

create table public.customers (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text check (char_length(full_name) <= 120),
  email text check (char_length(email) <= 200),
  phone text check (char_length(phone) <= 25),
  address text check (char_length(address) <= 1000),
  city text check (char_length(city) <= 120),
  postal_code text check (char_length(postal_code) <= 12),
  country_code char(2) references public.countries (code),
  avatar_url text check (char_length(avatar_url) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.customers is
  'Customer account details (name, email, phone, address). One row per auth user.';

alter table public.customers enable row level security;

create trigger customers_set_updated_at
before update on public.customers
for each row execute function public.set_updated_at();

create policy "Customers can read their own account"
on public.customers for select
to authenticated
using (id = (select auth.uid()));

create policy "Customers can create their own account"
on public.customers for insert
to authenticated
with check (id = (select auth.uid()));

create policy "Customers can update their own account"
on public.customers for update
to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

create policy "Staff can read customers"
on public.customers for select
to authenticated
using ((select private.current_user_role()) in ('admin', 'editor'));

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

revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- 2. Requests: link to the signed-in customer, meetup only with handcarry ---------------

alter table public.shopping_requests
  add column user_id uuid references auth.users (id) on delete set null;

create index shopping_requests_user_id_idx on public.shopping_requests (user_id);

alter table public.shopping_requests
  add constraint shopping_requests_meetup_requires_handcarry
  check (handover_method = 'delivery' or shipping_method = 'handcarry');

drop policy "Visitors can submit new requests" on public.shopping_requests;

create policy "Visitors can submit new requests"
on public.shopping_requests for insert
to anon, authenticated
with check (
  status = 'new'
  and quoted_total_idr is null
  and quote_valid_until is null
  and staff_notes is null
  and (user_id is null or user_id = (select auth.uid()))
);

create policy "Customers can read their own requests"
on public.shopping_requests for select
to authenticated
using (user_id = (select auth.uid()));

-- 3. Site settings (contact + social links), one row ------------------------------------

create table public.site_settings (
  id smallint primary key default 1 check (id = 1),
  contact_email text check (char_length(contact_email) <= 200),
  whatsapp text check (whatsapp ~ '^[0-9]{8,15}$'),
  instagram_url text check (char_length(instagram_url) <= 300),
  tiktok_url text check (char_length(tiktok_url) <= 300),
  facebook_url text check (char_length(facebook_url) <= 300),
  youtube_url text check (char_length(youtube_url) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.site_settings is
  'Single-row website settings: contact email, WhatsApp and social media links.';

alter table public.site_settings enable row level security;

create trigger site_settings_set_updated_at
before update on public.site_settings
for each row execute function public.set_updated_at();

create policy "Anyone can read site settings"
on public.site_settings for select
to anon, authenticated
using (true);

create policy "Admins can update site settings"
on public.site_settings for update
to authenticated
using ((select private.current_user_role()) = 'admin')
with check ((select private.current_user_role()) = 'admin');

insert into public.site_settings (id) values (1);
