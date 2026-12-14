-- Customer profile: birth date/place, structured address for ID / SG / TW / AU,
-- phone stored in E.164, and a public "avatars" bucket for profile photos.

alter table public.customers
  add column birth_date date check (birth_date between date '1900-01-01' and current_date),
  add column birth_place text check (char_length(birth_place) <= 120),
  add column address_line2 text check (char_length(address_line2) <= 300),
  add column district text check (char_length(district) <= 120),
  add column province text check (char_length(province) <= 120);

comment on column public.customers.phone is 'E.164, e.g. +6281234567890 (ID, SG, TW, AU supported in the UI).';
comment on column public.customers.address is 'Street line: ID Jl./No./RT RW, SG Blk + street, TW road/lane/no./floor, AU street.';
comment on column public.customers.address_line2 is 'Optional: building, unit (#05-12), floor, kompleks.';
comment on column public.customers.district is 'ID kelurahan/kecamatan, TW district (區), AU suburb. Unused for SG.';
comment on column public.customers.city is 'ID kota/kabupaten, TW city/county. SG: Singapore. AU: unused (suburb + state).';
comment on column public.customers.province is 'ID provinsi, AU state/territory. Unused for SG and TW.';

-- Profile photos: public read via URL, each user writes only inside "<user id>/".
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

create policy "Users can read their own avatar files"
on storage.objects for select
to authenticated
using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Users can upload their own avatar"
on storage.objects for insert
to authenticated
with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Users can update their own avatar"
on storage.objects for update
to authenticated
using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Users can delete their own avatar"
on storage.objects for delete
to authenticated
using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
