-- Applied to Supabase project "Globeli Indonesia Platform" on 2026-12-16.
-- Payment instructions (bank account / e-wallet for transfers), shown to customers after they accept a quote.
alter table public.site_settings
  add column payment_instructions text check (char_length(payment_instructions) <= 1500);
comment on column public.site_settings.payment_instructions is
  'Shown after a customer accepts a quote: where to transfer (bank, account number, name). Edited in CMS → Pengaturan.';
