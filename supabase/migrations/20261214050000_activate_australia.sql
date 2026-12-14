-- Applied to Supabase project "Globeli Indonesia Platform" on 2026-12-14 (data change).
-- Open the Australia route and fix display order: Singapura, Taiwan, Australia first.

update public.countries set is_active = true where code = 'AU';

update public.countries
set sort_order = case code
  when 'ID' then 0
  when 'SG' then 10
  when 'TW' then 20
  when 'AU' then 30
  else sort_order + 100
end;
