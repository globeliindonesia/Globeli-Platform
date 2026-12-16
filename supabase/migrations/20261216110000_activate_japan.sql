-- Applied to Supabase project "Globeli Indonesia Platform" on 2026-12-16 (data change).
-- Open the Japan route. Display order: Singapura, Taiwan, Australia, Hong Kong, Jepang.

update public.countries set is_active = true, sort_order = 50 where code = 'JP';
