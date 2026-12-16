-- Fix for 20261216230000: `provider <> 'email' or (null = 'customer')` is NULL for staff users
-- without app_metadata.account, and `if not NULL` fell through to the customers branch.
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
  is_customer boolean := provider <> 'email' or coalesce(new.raw_app_meta_data ->> 'account' = 'customer', false);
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
