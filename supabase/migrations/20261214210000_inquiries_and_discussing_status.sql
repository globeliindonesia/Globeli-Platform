-- Customer-service questions from the website widget, staff replies, and a
-- "discussing" request status (team talks with the customer before quoting).

alter type public.request_status add value if not exists 'discussing' after 'new';

create table public.inquiries (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(btrim(full_name)) between 2 and 120),
  contact_channel text not null check (contact_channel in ('email', 'whatsapp')),
  contact text not null check (
    (contact_channel = 'email' and contact ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(contact) <= 254)
    or (contact_channel = 'whatsapp' and contact ~ '^\+[1-9][0-9]{6,14}$')
  ),
  message text not null check (char_length(btrim(message)) between 2 and 2000),
  page_path text check (page_path is null or char_length(page_path) <= 300),
  user_id uuid references auth.users (id) on delete set null,
  status text not null default 'new' check (status in ('new', 'in_progress', 'closed')),
  staff_notes text check (staff_notes is null or char_length(staff_notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.inquiries is 'Questions from the website customer-service widget. Staff answer via the contact given (email or WhatsApp) from CMS > Pesan masuk.';
create index inquiries_status_created_idx on public.inquiries (status, created_at desc);
create index inquiries_contact_created_idx on public.inquiries (contact, created_at desc);

create trigger inquiries_set_updated_at before update on public.inquiries
  for each row execute function public.set_updated_at();

-- Simple flood guard: at most 5 questions per contact per hour.
create or replace function private.limit_inquiries()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.inquiries
      where contact = new.contact and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'too many inquiries' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger inquiries_limit before insert on public.inquiries
  for each row execute function private.limit_inquiries();

alter table public.inquiries enable row level security;

create policy "Anyone can send a question" on public.inquiries
  for insert to anon, authenticated
  with check (
    status = 'new' and staff_notes is null
    and (user_id is null or user_id = (select auth.uid()))
  );
create policy "Staff read questions" on public.inquiries
  for select to authenticated
  using ((select private.current_user_role()) in ('admin', 'editor'));
create policy "Staff update questions" on public.inquiries
  for update to authenticated
  using ((select private.current_user_role()) in ('admin', 'editor'))
  with check ((select private.current_user_role()) in ('admin', 'editor'));
create policy "Admins delete questions" on public.inquiries
  for delete to authenticated
  using ((select private.current_user_role()) = 'admin');

create table public.inquiry_replies (
  id uuid primary key default gen_random_uuid(),
  inquiry_id uuid not null references public.inquiries (id) on delete cascade,
  staff_id uuid references auth.users (id) on delete set null,
  channel text not null check (channel in ('email', 'whatsapp', 'note')),
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);
comment on table public.inquiry_replies is 'Staff replies (sent by email, opened in WhatsApp, or internal notes) for an inquiry.';
create index inquiry_replies_inquiry_idx on public.inquiry_replies (inquiry_id, created_at);

alter table public.inquiry_replies enable row level security;

create policy "Staff read replies" on public.inquiry_replies
  for select to authenticated
  using ((select private.current_user_role()) in ('admin', 'editor'));
create policy "Staff add replies" on public.inquiry_replies
  for insert to authenticated
  with check (
    (select private.current_user_role()) in ('admin', 'editor')
    and staff_id = (select auth.uid())
  );
