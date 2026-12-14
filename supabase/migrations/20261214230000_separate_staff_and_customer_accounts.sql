-- CMS staff accounts and shopper accounts are separate:
-- * email + password users (created by hand for staff) get only a profiles row (CMS user, viewer until promoted);
-- * OAuth users (Google / Facebook shoppers) get only a customers row, no CMS profile.
-- A user with a profiles row can never create a customers row.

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
begin
  if provider = 'email' then
    -- CMS staff account.
    insert into public.profiles (id, email, full_name, role)
    values (new.id, new.email, display_name, 'viewer');
  else
    -- Shopper account.
    insert into public.customers (id, full_name, email, avatar_url)
    values (
      new.id,
      display_name,
      left(new.email, 200),
      left(coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture'), 1000)
    )
    on conflict (id) do nothing;
  end if;
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

drop policy "Customers can create their own account" on public.customers;
create policy "Customers can create their own account"
on public.customers for insert
to authenticated
with check (
  id = (select auth.uid())
  and (select private.current_user_role()) is null
);

-- Remove shopper rows that were auto-created for CMS accounts (only empty ones exist).
delete from public.customers c
where exists (select 1 from public.profiles p where p.id = c.id)
  and c.profile_completed_at is null
  and not exists (select 1 from public.customer_phones x where x.customer_id = c.id)
  and not exists (select 1 from public.customer_addresses x where x.customer_id = c.id)
  and not exists (select 1 from public.shopping_requests x where x.user_id = c.id);

comment on table public.profiles is 'CMS (staff) accounts only: email + password users. Shoppers live in public.customers.';
