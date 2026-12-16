-- Applied to Supabase project "Globeli Indonesia Platform" on 2026-12-16.
-- Loyalty v2 (owner's rules, 2026-12-16). Replaces the phase 1 referral money bonuses with points:
--   * 1 point = Rp 1.000 (point_value_idr). Points are always usable as an order discount (no cap) and can be
--     converted into Saldo Borderlink from 200 points (min_points_to_convert).
--   * Sign-up: 10 points once the profile is complete (no phone verification required).
--   * Referral: a friend signs up with a code (no bonus at sign-up besides their own 10 points); when that friend's
--     first order is completed, the inviter gets 50 points (no minimum order).
--   * Purchases: 1 point per full Rp 50.000 actually paid (quote total minus the points discount).
--   * Saldo Borderlink (IDR): top up by manual transfer (staff confirm in CMS), pay orders, withdraw to a bank /
--     e-wallet (no "must have bought first" rule any more).
--   * The rewards catalogue is retired: its functions are dropped; the tables stay (unused) until the owner confirms.
-- No customer data existed when this ran (0 customers, 0 ledger rows), so the obsolete referral IDR settings are dropped.

-- 1. Settings ------------------------------------------------------------------------------------------------
alter table public.loyalty_settings
  drop column referral_signup_bonus_idr,
  drop column referral_purchase_bonus_idr,
  add column point_value_idr integer not null default 1000 check (point_value_idr between 1 and 1000000),
  add column signup_bonus_points integer not null default 10 check (signup_bonus_points between 0 and 100000),
  add column referral_purchase_bonus_points integer not null default 50
    check (referral_purchase_bonus_points between 0 and 100000),
  add column min_points_to_convert integer not null default 200 check (min_points_to_convert between 1 and 1000000),
  add column topup_min_idr bigint not null default 10000 check (topup_min_idr > 0),
  add column topup_max_idr bigint not null default 10000000 check (topup_max_idr > 0);
alter table public.loyalty_settings alter column idr_per_point set default 50000;
update public.loyalty_settings set idr_per_point = 50000 where id = 1;
alter table public.loyalty_settings add constraint loyalty_settings_topup_range check (topup_max_idr >= topup_min_idr);
comment on column public.loyalty_settings.idr_per_point is 'Purchase points: 1 point per this many IDR paid (default 50.000).';
comment on column public.loyalty_settings.point_value_idr is 'Value of 1 point as discount or when converted to saldo (default Rp 1.000).';
comment on column public.loyalty_settings.min_points_to_convert is 'Minimum points per conversion into Saldo Borderlink.';
comment on table public.loyalty_settings is
  'Single row: point earning and value, sign-up and referral points, conversion minimum, top-up limits, minimum withdrawal. CMS → Loyalty.';

-- 2. Ledgers -------------------------------------------------------------------------------------------------
alter table public.point_entries drop constraint point_entries_kind_check;
alter table public.point_entries add constraint point_entries_kind_check check (kind in (
  'purchase', 'signup_bonus', 'referral_purchase', 'order_discount', 'order_refund', 'conversion', 'adjustment',
  'redemption', 'redemption_refund'));
alter table public.point_entries add column referee_id uuid references public.customers (id) on delete set null;
create unique index point_entries_one_signup on public.point_entries (customer_id) where kind = 'signup_bonus';
create unique index point_entries_one_referral on public.point_entries (referee_id) where kind = 'referral_purchase';

create table public.wallet_topups (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  customer_id uuid not null references public.customers (id) on delete cascade,
  amount_idr bigint not null check (amount_idr > 0),
  confirmed_amount_idr bigint check (confirmed_amount_idr > 0),
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'rejected', 'cancelled')),
  staff_note text check (char_length(staff_note) <= 600),
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.wallet_topups is
  'Saldo top-ups by manual transfer: customer requests (code goes in the transfer note), staff confirm in CMS → Loyalty.';
create index wallet_topups_customer_idx on public.wallet_topups (customer_id, created_at desc);
create index wallet_topups_status_idx on public.wallet_topups (status, created_at);
create trigger set_updated_at before update on public.wallet_topups
  for each row execute function public.set_updated_at();
alter table public.wallet_topups enable row level security;
create policy "Customers read own top-ups" on public.wallet_topups
  for select to authenticated using (customer_id = (select auth.uid()));
create policy "Staff read top-ups" on public.wallet_topups
  for select to authenticated
  using ((select private.staff_can('customers.view')) or (select private.staff_can('loyalty')));

alter table public.wallet_entries drop constraint wallet_entries_kind_check;
alter table public.wallet_entries add constraint wallet_entries_kind_check check (kind in (
  'topup', 'points_conversion', 'order_payment', 'order_refund', 'withdrawal', 'withdrawal_refund', 'adjustment',
  'referral_signup', 'referral_purchase'));
alter table public.wallet_entries add column topup_id uuid references public.wallet_topups (id) on delete set null;
create unique index wallet_entries_one_topup on public.wallet_entries (topup_id) where kind = 'topup';

-- 3. Requests: points used as discount ----------------------------------------------------------------------
alter table public.shopping_requests
  add column points_used integer not null default 0 check (points_used >= 0),
  add column points_discount_idr bigint not null default 0 check (points_discount_idr >= 0);
comment on column public.shopping_requests.points_used is 'Points the customer redeemed as a discount when accepting the quote (refunded on cancel).';
comment on column public.shopping_requests.points_discount_idr is 'IDR value of points_used at acceptance.';

create or replace function private.guard_request_money()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not private.is_privileged() then
    new.wallet_used_idr := old.wallet_used_idr;
    new.points_used := old.points_used;
    new.points_discount_idr := old.points_discount_idr;
  end if;
  if new.status is distinct from old.status then
    if new.status = 'accepted' and new.accepted_at is null then new.accepted_at := now(); end if;
    if new.status = 'paid' and new.paid_at is null then new.paid_at := now(); end if;
    if new.status = 'completed' and new.completed_at is null then new.completed_at := now(); end if;
  end if;
  return new;
end;
$$;

-- 4. Sign-up bonus (profile completed) -------------------------------------------------------------------------
drop trigger referral_signup on public.customers;
drop trigger referral_signup on public.customer_phones;
drop function private.referral_signup_trigger();
drop function private.try_referral_signup(uuid);

create or replace function private.award_signup_bonus()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.loyalty_settings;
begin
  if new.profile_completed_at is null or old.profile_completed_at is not null then return null; end if;
  select * into s from public.loyalty_settings where id = 1;
  if s.points_enabled and s.signup_bonus_points > 0 then
    insert into public.point_entries (customer_id, points, kind, note)
      values (new.id, s.signup_bonus_points, 'signup_bonus', 'Bonus daftar akun')
      on conflict (customer_id) where kind = 'signup_bonus' do nothing;
  end if;
  return null;
end;
$$;
create trigger signup_bonus after update of profile_completed_at on public.customers
  for each row execute function private.award_signup_bonus();

-- 5. Referral: inviter gets points when the friend's first order is completed --------------------------------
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
  update public.referrals set purchase_bonus_at = now() where referee_id = p_referee;
  if s.referral_purchase_bonus_points > 0 then
    insert into public.point_entries (customer_id, points, kind, referee_id, note)
      values (ref.referrer_id, s.referral_purchase_bonus_points, 'referral_purchase', p_referee, 'Teman yang Anda ajak belanja pertama kali')
      on conflict (referee_id) where kind = 'referral_purchase' do nothing;
  end if;
end;
$$;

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
  return 'ok';
end;
$$;
comment on function public.apply_referral_code(text) is
  'New customer (≤ 30 days, no completed order) enters a friend''s referral code once. The inviter earns points on the friend''s first completed order.';

drop function public.my_referrals();
create function public.my_referrals()
returns table (friend text, joined_at timestamptz, purchased boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce(split_part(nullif(trim(c.full_name), ''), ' ', 1), 'Teman') || ' '
      || coalesce(left(nullif(split_part(trim(c.full_name), ' ', 2), ''), 1) || '.', ''),
    r.created_at,
    r.purchase_bonus_at is not null
  from public.referrals r
  join public.customers c on c.id = r.referee_id
  where r.referrer_id = auth.uid()
  order by r.created_at desc;
$$;
comment on function public.my_referrals() is 'Friends the caller invited (first name + initial only) and whether their first order earned the bonus.';

-- 6. Purchases: points on the amount paid (after the points discount) -------------------------------------------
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
  pts := floor(greatest(coalesce(r.quoted_total_idr, r.paid_amount_idr, 0) - r.points_discount_idr, 0)::numeric
    / s.idr_per_point)::integer;
  if s.points_enabled and pts > 0 then
    insert into public.point_entries (customer_id, points, kind, request_id, note)
      values (r.user_id, pts, 'purchase', r.id, 'Pesanan ' || r.code)
      on conflict (request_id) where kind = 'purchase' do nothing;
  end if;
  perform private.try_referral_purchase(r.user_id);
end;
$$;

-- Cancel / reject: give back the saldo and the points used on the order.
create or replace function private.after_request_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status in ('cancelled', 'rejected') and new.user_id is not null
     and (new.wallet_used_idr > 0 or new.points_used > 0) then
    if new.wallet_used_idr > 0 then
      insert into public.wallet_entries (customer_id, amount_idr, kind, request_id, note)
        values (new.user_id, new.wallet_used_idr, 'order_refund', new.id, 'Pesanan ' || new.code || ' dibatalkan, saldo dikembalikan');
    end if;
    if new.points_used > 0 then
      insert into public.point_entries (customer_id, points, kind, request_id, note)
        values (new.user_id, new.points_used, 'order_refund', new.id, 'Pesanan ' || new.code || ' dibatalkan, poin dikembalikan');
    end if;
    update public.shopping_requests set wallet_used_idr = 0, points_used = 0, points_discount_idr = 0 where id = new.id;
  end if;
  if new.status = 'completed' and new.user_id is not null then
    perform private.award_purchase(new.id);
  end if;
  return null;
end;
$$;

-- 7. Quote acceptance with points and saldo -----------------------------------------------------------------------
drop function public.accept_quote(uuid, bigint);
create function public.accept_quote(p_request_id uuid, p_use_wallet bigint default 0, p_use_points integer default 0)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  r public.shopping_requests;
  value integer;
  pts integer;
  discount bigint;
  wallet bigint;
  remaining bigint;
begin
  perform pg_advisory_xact_lock(hashtext('wallet:' || uid::text));
  perform pg_advisory_xact_lock(hashtext('points:' || uid::text));
  select * into r from public.shopping_requests where id = p_request_id and user_id = uid for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if r.status <> 'quoted' or r.quoted_total_idr is null then raise exception 'not_quoted' using errcode = 'P0001'; end if;
  if r.quote_valid_until is not null and r.quote_valid_until < now() then
    raise exception 'quote_expired' using errcode = 'P0001';
  end if;
  select point_value_idr into value from public.loyalty_settings where id = 1;
  -- Whole points only, never more than the total.
  pts := greatest(least(coalesce(p_use_points, 0), private.point_balance(uid),
    floor(r.quoted_total_idr::numeric / value)::integer), 0);
  discount := pts::bigint * value;
  wallet := greatest(least(coalesce(p_use_wallet, 0), private.wallet_balance(uid), r.quoted_total_idr - discount), 0);
  remaining := r.quoted_total_idr - discount - wallet;

  update public.shopping_requests
    set status = case when remaining = 0 then 'paid'::public.request_status else 'accepted'::public.request_status end,
        accepted_at = now(),
        paid_amount_idr = case when remaining = 0 then 0 else paid_amount_idr end,
        wallet_used_idr = wallet,
        points_used = pts,
        points_discount_idr = discount
    where id = r.id;
  if pts > 0 then
    insert into public.point_entries (customer_id, points, kind, request_id, note)
      values (uid, -pts, 'order_discount', r.id, 'Potongan pesanan ' || r.code);
  end if;
  if wallet > 0 then
    insert into public.wallet_entries (customer_id, amount_idr, kind, request_id, note)
      values (uid, -wallet, 'order_payment', r.id, 'Dipakai untuk pesanan ' || r.code);
  end if;
  return remaining;
end;
$$;
comment on function public.accept_quote(uuid, bigint, integer) is
  'Customer accepts a quote, optionally using points (discount) and saldo. Fully covered = status paid. Returns the amount left to transfer.';

-- 8. Points → saldo -------------------------------------------------------------------------------------------------
create or replace function public.convert_points(p_points integer)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  s public.loyalty_settings;
  amount bigint;
begin
  if not exists (select 1 from public.customers where id = uid) then
    raise exception 'not_customer' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtext('wallet:' || uid::text));
  perform pg_advisory_xact_lock(hashtext('points:' || uid::text));
  select * into s from public.loyalty_settings where id = 1;
  if p_points is null or p_points < s.min_points_to_convert then raise exception 'below_minimum_points' using errcode = 'P0001'; end if;
  if p_points > private.point_balance(uid) then raise exception 'not_enough_points' using errcode = 'P0001'; end if;
  amount := p_points::bigint * s.point_value_idr;
  insert into public.point_entries (customer_id, points, kind, note)
    values (uid, -p_points, 'conversion', 'Ditukar ke saldo');
  insert into public.wallet_entries (customer_id, amount_idr, kind, note)
    values (uid, amount, 'points_conversion', p_points || ' poin ditukar');
  return amount;
end;
$$;
comment on function public.convert_points(integer) is 'Customer converts points into Saldo Borderlink (min_points_to_convert, point_value_idr each).';

-- 9. Top-ups ---------------------------------------------------------------------------------------------------------
create or replace function private.new_topup_code()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  candidate text;
begin
  loop
    candidate := 'TU';
    for i in 1..6 loop
      candidate := candidate || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.wallet_topups t where t.code = candidate);
  end loop;
  return candidate;
end;
$$;

create or replace function public.request_topup(p_amount bigint)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  s public.loyalty_settings;
  c text;
begin
  if not exists (select 1 from public.customers where id = uid) then
    raise exception 'not_customer' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtext('wallet:' || uid::text));
  select * into s from public.loyalty_settings where id = 1;
  if p_amount is null or p_amount < s.topup_min_idr or p_amount > s.topup_max_idr then
    raise exception 'topup_out_of_range' using errcode = 'P0001';
  end if;
  if (select count(*) from public.wallet_topups where customer_id = uid and status = 'pending') >= 3 then
    raise exception 'too_many_pending' using errcode = 'P0001';
  end if;
  c := private.new_topup_code();
  insert into public.wallet_topups (code, customer_id, amount_idr) values (c, uid, p_amount);
  return c;
end;
$$;
comment on function public.request_topup(bigint) is 'Customer asks to top up saldo; returns the code to put in the transfer note.';

create or replace function public.cancel_topup(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.wallet_topups set status = 'cancelled'
    where id = p_id and customer_id = auth.uid() and status = 'pending';
  if not found then raise exception 'not_pending' using errcode = 'P0001'; end if;
end;
$$;

create or replace function public.review_topup(p_id uuid, p_confirm boolean, p_amount bigint default null, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.wallet_topups;
  amount bigint;
begin
  if not private.staff_can('loyalty') then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into t from public.wallet_topups where id = p_id and status = 'pending' for update;
  if not found then raise exception 'not_pending' using errcode = 'P0001'; end if;
  amount := coalesce(p_amount, t.amount_idr);
  if p_confirm and (amount <= 0 or amount > 1000000000) then raise exception 'invalid' using errcode = 'P0001'; end if;
  update public.wallet_topups
    set status = case when p_confirm then 'confirmed' else 'rejected' end,
        confirmed_amount_idr = case when p_confirm then amount end,
        staff_note = left(nullif(trim(coalesce(p_note, '')), ''), 600),
        reviewed_by = auth.uid(), reviewed_at = now()
    where id = p_id;
  if p_confirm then
    insert into public.wallet_entries (customer_id, amount_idr, kind, topup_id, note, created_by)
      values (t.customer_id, amount, 'topup', t.id, 'Top up ' || t.code, auth.uid());
  end if;
end;
$$;
comment on function public.review_topup(uuid, boolean, bigint, text) is
  'CMS: confirm (with the amount actually received) or reject a pending top-up.';

-- 10. Withdrawals: no purchase requirement any more ------------------------------------------------------------------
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
comment on table public.withdrawal_requests is 'Cash-out of saldo to a bank or e-wallet (manual transfer by staff).';

-- 11. Summaries ----------------------------------------------------------------------------------------------------
drop function public.my_loyalty();
create function public.my_loyalty()
returns table (points integer, wallet_idr bigint, has_completed_order boolean, referral_code text)
language sql
stable
security definer
set search_path = ''
as $$
  select private.point_balance(c.id), private.wallet_balance(c.id), private.has_completed_order(c.id), c.referral_code
  from public.customers c
  where c.id = auth.uid();
$$;

drop function public.customer_loyalty(uuid);
create function public.customer_loyalty(p_customer uuid)
returns table (points integer, wallet_idr bigint, has_completed_order boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (private.staff_can('customers.view') or private.staff_can('loyalty')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query select private.point_balance(p_customer), private.wallet_balance(p_customer), private.has_completed_order(p_customer);
end;
$$;
comment on function public.customer_loyalty(uuid) is 'CMS: one customer''s points and saldo.';

-- 12. Rewards catalogue retired --------------------------------------------------------------------------------------
drop function public.redeem_reward(uuid, text);
drop function public.review_redemption(uuid, boolean, text);
update public.rewards set is_active = false;
comment on table public.rewards is 'UNUSED since 2026-12-16 (owner removed the rewards catalogue). Kept until the owner confirms deletion.';
comment on table public.reward_redemptions is 'UNUSED since 2026-12-16 (rewards catalogue removed). Kept until the owner confirms deletion.';

-- 13. Function privileges -------------------------------------------------------------------------------------------
revoke execute on function
  public.accept_quote(uuid, bigint, integer), public.convert_points(integer), public.request_topup(bigint),
  public.cancel_topup(uuid), public.review_topup(uuid, boolean, bigint, text), public.my_referrals(),
  public.my_loyalty(), public.customer_loyalty(uuid)
  from public, anon;
grant execute on function
  public.accept_quote(uuid, bigint, integer), public.convert_points(integer), public.request_topup(bigint),
  public.cancel_topup(uuid), public.review_topup(uuid, boolean, bigint, text), public.my_referrals(),
  public.my_loyalty(), public.customer_loyalty(uuid)
  to authenticated;
revoke execute on function private.new_topup_code(), private.award_signup_bonus() from public, anon, authenticated;
