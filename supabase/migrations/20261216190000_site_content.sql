-- Applied to Supabase project "Globeli Indonesia Platform" on 2026-12-16.
-- Phase 3: website copy editable in CMS → Konten. One row per section (key like 'home.hero'); the data is a JSON
-- object whose shape is defined in src/lib/content/schema.ts. A missing row or field falls back to the default copy
-- in that file, so deleting a row = "back to default". Every change keeps the previous version (last 30 per key).

create table public.site_content (
  key text primary key check (key ~ '^[a-z0-9_.-]{2,60}$'),
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 100000),
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.site_content is 'Website copy per section (CMS → Konten). Defaults live in src/lib/content/schema.ts.';

create table public.site_content_history (
  id uuid primary key default gen_random_uuid(),
  key text not null,
  data jsonb not null,
  saved_by uuid references auth.users (id) on delete set null,
  saved_at timestamptz not null,
  created_at timestamptz not null default now()
);
comment on table public.site_content_history is 'Previous versions of site_content rows (written by trigger, last 30 per key).';
create index site_content_history_key_idx on public.site_content_history (key, saved_at desc);

-- Stamp who changed it and when.
create or replace function private.stamp_site_content()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;
create trigger stamp before insert or update on public.site_content
  for each row execute function private.stamp_site_content();

-- Keep the replaced version.
create or replace function private.keep_site_content_version()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.site_content_history (key, data, saved_by, saved_at)
    values (old.key, old.data, old.updated_by, old.updated_at);
  delete from public.site_content_history
    where key = old.key
      and id not in (
        select id from public.site_content_history where key = old.key order by saved_at desc limit 30
      );
  return null;
end;
$$;
create trigger keep_version after update or delete on public.site_content
  for each row execute function private.keep_site_content_version();

alter table public.site_content enable row level security;
alter table public.site_content_history enable row level security;

create policy "Anyone reads site content" on public.site_content
  for select to anon, authenticated using (true);
create policy "Content staff insert site content" on public.site_content
  for insert to authenticated with check ((select private.staff_can('content')));
create policy "Content staff update site content" on public.site_content
  for update to authenticated
  using ((select private.staff_can('content')))
  with check ((select private.staff_can('content')));
create policy "Content staff delete site content" on public.site_content
  for delete to authenticated using ((select private.staff_can('content')));

create policy "Content staff read history" on public.site_content_history
  for select to authenticated using ((select private.staff_can('content')));
