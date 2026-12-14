-- Applied to Supabase project "Globeli Indonesia Platform" on 2026-12-14.
-- Countries served by Borderlink and the public "Titip Beli" (personal shopper) request form.

-- 1. Countries ---------------------------------------------------------------
-- Routes are data, not code: to open a new market, set is_active = true.

create table public.countries (
  code char(2) primary key check (code ~ '^[A-Z]{2}$'),
  name text not null,
  currency char(3) not null,
  is_active boolean not null default false,
  sort_order smallint not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.countries is
  'Countries Borderlink ships between. Indonesia (ID) is always one side of a route. is_active = open for orders.';

alter table public.countries enable row level security;

create trigger countries_set_updated_at
before update on public.countries
for each row execute function public.set_updated_at();

create policy "Anyone can read countries"
on public.countries for select
to anon, authenticated
using (true);

create policy "Admins can insert countries"
on public.countries for insert
to authenticated
with check ((select private.current_user_role()) = 'admin');

create policy "Admins can update countries"
on public.countries for update
to authenticated
using ((select private.current_user_role()) = 'admin')
with check ((select private.current_user_role()) = 'admin');

insert into public.countries (code, name, currency, is_active, sort_order) values
  ('ID', 'Indonesia',      'IDR', true,  0),
  ('TW', 'Taiwan',         'TWD', true,  10),
  ('SG', 'Singapura',      'SGD', true,  20),
  ('JP', 'Jepang',         'JPY', false, 30),
  ('KR', 'Korea Selatan',  'KRW', false, 40),
  ('HK', 'Hong Kong',      'HKD', false, 50),
  ('MY', 'Malaysia',       'MYR', false, 60),
  ('TH', 'Thailand',       'THB', false, 70),
  ('CN', 'China',          'CNY', false, 80),
  ('SA', 'Arab Saudi',     'SAR', false, 90),
  ('AU', 'Australia',      'AUD', false, 100),
  ('NZ', 'Selandia Baru',  'NZD', false, 110),
  ('US', 'Amerika Serikat','USD', false, 120),
  ('GB', 'Inggris',        'GBP', false, 130),
  ('CA', 'Kanada',         'CAD', false, 140);

-- 2. Shopping requests ("Titip Beli") ----------------------------------------

create type public.request_status as enum (
  'new',          -- submitted by the customer
  'quoted',       -- all-in price sent
  'accepted',     -- customer accepted the quote
  'paid',         -- full payment received
  'purchased',    -- item bought
  'in_transit',   -- on the way (forwarder or handcarry)
  'arrived',      -- arrived in destination country
  'completed',    -- handed over
  'cancelled',
  'rejected'
);

create type public.shipping_method as enum ('forwarder', 'handcarry');
create type public.handover_method as enum ('delivery', 'meetup');

create table public.shopping_requests (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^BL-[A-Z0-9]{6}$'),
  status public.request_status not null default 'new',

  full_name text not null check (char_length(full_name) between 2 and 120),
  whatsapp text not null check (char_length(whatsapp) between 6 and 25),
  email text check (email is null or char_length(email) <= 200),
  domicile_city text not null check (char_length(domicile_city) between 2 and 120),

  origin_country char(2) not null references public.countries (code),
  destination_country char(2) not null references public.countries (code),

  -- [{ name, url, description, quantity, budget }]
  items jsonb not null check (
    jsonb_typeof(items) = 'array'
    and jsonb_array_length(items) between 1 and 20
  ),

  shipping_method public.shipping_method not null,
  handover_method public.handover_method not null,
  delivery_address text check (delivery_address is null or char_length(delivery_address) <= 1000),
  meetup_location text check (meetup_location is null or char_length(meetup_location) <= 300),
  notes text check (notes is null or char_length(notes) <= 2000),
  agreed_terms boolean not null check (agreed_terms),

  -- Filled in by staff when sending the all-in quote.
  quoted_total_idr bigint check (quoted_total_idr is null or quoted_total_idr >= 0),
  quote_valid_until timestamptz,
  staff_notes text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint shopping_requests_route_has_indonesia check (
    origin_country <> destination_country
    and 'ID' in (origin_country, destination_country)
  ),
  constraint shopping_requests_handover_details check (
    (handover_method = 'delivery' and delivery_address is not null)
    or (handover_method = 'meetup' and meetup_location is not null)
  )
);

comment on table public.shopping_requests is
  'Titip Beli requests from the public website. Customers can only insert; staff read and process them.';

create index shopping_requests_status_created_idx
  on public.shopping_requests (status, created_at desc);

alter table public.shopping_requests enable row level security;

create trigger shopping_requests_set_updated_at
before update on public.shopping_requests
for each row execute function public.set_updated_at();

-- Visitors can submit a request, but only as a fresh one without staff fields.
-- They cannot read requests back (no select policy for anon).
create policy "Visitors can submit new requests"
on public.shopping_requests for insert
to anon, authenticated
with check (
  status = 'new'
  and quoted_total_idr is null
  and quote_valid_until is null
  and staff_notes is null
);

create policy "Staff can read requests"
on public.shopping_requests for select
to authenticated
using ((select private.current_user_role()) in ('admin', 'editor'));

create policy "Staff can update requests"
on public.shopping_requests for update
to authenticated
using ((select private.current_user_role()) in ('admin', 'editor'))
with check ((select private.current_user_role()) in ('admin', 'editor'));

create policy "Admins can delete requests"
on public.shopping_requests for delete
to authenticated
using ((select private.current_user_role()) = 'admin');
