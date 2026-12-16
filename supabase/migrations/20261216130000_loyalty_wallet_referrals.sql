-- Applied to Supabase project "Globeli Indonesia Platform" on 2026-12-16.
-- Phase 1 of the purchase system:
--   * quote acceptance (customer can pay part of it with their wallet balance), payment timestamps
--   * loyalty points (1 point per Rp 10.000 of a completed order, configurable) + rewards catalogue + redemptions
--   * wallet ("Saldo Borderlink") ledger: referral bonuses, order payments/refunds, withdrawals
--   * referral codes: inviter AND invitee each get Rp 10.000 when the invitee has a complete profile and a
--     verified phone, and Rp 20.000 each when the invitee completes a first order. The balance can always be
--     used as an order discount; it can be withdrawn only once the account itself has a completed order.
--   * guest orders are also claimed by verified email (not only by verified phone)
-- All money moves through security definer functions; clients only read their own ledger rows.

-- 0. Permission helper (phase 2 replaces the body with per-role permissions) -------------------------------
create or replace function private.staff_can(perm text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case (select private.current_user_role())
    when 'admin' then true
    when 'editor' then perm in ('requests', 'customers.view', 'inbox')
    else false
  end;
$$;
comment on function private.staff_can(text) is
  'True if the signed-in staff member has the given CMS permission (requests, customers.view, inbox, loyalty).';

-- 1. Settings ----------------------------------------------------------------------------------------------
create table public.loyalty_settings (
  id smallint primary key default 1 check (id = 1),
  points_enabled boolean not null default true,
  idr_per_point integer not null default 10000 check (idr_per_point > 0),
  referral_enabled boolean not null default true,
  referral_signup_bonus_idr integer not null default 10000 check (referral_signup_bonus_idr >= 0),
  referral_purchase_bonus_idr integer not null default 20000 check (referral_purchase_bonus_idr >= 0),
  min_withdrawal_idr integer not null default 25000 check (min_withdrawal_idr > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.loyalty_settings is 'Single row: point rate, referral bonuses and minimum withdrawal. Editable in CMS → Loyalty.';
insert into public.loyalty_settings (id) values (1);
create trigger set_updated_at before update on public.loyalty_settings
  for each row execute function public.set_updated_at();
alter table public.loyalty_settings enable row level security;
create policy "Anyone can read loyalty settings" on public.loyalty_settings
  for select to anon, authenticated using (true);
create policy "Loyalty staff update settings" on public.loyalty_settings
  for update to authenticated
  using ((select private.staff_can('loyalty')))
  with check ((select private.staff_can('loyalty')));

-- 2. Customer columns: referral code + the email/provider the account was created with ---------------------
alter table public.customers
  add column referral_code text unique,
  add column signup_email text,
  add column signup_provider text;
comment on column public.customers.referral_code is 'Personal referral code (generated, immutable).';
comment on column public.customers.signup_email is 'Email from Google/Facebook at sign-up (immutable).';
comment on column public.customers.signup_provider is 'OAuth provider used at sign-up: google or facebook.';

create or replace function private.new_referral_code()
returns text
language plpgsql
set search_path = ''
as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code text;
begin
  loop
    code := 'BL';
    for i in 1..6 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.customers where referral_code = code);
  end loop;
  return code;
end;
$$;

create or replace function private.customer_defaults()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.referral_code := private.new_referral_code();
    select u.email, u.raw_app_meta_data ->> 'provider'
      into new.signup_email, new.signup_provider
      from auth.users u where u.id = new.id;
  elsif not private.is_privileged() then
    new.referral_code := old.referral_code;
    new.signup_email := old.signup_email;
    new.signup_provider := old.signup_provider;
  end if;
  return new;
end;
$$;
create trigger customer_defaults before insert or update on public.customers
  for each row execute function private.customer_defaults();

update public.customers c
  set referral_code = private.new_referral_code(),
      signup_email = u.email,
      signup_provider = u.raw_app_meta_data ->> 'provider'
  from auth.users u
  where u.id = c.id and c.referral_code is null;

-- 3. Requests: quote acceptance and payment ---------------------------------------------------------------
alter table public.shopping_requests
  add column wallet_used_idr bigint not null default 0 check (wallet_used_idr >= 0),
  add column paid_amount_idr bigint check (paid_amount_idr >= 0),
  add column accepted_at timestamptz,
  add column paid_at timestamptz,
  add column completed_at timestamptz;
comment on column public.shopping_requests.wallet_used_idr is 'Wallet balance the customer applied when accepting the quote (refunded on cancel).';
comment on column public.shopping_requests.paid_amount_idr is 'Amount received by transfer, entered by staff.';

create or replace function private.guard_request_money()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not private.is_privileged() then
    new.wallet_used_idr := old.wallet_used_idr;
  end if;
  if new.status is distinct from old.status then
    if new.status = 'accepted' and new.accepted_at is null then new.accepted_at := now(); end if;
    if new.status = 'paid' and new.paid_at is null then new.paid_at := now(); end if;
    if new.status = 'completed' and new.completed_at is null then new.completed_at := now(); end if;
  end if;
  return new;
end;
$$;
create trigger guard_money before update on public.shopping_requests
  for each row execute function private.guard_request_money();

-- 4. Ledgers ----------------------------------------------------------------------------------------------
create table public.wallet_entries (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete cascade,
  amount_idr bigint not null check (amount_idr <> 0),
  kind text not null check (kind in (
    'referral_signup', 'referral_purchase', 'order_payment', 'order_refund',
    'withdrawal', 'withdrawal_refund', 'adjustment')),
  request_id uuid references public.shopping_requests (id) on delete set null,
  withdrawal_id uuid,
  referee_id uuid,
  note text check (char_length(note) <= 300),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
comment on table public.wallet_entries is 'Saldo Borderlink ledger (IDR). Balance = sum(amount_idr). Written only by functions.';
create index wallet_entries_customer_idx on public.wallet_entries (customer_id, created_at desc);
alter table public.wallet_entries enable row level security;
create policy "Customers read own wallet" on public.wallet_entries
  for select to authenticated using (customer_id = (select auth.uid()));
create policy "Staff read wallets" on public.wallet_entries
  for select to authenticated
  using ((select private.staff_can('customers.view')) or (select private.staff_can('loyalty')));

create table public.point_entries (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete cascade,
  points integer not null check (points <> 0),
  kind text not null check (kind in ('purchase', 'redemption', 'redemption_refund', 'adjustment')),
  request_id uuid references public.shopping_requests (id) on delete set null,
  redemption_id uuid,
  note text check (char_length(note) <= 300),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
comment on table public.point_entries is 'Loyalty points ledger. Balance = sum(points). Written only by functions.';
create index point_entries_customer_idx on public.point_entries (customer_id, created_at desc);
create unique index point_entries_one_purchase on public.point_entries (request_id) where kind = 'purchase';
alter table public.point_entries enable row level security;
create policy "Customers read own points" on public.point_entries
  for select to authenticated using (customer_id = (select auth.uid()));
create policy "Staff read points" on public.point_entries
  for select to authenticated
  using ((select private.staff_can('customers.view')) or (select private.staff_can('loyalty')));

create or replace function private.wallet_balance(p_customer uuid)
returns bigint
language sql
stable
set search_path = ''
as $$
  select coalesce(sum(amount_idr), 0)::bigint from public.wallet_entries where customer_id = p_customer;
$$;

create or replace function private.point_balance(p_customer uuid)
returns integer
language sql
stable
set search_path = ''
as $$
  select coalesce(sum(points), 0)::integer from public.point_entries where customer_id = p_customer;
$$;

create or replace function private.has_completed_order(p_customer uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from public.shopping_requests where user_id = p_customer and status = 'completed');
$$;

-- 5. Referrals ----------------------------------------------------------------------------------------------
create table public.referrals (
  referee_id uuid primary key references public.customers (id) on delete cascade,
  referrer_id uuid not null references public.customers (id) on delete cascade,
  code text not null,
  signup_bonus_at timestamptz,
  purchase_bonus_at timestamptz,
  created_at timestamptz not null default now(),
  check (referee_id <> referrer_id)
);
comment on table public.referrals is 'Who invited whom. One row per invited customer; bonuses are stamped when paid out.';
create index referrals_referrer_idx on public.referrals (referrer_id);
alter table public.referrals enable row level security;
create policy "Customers read own referrals" on public.referrals
  for select to authenticated
  using (referee_id = (select auth.uid()) or referrer_id = (select auth.uid()));
create policy "Staff read referrals" on public.referrals
  for select to authenticated
  using ((select private.staff_can('customers.view')) or (select private.staff_can('loyalty')));

-- Sign-up bonus: invitee has a complete profile and a verified primary phone that no other rewarded
-- invitee used.
create or replace function private.try_referral_signup(p_referee uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  ref public.referrals;
  s public.loyalty_settings;
  ph text;
begin
  select * into s from public.loyalty_settings where id = 1;
  if not s.referral_enabled then return; end if;
  select * into ref from public.referrals where referee_id = p_referee and signup_bonus_at is null for update;
  if not found then return; end if;
  if not exists (select 1 from public.customers where id = p_referee and profile_completed_at is not null) then
    return;
  end if;
  select phone into ph from public.customer_phones
    where customer_id = p_referee and is_primary and verified_at is not null;
  if ph is null then return; end if;
  if exists (
    select 1 from public.referrals r2
    join public.customer_phones cp on cp.customer_id = r2.referee_id
    where r2.signup_bonus_at is not null and r2.referee_id <> p_referee and cp.phone = ph
  ) then
    return;
  end if;
  update public.referrals set signup_bonus_at = now() where referee_id = p_referee;
  if s.referral_signup_bonus_idr > 0 then
    insert into public.wallet_entries (customer_id, amount_idr, kind, referee_id, note) values
      (p_referee, s.referral_signup_bonus_idr, 'referral_signup', p_referee, 'Bonus daftar dengan kode referral'),
      (ref.referrer_id, s.referral_signup_bonus_idr, 'referral_signup', p_referee, 'Bonus teman daftar dengan kode Anda');
  end if;
end;
$$;

-- First-purchase bonus (also pays the sign-up bonus if it was still pending: a completed order proves
-- the account is real).
create or replace function private.try_referral_purchase(p_referee uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  ref public.referrals;
  s public.loyalty_settings;
begin
  select * into s from public.loyalty_settings where id = 1;
  if not s.referral_enabled then return; end if;
  select * into ref from public.referrals where referee_id = p_referee and purchase_bonus_at is null for update;
  if not found or not private.has_completed_order(p_referee) then return; end if;
  if ref.signup_bonus_at is null then
    update public.referrals set signup_bonus_at = now() where referee_id = p_referee;
    if s.referral_signup_bonus_idr > 0 then
      insert into public.wallet_entries (customer_id, amount_idr, kind, referee_id, note) values
        (p_referee, s.referral_signup_bonus_idr, 'referral_signup', p_referee, 'Bonus daftar dengan kode referral'),
        (ref.referrer_id, s.referral_signup_bonus_idr, 'referral_signup', p_referee, 'Bonus teman daftar dengan kode Anda');
    end if;
  end if;
  update public.referrals set purchase_bonus_at = now() where referee_id = p_referee;
  if s.referral_purchase_bonus_idr > 0 then
    insert into public.wallet_entries (customer_id, amount_idr, kind, referee_id, note) values
      (p_referee, s.referral_purchase_bonus_idr, 'referral_purchase', p_referee, 'Bonus pembelian pertama'),
      (ref.referrer_id, s.referral_purchase_bonus_idr, 'referral_purchase', p_referee, 'Bonus teman belanja pertama kali');
  end if;
end;
$$;

create or replace function private.referral_signup_trigger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'customer_phones' then
    if new.verified_at is not null then perform private.try_referral_signup(new.customer_id); end if;
  elsif new.profile_completed_at is not null then
    perform private.try_referral_signup(new.id);
  end if;
  return null;
end;
$$;
create trigger referral_signup after update of verified_at, is_primary on public.customer_phones
  for each row execute function private.referral_signup_trigger();
create trigger referral_signup after update of profile_completed_at on public.customers
  for each row execute function private.referral_signup_trigger();

create or replace function public.apply_referral_code(p_code text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  me public.customers;
  referrer uuid;
  clean text := upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g'));
begin
  select * into me from public.customers where id = uid;
  if not found then raise exception 'not_customer' using errcode = 'P0001'; end if;
  if not (select referral_enabled from public.loyalty_settings where id = 1) then
    raise exception 'disabled' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.referrals where referee_id = uid) then
    raise exception 'already_referred' using errcode = 'P0001';
  end if;
  if me.created_at < now() - interval '30 days' or private.has_completed_order(uid) then
    raise exception 'not_new' using errcode = 'P0001';
  end if;
  select id into referrer from public.customers where referral_code = clean;
  if referrer is null then raise exception 'invalid_code' using errcode = 'P0001'; end if;
  if referrer = uid then raise exception 'own_code' using errcode = 'P0001'; end if;
  insert into public.referrals (referee_id, referrer_id, code) values (uid, referrer, clean);
  perform private.try_referral_signup(uid);
  return 'ok';
end;
$$;
comment on function public.apply_referral_code(text) is
  'New customer (≤ 30 days, no completed order) enters a friend''s referral code once.';

create or replace function public.my_referrals()
returns table (friend text, joined_at timestamptz, signup_bonus boolean, purchase_bonus boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce(split_part(nullif(trim(c.full_name), ''), ' ', 1), 'Teman') || ' '
      || coalesce(left(nullif(split_part(trim(c.full_name), ' ', 2), ''), 1) || '.', ''),
    r.created_at,
    r.signup_bonus_at is not null,
    r.purchase_bonus_at is not null
  from public.referrals r
  join public.customers c on c.id = r.referee_id
  where r.referrer_id = auth.uid()
  order by r.created_at desc;
$$;
comment on function public.my_referrals() is 'Friends the caller invited (first name + initial only) and bonus status.';

-- 6. Rewards and redemptions -------------------------------------------------------------------------------
create table public.rewards (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 2 and 120),
  description text check (char_length(description) <= 600),
  category text not null default 'voucher' check (category in ('voucher', 'pulsa', 'paket_data', 'lainnya')),
  points_cost integer not null check (points_cost > 0),
  needs_phone boolean not null default false,
  stock integer check (stock >= 0),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.rewards is 'Rewards customers can redeem points for (voucher, pulsa, paket data, ...). Managed in CMS.';
create trigger set_updated_at before update on public.rewards
  for each row execute function public.set_updated_at();
alter table public.rewards enable row level security;
create policy "Anyone can read active rewards" on public.rewards
  for select to anon, authenticated using (is_active);
create policy "Loyalty staff manage rewards" on public.rewards
  for all to authenticated
  using ((select private.staff_can('loyalty')))
  with check ((select private.staff_can('loyalty')));

create table public.reward_redemptions (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete cascade,
  reward_id uuid references public.rewards (id) on delete set null,
  reward_title text not null,
  points integer not null check (points > 0),
  target_phone text,
  status text not null default 'pending' check (status in ('pending', 'fulfilled', 'rejected')),
  staff_note text check (char_length(staff_note) <= 600),
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.reward_redemptions is 'Point redemptions. Staff fulfil (e.g. send pulsa / voucher code in staff_note) or reject (points refunded).';
create index reward_redemptions_customer_idx on public.reward_redemptions (customer_id, created_at desc);
create index reward_redemptions_status_idx on public.reward_redemptions (status, created_at);
create trigger set_updated_at before update on public.reward_redemptions
  for each row execute function public.set_updated_at();
alter table public.reward_redemptions enable row level security;
create policy "Customers read own redemptions" on public.reward_redemptions
  for select to authenticated using (customer_id = (select auth.uid()));
create policy "Staff read redemptions" on public.reward_redemptions
  for select to authenticated
  using ((select private.staff_can('customers.view')) or (select private.staff_can('loyalty')));

create or replace function public.redeem_reward(p_reward_id uuid, p_target_phone text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  rw public.rewards;
  rid uuid;
  phone text := nullif(trim(coalesce(p_target_phone, '')), '');
begin
  if not exists (select 1 from public.customers where id = uid) then
    raise exception 'not_customer' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtext('points:' || uid::text));
  select * into rw from public.rewards where id = p_reward_id and is_active for update;
  if not found then raise exception 'reward_unavailable' using errcode = 'P0001'; end if;
  if rw.stock is not null and rw.stock <= 0 then raise exception 'out_of_stock' using errcode = 'P0001'; end if;
  if rw.needs_phone and (phone is null or phone !~ '^\+[1-9][0-9]{7,14}$') then
    raise exception 'phone_required' using errcode = 'P0001';
  end if;
  if private.point_balance(uid) < rw.points_cost then
    raise exception 'not_enough_points' using errcode = 'P0001';
  end if;
  insert into public.reward_redemptions (customer_id, reward_id, reward_title, points, target_phone)
    values (uid, rw.id, rw.title, rw.points_cost, case when rw.needs_phone then phone end)
    returning id into rid;
  insert into public.point_entries (customer_id, points, kind, redemption_id, note)
    values (uid, -rw.points_cost, 'redemption', rid, 'Tukar: ' || rw.title);
  if rw.stock is not null then
    update public.rewards set stock = stock - 1 where id = rw.id;
  end if;
  return rid;
end;
$$;

create or replace function public.review_redemption(p_id uuid, p_fulfill boolean, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  rd public.reward_redemptions;
begin
  if not private.staff_can('loyalty') then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into rd from public.reward_redemptions where id = p_id and status = 'pending' for update;
  if not found then raise exception 'not_pending' using errcode = 'P0001'; end if;
  update public.reward_redemptions
    set status = case when p_fulfill then 'fulfilled' else 'rejected' end,
        staff_note = left(nullif(trim(coalesce(p_note, '')), ''), 600),
        reviewed_by = auth.uid(), reviewed_at = now()
    where id = p_id;
  if not p_fulfill then
    insert into public.point_entries (customer_id, points, kind, redemption_id, note, created_by)
      values (rd.customer_id, rd.points, 'redemption_refund', rd.id, 'Pengembalian poin: ' || rd.reward_title, auth.uid());
    update public.rewards set stock = stock + 1 where id = rd.reward_id and stock is not null;
  end if;
end;
$$;

-- 7. Withdrawals ---------------------------------------------------------------------------------------------
create table public.withdrawal_requests (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete cascade,
  amount_idr bigint not null check (amount_idr > 0),
  method text not null check (method in ('bank', 'ewallet')),
  provider text not null check (char_length(provider) between 2 and 60),
  account_number text not null check (char_length(account_number) between 5 and 40),
  account_name text not null check (char_length(account_name) between 2 and 120),
  status text not null default 'pending' check (status in ('pending', 'paid', 'rejected')),
  staff_note text check (char_length(staff_note) <= 600),
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.withdrawal_requests is 'Cash-out of wallet balance to a bank or e-wallet. Allowed once the customer has a completed order.';
create index withdrawal_requests_customer_idx on public.withdrawal_requests (customer_id, created_at desc);
create index withdrawal_requests_status_idx on public.withdrawal_requests (status, created_at);
create trigger set_updated_at before update on public.withdrawal_requests
  for each row execute function public.set_updated_at();
alter table public.withdrawal_requests enable row level security;
create policy "Customers read own withdrawals" on public.withdrawal_requests
  for select to authenticated using (customer_id = (select auth.uid()));
create policy "Loyalty staff read withdrawals" on public.withdrawal_requests
  for select to authenticated using ((select private.staff_can('loyalty')));

create or replace function public.request_withdrawal(
  p_amount bigint, p_method text, p_provider text, p_account_number text, p_account_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  wid uuid;
  min_amount integer;
begin
  if not exists (select 1 from public.customers where id = uid) then
    raise exception 'not_customer' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtext('wallet:' || uid::text));
  if not private.has_completed_order(uid) then raise exception 'no_purchase_yet' using errcode = 'P0001'; end if;
  select min_withdrawal_idr into min_amount from public.loyalty_settings where id = 1;
  if p_amount is null or p_amount < min_amount then raise exception 'below_minimum' using errcode = 'P0001'; end if;
  if p_amount > private.wallet_balance(uid) then raise exception 'not_enough_balance' using errcode = 'P0001'; end if;
  if exists (select 1 from public.withdrawal_requests where customer_id = uid and status = 'pending') then
    raise exception 'pending_exists' using errcode = 'P0001';
  end if;
  insert into public.withdrawal_requests (customer_id, amount_idr, method, provider, account_number, account_name)
    values (uid, p_amount, p_method, trim(p_provider), regexp_replace(p_account_number, '\s', '', 'g'), trim(p_account_name))
    returning id into wid;
  insert into public.wallet_entries (customer_id, amount_idr, kind, withdrawal_id, note)
    values (uid, -p_amount, 'withdrawal', wid, 'Pencairan ke ' || trim(p_provider));
  return wid;
end;
$$;

create or replace function public.review_withdrawal(p_id uuid, p_paid boolean, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.withdrawal_requests;
begin
  if not private.staff_can('loyalty') then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into w from public.withdrawal_requests where id = p_id and status = 'pending' for update;
  if not found then raise exception 'not_pending' using errcode = 'P0001'; end if;
  update public.withdrawal_requests
    set status = case when p_paid then 'paid' else 'rejected' end,
        staff_note = left(nullif(trim(coalesce(p_note, '')), ''), 600),
        reviewed_by = auth.uid(), reviewed_at = now()
    where id = p_id;
  if not p_paid then
    insert into public.wallet_entries (customer_id, amount_idr, kind, withdrawal_id, note, created_by)
      values (w.customer_id, w.amount_idr, 'withdrawal_refund', w.id, 'Pencairan ditolak, saldo dikembalikan', auth.uid());
  end if;
end;
$$;

-- 8. Quote acceptance (customer) and order side effects -----------------------------------------------------
create or replace function public.accept_quote(p_request_id uuid, p_use_wallet bigint default 0)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  r public.shopping_requests;
  use_amount bigint;
begin
  perform pg_advisory_xact_lock(hashtext('wallet:' || uid::text));
  select * into r from public.shopping_requests where id = p_request_id and user_id = uid for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if r.status <> 'quoted' or r.quoted_total_idr is null then raise exception 'not_quoted' using errcode = 'P0001'; end if;
  if r.quote_valid_until is not null and r.quote_valid_until < now() then
    raise exception 'quote_expired' using errcode = 'P0001';
  end if;
  use_amount := least(greatest(coalesce(p_use_wallet, 0), 0), private.wallet_balance(uid), r.quoted_total_idr);
  update public.shopping_requests
    set status = 'accepted', wallet_used_idr = use_amount
    where id = r.id;
  if use_amount > 0 then
    insert into public.wallet_entries (customer_id, amount_idr, kind, request_id, note)
      values (uid, -use_amount, 'order_payment', r.id, 'Dipakai untuk pesanan ' || r.code);
  end if;
  return r.quoted_total_idr - use_amount;
end;
$$;
comment on function public.accept_quote(uuid, bigint) is
  'Customer accepts a quote, optionally paying part of it with wallet balance. Returns the amount left to transfer.';

create or replace function public.decline_quote(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.shopping_requests set status = 'cancelled'
    where id = p_request_id and user_id = auth.uid() and status = 'quoted';
  if not found then raise exception 'not_quoted' using errcode = 'P0001'; end if;
end;
$$;

-- Points for a completed order (once per order), then the referral first-purchase bonus.
create or replace function private.award_purchase(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.shopping_requests;
  s public.loyalty_settings;
  pts integer;
begin
  select * into r from public.shopping_requests where id = p_request_id;
  if r.user_id is null or r.status <> 'completed' then return; end if;
  select * into s from public.loyalty_settings where id = 1;
  pts := floor(coalesce(r.quoted_total_idr, r.paid_amount_idr, 0)::numeric / s.idr_per_point)::integer;
  if s.points_enabled and pts > 0 then
    insert into public.point_entries (customer_id, points, kind, request_id, note)
      values (r.user_id, pts, 'purchase', r.id, 'Pesanan ' || r.code)
      on conflict (request_id) where kind = 'purchase' do nothing;
  end if;
  perform private.try_referral_purchase(r.user_id);
end;
$$;

create or replace function private.after_request_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status in ('cancelled', 'rejected') and new.wallet_used_idr > 0 and new.user_id is not null then
    insert into public.wallet_entries (customer_id, amount_idr, kind, request_id, note)
      values (new.user_id, new.wallet_used_idr, 'order_refund', new.id, 'Pesanan ' || new.code || ' dibatalkan, saldo dikembalikan');
    update public.shopping_requests set wallet_used_idr = 0 where id = new.id;
  end if;
  if new.status = 'completed' and new.user_id is not null then
    perform private.award_purchase(new.id);
  end if;
  return null;
end;
$$;
create trigger after_status_change after update of status, user_id on public.shopping_requests
  for each row execute function private.after_request_update();

-- 9. Manual adjustments (CMS) -----------------------------------------------------------------------------------
create or replace function public.adjust_wallet(p_customer uuid, p_amount bigint, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.staff_can('loyalty') then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_amount is null or p_amount = 0 or char_length(trim(coalesce(p_note, ''))) < 3 then
    raise exception 'invalid' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtext('wallet:' || p_customer::text));
  if private.wallet_balance(p_customer) + p_amount < 0 then raise exception 'negative_balance' using errcode = 'P0001'; end if;
  insert into public.wallet_entries (customer_id, amount_idr, kind, note, created_by)
    values (p_customer, p_amount, 'adjustment', left(trim(p_note), 300), auth.uid());
end;
$$;

create or replace function public.adjust_points(p_customer uuid, p_points integer, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.staff_can('loyalty') then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_points is null or p_points = 0 or char_length(trim(coalesce(p_note, ''))) < 3 then
    raise exception 'invalid' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtext('points:' || p_customer::text));
  if private.point_balance(p_customer) + p_points < 0 then raise exception 'negative_balance' using errcode = 'P0001'; end if;
  insert into public.point_entries (customer_id, points, kind, note, created_by)
    values (p_customer, p_points, 'adjustment', left(trim(p_note), 300), auth.uid());
end;
$$;

-- 10. Summary for the account page ----------------------------------------------------------------------------
create or replace function public.my_loyalty()
returns table (points integer, wallet_idr bigint, cashable_idr bigint, has_completed_order boolean, referral_code text)
language sql
stable
security definer
set search_path = ''
as $$
  select
    private.point_balance(c.id),
    private.wallet_balance(c.id),
    case when private.has_completed_order(c.id) then private.wallet_balance(c.id) else 0 end,
    private.has_completed_order(c.id),
    c.referral_code
  from public.customers c
  where c.id = auth.uid();
$$;

-- 11. Guest orders are also claimed by verified email -------------------------------------------------------------
create or replace function public.claim_guest_requests()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  primary_phone text;
  verified_email text;
  n integer;
begin
  if auth.uid() is null then
    return 0;
  end if;
  select phone into primary_phone
    from public.customer_phones
    where customer_id = auth.uid() and is_primary and verified_at is not null;
  select lower(email) into verified_email
    from public.customers
    where id = auth.uid() and email_verified_at is not null and email is not null;
  if primary_phone is null and verified_email is null then
    return 0;
  end if;
  update public.shopping_requests
    set user_id = auth.uid()
    where user_id is null
      and ((primary_phone is not null and whatsapp = primary_phone)
        or (verified_email is not null and lower(email) = verified_email));
  get diagnostics n = row_count;
  return n;
end;
$$;
comment on function public.claim_guest_requests() is
  'Links guest requests whose WhatsApp equals the caller''s verified primary phone or whose email equals the caller''s verified email.';

-- 12. Function privileges ------------------------------------------------------------------------------------------
revoke execute on function
  public.apply_referral_code(text), public.my_referrals(), public.redeem_reward(uuid, text),
  public.review_redemption(uuid, boolean, text), public.request_withdrawal(bigint, text, text, text, text),
  public.review_withdrawal(uuid, boolean, text), public.accept_quote(uuid, bigint), public.decline_quote(uuid),
  public.adjust_wallet(uuid, bigint, text), public.adjust_points(uuid, integer, text), public.my_loyalty(),
  public.claim_guest_requests()
  from public, anon;
grant execute on function
  public.apply_referral_code(text), public.my_referrals(), public.redeem_reward(uuid, text),
  public.review_redemption(uuid, boolean, text), public.request_withdrawal(bigint, text, text, text, text),
  public.review_withdrawal(uuid, boolean, text), public.accept_quote(uuid, bigint), public.decline_quote(uuid),
  public.adjust_wallet(uuid, bigint, text), public.adjust_points(uuid, integer, text), public.my_loyalty(),
  public.claim_guest_requests()
  to authenticated;

-- Starter rewards (edit or deactivate in CMS → Loyalty → Hadiah).
insert into public.rewards (title, description, category, points_cost, needs_phone, sort_order) values
  ('Voucher belanja Rp25.000', 'Potongan Rp25.000 untuk pesanan berikutnya. Kode dikirim tim kami.', 'voucher', 250, false, 10),
  ('Pulsa Rp25.000', 'Pulsa semua operator Indonesia, dikirim ke nomor yang Anda isi.', 'pulsa', 280, true, 20),
  ('Paket data 5 GB', 'Paket data semua operator Indonesia, dikirim ke nomor yang Anda isi.', 'paket_data', 350, true, 30);
