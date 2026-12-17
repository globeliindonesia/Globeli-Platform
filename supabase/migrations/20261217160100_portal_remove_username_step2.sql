-- Company Portal: usernames are retired, step 2 of 2 (apply after the app without usernames is deployed).
-- Drops the RPC overloads that still took p_username, the blank-username trigger and the profiles.username column
-- (with its unique index and check). The owner asked for the username feature to be removed (2026-12-17).

drop function if exists public.portal_create_account(text, text, text, text, public.portal_rank, uuid, uuid, text[], text, date, text, date, text, text);
drop function if exists public.portal_save_account(uuid, text, text, text, text, uuid, uuid, text[], date, text, date, text, text, text);
drop function if exists private.portal_check_fields(uuid, text, text, text, text, text, date, text[]);

drop trigger if exists profiles_blank_username on public.profiles;
drop function if exists private.profile_blank_username();

create or replace function private.portal_name(p_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(nullif(btrim(full_name), ''), email, 'Seseorang') from public.profiles where id = p_id;
$$;

alter table public.profiles drop column if exists username;
