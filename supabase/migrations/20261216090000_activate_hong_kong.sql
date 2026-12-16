-- Applied to Supabase project "Globeli Indonesia Platform" on 2026-12-16 (data change).
-- Open the Hong Kong route. Display order: Singapura, Taiwan, Australia, Hong Kong.

update public.countries set is_active = true, sort_order = 40 where code = 'HK';
