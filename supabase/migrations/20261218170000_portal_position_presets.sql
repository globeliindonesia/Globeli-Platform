-- Job titles (owner's rule, 2026-12-18): the only titles offered as choices are the presets Executive Lead (the top
-- account, previously "Managing Director"), Marketing Director, Platform Manager and Software Manager. Every other
-- account gets a title typed by hand; it is stored as a non-preset row in positions (so the directory, profiles and
-- lists keep reading position:positions(name)) and removed again once nobody holds it.

alter table public.positions add column is_preset boolean not null default false;
comment on column public.positions.is_preset is
  'true = offered as a choice in Akun & akses and listed under Jabatan; false = a title typed by hand for some account (deleted automatically when nobody holds it).';

update public.positions set name = 'Executive Lead' where name = 'Managing Director';
update public.positions set is_preset = true
  where name in ('Executive Lead', 'Marketing Director', 'Platform Manager', 'Software Manager');
delete from public.positions p
  where not p.is_preset and not exists (select 1 from public.profiles x where x.position_id = p.id);

/** A typed title that nobody holds any more is removed. */
create or replace function private.position_cleanup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.position_id is not null and (tg_op = 'DELETE' or old.position_id is distinct from new.position_id) then
    delete from public.positions p
      where p.id = old.position_id and not p.is_preset
        and not exists (select 1 from public.profiles x where x.position_id = p.id);
  end if;
  return null;
end;
$$;
create trigger position_cleanup after update of position_id or delete on public.profiles
  for each row execute function private.position_cleanup();
