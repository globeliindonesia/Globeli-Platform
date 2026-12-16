-- Applied to Supabase project "Globeli Indonesia Platform" on 2026-12-16.
-- Staff-only summaries for CMS → Loyalty and CMS → Pelanggan (aggregates in SQL, not over the 1000-row API limit).

create or replace function public.loyalty_overview()
returns table (wallet_outstanding_idr bigint, points_outstanding bigint, referral_count bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.staff_can('loyalty') then raise exception 'forbidden' using errcode = '42501'; end if;
  return query select
    (select coalesce(sum(amount_idr), 0)::bigint from public.wallet_entries),
    (select coalesce(sum(points), 0)::bigint from public.point_entries),
    (select count(*) from public.referrals);
end;
$$;
comment on function public.loyalty_overview() is 'CMS: wallet balance and points still held by customers, number of referrals.';

create or replace function public.customer_loyalty(p_customer uuid)
returns table (points integer, wallet_idr bigint, cashable_idr bigint, has_completed_order boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (private.staff_can('customers.view') or private.staff_can('loyalty')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query select
    private.point_balance(p_customer),
    private.wallet_balance(p_customer),
    case when private.has_completed_order(p_customer) then private.wallet_balance(p_customer) else 0::bigint end,
    private.has_completed_order(p_customer);
end;
$$;
comment on function public.customer_loyalty(uuid) is 'CMS: one customer''s points, wallet balance and cashable amount.';

revoke execute on function public.loyalty_overview(), public.customer_loyalty(uuid) from public, anon;
grant execute on function public.loyalty_overview(), public.customer_loyalty(uuid) to authenticated;
