-- Applied to Supabase project "Globeli Indonesia Platform" on 2026-12-17.
-- Company Portal v2:
--   * profiles.gender (pimpinan set it; employees request it) and profiles.timezone (local clocks).
--   * Employees request every profile change, now including gender and company email; pimpinan approve.
--   * Feed post kinds: post, announcement (pimpinan), poll, kudos (appreciation); text backgrounds;
--     poll votes, "seen by" (post views), saved posts; notifications for announcements and kudos.
--   * Realtime for the whole portal + private realtime channels (presence, typing) for members only.

-- 1. Profiles ---------------------------------------------------------------------------------------------------
alter table public.profiles
  add column gender text check (gender in ('male', 'female')),
  add column timezone text check (char_length(timezone) <= 64);
comment on column public.profiles.gender is 'male / female ("Laki-laki" / "Perempuan" in the UI).';
comment on column public.profiles.timezone is
  'IANA time zone of the browser the member last used (e.g. Asia/Jakarta), for local clocks. Set by portal_set_timezone().';

-- Changes the sign-in email of a portal account (auth.users + identity + profile).
create or replace function private.portal_set_email(p_id uuid, p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update auth.users set email = p_email, email_confirmed_at = coalesce(email_confirmed_at, now()), updated_at = now()
    where id = p_id and lower(email) is distinct from p_email;
  if found then
    update auth.identities set identity_data = identity_data || jsonb_build_object('email', p_email), updated_at = now()
      where user_id = p_id and provider = 'email';
  end if;
  update public.profiles set email = p_email where id = p_id and email is distinct from p_email;
end;
$$;

-- Account RPCs gain p_gender (new signatures).
drop function public.portal_create_account(text, text, text, text, public.portal_rank, uuid, uuid, text[], text, date, text, date, text);
drop function public.portal_save_account(uuid, text, text, text, text, uuid, uuid, text[], date, text, date, text, text);

create function public.portal_create_account(
  p_email text,
  p_username text,
  p_password text,
  p_full_name text,
  p_rank public.portal_rank,
  p_position_id uuid,
  p_staff_role_id uuid,
  p_permissions_override text[],
  p_employee_code text,
  p_join_date date,
  p_birth_place text,
  p_birth_date date,
  p_phone text,
  p_gender text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid := gen_random_uuid();
  v_email text := lower(btrim(p_email));
  v_username text := lower(btrim(p_username));
  v_name text := btrim(p_full_name);
  v_code text := nullif(upper(btrim(p_employee_code)), '');
  v_gender text := nullif(btrim(p_gender), '');
begin
  if not private.is_owner() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_rank = 'founder' or (p_rank = 'cofounder' and not private.is_founder()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform private.portal_check_fields(null, v_email, v_username, v_name, v_code, p_phone, p_birth_date, p_permissions_override);
  if v_gender is not null and v_gender not in ('male', 'female') then raise exception 'invalid_gender' using errcode = '22023'; end if;
  perform private.portal_validate_password(p_password, 6);

  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, email_change, email_change_token_new, recovery_token
  ) values (
    '00000000-0000-0000-0000-000000000000', new_id, 'authenticated', 'authenticated', v_email,
    extensions.crypt(p_password, extensions.gen_salt('bf', 10)), now(),
    '{"provider": "email", "providers": ["email"]}'::jsonb,
    jsonb_build_object('full_name', v_name, 'account', 'staff'),
    now(), now(), '', '', '', ''
  );
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (
    gen_random_uuid(), new_id, new_id::text,
    jsonb_build_object('sub', new_id::text, 'email', v_email, 'email_verified', true),
    'email', null, now(), now()
  );

  -- public.handle_new_user created the profile row (no customer flag).
  update public.profiles set
    full_name = v_name,
    rank = p_rank,
    username = v_username,
    employee_code = coalesce(v_code, employee_code),
    position_id = p_position_id,
    staff_role_id = p_staff_role_id,
    permissions_override = p_permissions_override,
    join_date = p_join_date,
    birth_place = nullif(btrim(p_birth_place), ''),
    birth_date = p_birth_date,
    phone = p_phone,
    gender = v_gender,
    password_source = 'assigned',
    password_updated_at = now()
  where id = new_id;

  perform private.portal_remember_password(new_id, p_password);
  return new_id;
end;
$$;

create function public.portal_save_account(
  p_id uuid,
  p_email text,
  p_username text,
  p_full_name text,
  p_employee_code text,
  p_position_id uuid,
  p_staff_role_id uuid,
  p_permissions_override text[],
  p_join_date date,
  p_birth_place text,
  p_birth_date date,
  p_phone text,
  p_bio text,
  p_gender text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(p_email));
  v_username text := lower(btrim(p_username));
  v_name text := btrim(p_full_name);
  v_code text := nullif(upper(btrim(p_employee_code)), '');
  v_gender text := nullif(btrim(p_gender), '');
begin
  if not private.can_manage(p_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  if not exists (select 1 from auth.users where id = p_id) then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform private.portal_check_fields(p_id, v_email, v_username, v_name, v_code, p_phone, p_birth_date, p_permissions_override);
  if char_length(p_bio) > 300 then raise exception 'invalid_bio' using errcode = '22023'; end if;
  if v_gender is not null and v_gender not in ('male', 'female') then raise exception 'invalid_gender' using errcode = '22023'; end if;

  perform private.portal_set_email(p_id, v_email);
  update auth.users
    set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('full_name', v_name)
    where id = p_id;

  update public.profiles set
    username = v_username,
    full_name = v_name,
    employee_code = coalesce(v_code, employee_code),
    position_id = p_position_id,
    staff_role_id = p_staff_role_id,
    permissions_override = p_permissions_override,
    join_date = p_join_date,
    birth_place = nullif(btrim(p_birth_place), ''),
    birth_date = p_birth_date,
    phone = p_phone,
    bio = nullif(btrim(p_bio), ''),
    gender = v_gender
  where id = p_id;
end;
$$;

-- 2. Change requests: every profile field an employee can see, including gender and company email --------------
comment on table public.profile_change_requests is
  'Profile changes an employee asks for (name, gender, email, photo, birth place/date, phone, bio); the founder or a co-founder approves.';

create or replace function private.portal_profile_changes(p_profile uuid, p_changes jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  cur public.profiles;
  result jsonb := '{}'::jsonb;
  t text;
  d date;
  dom text;
begin
  if p_changes is null or jsonb_typeof(p_changes) <> 'object'
     or exists (select 1 from jsonb_object_keys(p_changes) k
                where k not in ('full_name', 'gender', 'email', 'birth_place', 'birth_date', 'phone', 'bio', 'avatar_path')) then
    raise exception 'invalid_changes' using errcode = '22023';
  end if;
  select * into cur from public.profiles where id = p_profile;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;

  if p_changes ? 'full_name' then
    t := nullif(btrim(p_changes ->> 'full_name'), '');
    if t is null or char_length(t) not between 2 and 120 then raise exception 'invalid_full_name' using errcode = '22023'; end if;
    if t is distinct from cur.full_name then result := result || jsonb_build_object('full_name', t); end if;
  end if;
  if p_changes ? 'gender' then
    t := nullif(btrim(p_changes ->> 'gender'), '');
    if t is not null and t not in ('male', 'female') then raise exception 'invalid_gender' using errcode = '22023'; end if;
    if t is distinct from cur.gender then result := result || jsonb_build_object('gender', t); end if;
  end if;
  if p_changes ? 'email' then
    t := lower(nullif(btrim(p_changes ->> 'email'), ''));
    if t is null or t !~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$' or char_length(t) > 200 then
      raise exception 'invalid_email' using errcode = '22023';
    end if;
    if t is distinct from lower(cur.email) then
      if exists (select 1 from auth.users where lower(email) = t and id <> p_profile) then
        raise exception 'email_taken' using errcode = '23505';
      end if;
      select nullif(lower(btrim(staff_email_domain)), '') into dom from public.access_settings where id = 1;
      if dom is not null and cur.rank = 'staff' and not t like ('%@' || dom) then
        raise exception 'email_domain' using errcode = '22023';
      end if;
      result := result || jsonb_build_object('email', t);
    end if;
  end if;
  if p_changes ? 'birth_place' then
    t := nullif(btrim(p_changes ->> 'birth_place'), '');
    if char_length(t) > 80 then raise exception 'invalid_birth_place' using errcode = '22023'; end if;
    if t is distinct from cur.birth_place then result := result || jsonb_build_object('birth_place', t); end if;
  end if;
  if p_changes ? 'birth_date' then
    t := nullif(btrim(p_changes ->> 'birth_date'), '');
    begin
      d := t::date;
    exception when others then
      raise exception 'invalid_birth_date' using errcode = '22023';
    end;
    if d is not null and (d < date '1940-01-01' or d > current_date) then
      raise exception 'invalid_birth_date' using errcode = '22023';
    end if;
    if d is distinct from cur.birth_date then result := result || jsonb_build_object('birth_date', d); end if;
  end if;
  if p_changes ? 'phone' then
    t := nullif(btrim(p_changes ->> 'phone'), '');
    if t is not null and t !~ '^\+[1-9][0-9]{6,14}$' then raise exception 'invalid_phone' using errcode = '22023'; end if;
    if t is distinct from cur.phone then result := result || jsonb_build_object('phone', t); end if;
  end if;
  if p_changes ? 'bio' then
    t := nullif(btrim(p_changes ->> 'bio'), '');
    if char_length(t) > 300 then raise exception 'invalid_bio' using errcode = '22023'; end if;
    if t is distinct from cur.bio then result := result || jsonb_build_object('bio', t); end if;
  end if;
  if p_changes ? 'avatar_path' then
    t := nullif(btrim(p_changes ->> 'avatar_path'), '');
    if t is not null and t !~ ('^' || p_profile::text || '/[A-Za-z0-9_-]{1,80}\.(webp|jpg|jpeg|png)$') then
      raise exception 'invalid_avatar' using errcode = '22023';
    end if;
    if t is distinct from cur.avatar_path then result := result || jsonb_build_object('avatar_path', t); end if;
  end if;
  return result;
end;
$$;

create or replace function private.portal_apply_profile_changes(p_profile uuid, c jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set
    full_name = case when c ? 'full_name' then c ->> 'full_name' else full_name end,
    gender = case when c ? 'gender' then c ->> 'gender' else gender end,
    birth_place = case when c ? 'birth_place' then c ->> 'birth_place' else birth_place end,
    birth_date = case when c ? 'birth_date' then (c ->> 'birth_date')::date else birth_date end,
    phone = case when c ? 'phone' then c ->> 'phone' else phone end,
    bio = case when c ? 'bio' then c ->> 'bio' else bio end,
    avatar_path = case when c ? 'avatar_path' then c ->> 'avatar_path' else avatar_path end
  where id = p_profile;
  if c ? 'email' then
    perform private.portal_set_email(p_profile, c ->> 'email');
  end if;
end;
$$;

-- 3. Local time zone --------------------------------------------------------------------------------------------
create or replace function public.portal_set_timezone(p_timezone text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_timezone is null or char_length(p_timezone) > 64
     or not exists (select 1 from pg_catalog.pg_timezone_names where name = p_timezone) then
    raise exception 'invalid_timezone' using errcode = '22023';
  end if;
  update public.profiles set timezone = p_timezone where id = (select auth.uid()) and timezone is distinct from p_timezone;
end;
$$;

-- 4. Feed v2: post kinds, polls, seen-by, saved posts ----------------------------------------------------------
alter table public.portal_posts
  add column kind text not null default 'post' check (kind in ('post', 'announcement', 'poll', 'kudos')),
  add column extra jsonb not null default '{}'::jsonb check (jsonb_typeof(extra) = 'object'),
  add column background smallint check (background between 1 and 10);
comment on column public.portal_posts.kind is
  'post | announcement (pimpinan only, everyone is notified) | poll (extra.options, extra.multiple, extra.closes_at) | kudos (extra.badge, recipients = tagged).';
comment on column public.portal_posts.background is 'Gradient preset for a short text-only post (1-10), null = plain.';
create index portal_posts_kind_idx on public.portal_posts (kind, created_at desc) where kind <> 'post';

-- Checks and normalises extra for the post kind.
create or replace function private.portal_clean_post_extra(p_kind text, p_extra jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  opts jsonb;
  o jsonb;
  cleaned jsonb := '[]'::jsonb;
  t text;
  closes timestamptz;
  badge text;
begin
  if p_kind = 'poll' then
    opts := p_extra -> 'options';
    if opts is null or jsonb_typeof(opts) <> 'array' or jsonb_array_length(opts) not between 2 and 6 then
      raise exception 'invalid_poll' using errcode = '22023';
    end if;
    for o in select value from jsonb_array_elements(opts) loop
      if jsonb_typeof(o) <> 'string' then raise exception 'invalid_poll' using errcode = '22023'; end if;
      t := btrim(o #>> '{}');
      if char_length(t) not between 1 and 80 then raise exception 'invalid_poll' using errcode = '22023'; end if;
      cleaned := cleaned || to_jsonb(t);
    end loop;
    if jsonb_typeof(p_extra -> 'closes_at') = 'string' then
      begin
        closes := (p_extra ->> 'closes_at')::timestamptz;
      exception when others then
        raise exception 'invalid_poll' using errcode = '22023';
      end;
      if closes < now() + interval '5 minutes' or closes > now() + interval '90 days' then
        raise exception 'invalid_poll' using errcode = '22023';
      end if;
    end if;
    return jsonb_build_object('options', cleaned, 'multiple', coalesce(p_extra -> 'multiple' = 'true'::jsonb, false),
                              'closes_at', closes);
  elsif p_kind = 'kudos' then
    badge := p_extra ->> 'badge';
    if badge is null or badge not in ('teamwork', 'service', 'initiative', 'inspiring', 'hardwork', 'thanks') then
      raise exception 'invalid_kudos' using errcode = '22023';
    end if;
    return jsonb_build_object('badge', badge);
  end if;
  return '{}'::jsonb;
end;
$$;

-- Authors may only edit the text; kind, poll options, kudos and background are fixed once posted.
create or replace function private.portal_post_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    new.author_id := old.author_id;
    new.created_at := old.created_at;
    new.attachments := old.attachments;
    new.tagged := old.tagged;
    new.kind := old.kind;
    new.extra := old.extra;
    new.background := old.background;
    if new.pinned_at is distinct from old.pinned_at and not private.is_owner() then
      new.pinned_at := old.pinned_at;
    end if;
    if new.body is distinct from old.body then new.edited_at := now(); end if;
  else
    if not private.is_owner() then new.pinned_at := null; end if;
    if new.kind = 'announcement' and not private.is_owner() then
      raise exception 'forbidden' using errcode = '42501';
    end if;
    new.extra := private.portal_clean_post_extra(new.kind, new.extra);
    if new.kind = 'kudos' then
      new.tagged := private.portal_people(new.tagged, new.author_id);
      if cardinality(new.tagged) = 0 then raise exception 'invalid_kudos' using errcode = '22023'; end if;
    end if;
  end if;
  if new.background is not null
     and (new.kind not in ('post', 'announcement') or jsonb_array_length(new.attachments) > 0 or char_length(new.body) > 280) then
    new.background := null;
  end if;
  new.mentions := private.portal_people(new.mentions, null);
  new.tagged := private.portal_people(new.tagged, null);
  return new;
end;
$$;

create table public.portal_poll_votes (
  post_id uuid not null references public.portal_posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  choice smallint not null check (choice between 0 and 5),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id, choice)
);
comment on table public.portal_poll_votes is 'Poll answers (choice = option index). Written only by portal_vote().';
create index portal_poll_votes_user_idx on public.portal_poll_votes (user_id);
alter table public.portal_poll_votes enable row level security;
create policy "Members read poll votes" on public.portal_poll_votes
  for select to authenticated using ((select private.is_staff()));

-- Replace the caller's answer (empty array = take the vote back).
create or replace function public.portal_vote(p_post uuid, p_choices smallint[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  p public.portal_posts;
  n integer;
  picks smallint[];
begin
  if not private.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into p from public.portal_posts where id = p_post;
  if not found or p.kind <> 'poll' then raise exception 'not_found' using errcode = 'P0002'; end if;
  if jsonb_typeof(p.extra -> 'closes_at') = 'string' and (p.extra ->> 'closes_at')::timestamptz <= now() then
    raise exception 'poll_closed' using errcode = 'P0001';
  end if;
  n := jsonb_array_length(p.extra -> 'options');
  picks := coalesce((select array_agg(distinct x) from unnest(p_choices) x where x is not null), '{}'::smallint[]);
  if exists (select 1 from unnest(picks) x where x < 0 or x >= n) then raise exception 'invalid_poll' using errcode = '22023'; end if;
  if cardinality(picks) > 1 and not coalesce(p.extra -> 'multiple' = 'true'::jsonb, false) then
    raise exception 'invalid_poll' using errcode = '22023';
  end if;
  delete from public.portal_poll_votes where post_id = p_post and user_id = me and not (choice = any (picks));
  insert into public.portal_poll_votes (post_id, user_id, choice)
    select p_post, me, x from unnest(picks) x
    on conflict do nothing;
end;
$$;

create table public.portal_post_views (
  post_id uuid not null references public.portal_posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
comment on table public.portal_post_views is 'Who has seen a post ("Dilihat"), recorded when it scrolls into view. Written by portal_mark_seen().';
create index portal_post_views_user_idx on public.portal_post_views (user_id);
alter table public.portal_post_views enable row level security;
create policy "Members read post views" on public.portal_post_views
  for select to authenticated using ((select private.is_staff()));

create or replace function public.portal_mark_seen(p_posts uuid[])
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.portal_post_views (post_id, user_id)
  select p.id, (select auth.uid())
  from public.portal_posts p
  where (select private.is_staff())
    and p.id = any ((p_posts)[1:50])
    and p.author_id <> (select auth.uid())
  on conflict do nothing;
$$;

create table public.portal_post_saves (
  user_id uuid not null references public.profiles (id) on delete cascade,
  post_id uuid not null references public.portal_posts (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);
comment on table public.portal_post_saves is 'Posts a member saved ("Disimpan"), private to that member.';
create index portal_post_saves_post_idx on public.portal_post_saves (post_id);
alter table public.portal_post_saves enable row level security;
create policy "Members read own saved posts" on public.portal_post_saves
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Members save posts" on public.portal_post_saves
  for insert to authenticated with check ((select private.is_staff()) and user_id = (select auth.uid()));
create policy "Members unsave posts" on public.portal_post_saves
  for delete to authenticated using (user_id = (select auth.uid()));

-- 5. Notifications for announcements and kudos ------------------------------------------------------------------
alter table public.portal_notifications drop constraint portal_notifications_kind_check;
alter table public.portal_notifications add constraint portal_notifications_kind_check check (kind in (
  'post_mention', 'post_tag', 'post_comment', 'comment_reply', 'comment_mention', 'post_reaction',
  'comment_reaction', 'message_mention', 'story_reaction', 'profile_request', 'profile_reviewed',
  'announcement', 'kudos'
));

create or replace function private.portal_notify_post()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  old_people uuid[] := '{}'::uuid[];
  excerpt text := private.portal_excerpt(new.body);
begin
  if tg_op = 'INSERT' and new.kind = 'announcement' then
    insert into public.portal_notifications (user_id, actor_id, kind, post_id, data)
      select p.id, new.author_id, 'announcement', new.id, jsonb_build_object('excerpt', excerpt)
      from public.profiles p where p.is_active and p.id <> new.author_id;
    return null;
  end if;
  if tg_op = 'UPDATE' then old_people := old.mentions || old.tagged; end if;
  insert into public.portal_notifications (user_id, actor_id, kind, post_id, data)
  select x, new.author_id,
    case when x = any (new.tagged) then (case when new.kind = 'kudos' then 'kudos' else 'post_tag' end) else 'post_mention' end,
    new.id,
    jsonb_build_object('excerpt', excerpt) || case when new.kind = 'kudos' then jsonb_build_object('badge', new.extra ->> 'badge') else '{}'::jsonb end
  from unnest(private.portal_people(new.mentions || new.tagged, new.author_id)) x
  where not (x = any (old_people));
  return null;
end;
$$;

-- 6. Grants -----------------------------------------------------------------------------------------------------
revoke execute on function
  private.portal_set_email(uuid, text),
  private.portal_profile_changes(uuid, jsonb),
  private.portal_apply_profile_changes(uuid, jsonb)
  from public, anon, authenticated;
revoke execute on function private.portal_clean_post_extra(text, jsonb) from public, anon;
grant execute on function private.portal_clean_post_extra(text, jsonb) to authenticated;

revoke execute on function
  public.portal_create_account(text, text, text, text, public.portal_rank, uuid, uuid, text[], text, date, text, date, text, text),
  public.portal_save_account(uuid, text, text, text, text, uuid, uuid, text[], date, text, date, text, text, text),
  public.portal_set_timezone(text),
  public.portal_vote(uuid, smallint[]),
  public.portal_mark_seen(uuid[])
  from public, anon;
grant execute on function
  public.portal_create_account(text, text, text, text, public.portal_rank, uuid, uuid, text[], text, date, text, date, text, text),
  public.portal_save_account(uuid, text, text, text, text, uuid, uuid, text[], date, text, date, text, text, text),
  public.portal_set_timezone(text),
  public.portal_vote(uuid, smallint[]),
  public.portal_mark_seen(uuid[])
  to authenticated;

-- 7. Realtime ---------------------------------------------------------------------------------------------------
alter publication supabase_realtime add table
  public.portal_post_comments,
  public.portal_post_reactions,
  public.portal_comment_reactions,
  public.portal_stories,
  public.portal_story_views,
  public.portal_poll_votes,
  public.portal_post_views,
  public.profiles,
  public.profile_change_requests;

-- Private channels (presence, feed typing, chat typing) are for portal members only; a chat's channel only for
-- its members. Topics: portal:presence, portal:feed, portal:chat:<conversation id>.
create policy "Portal members receive on portal channels" on realtime.messages
  for select to authenticated
  using (
    (select private.is_staff())
    and realtime.messages.extension in ('broadcast', 'presence')
    and (
      (select realtime.topic()) in ('portal:presence', 'portal:feed')
      or (
        (select realtime.topic()) like 'portal:chat:%'
        and exists (
          select 1 from public.portal_conversation_members m
          where m.user_id = (select auth.uid()) and m.conversation_id::text = split_part((select realtime.topic()), ':', 3)
        )
      )
    )
  );
create policy "Portal members send on portal channels" on realtime.messages
  for insert to authenticated
  with check (
    (select private.is_staff())
    and realtime.messages.extension in ('broadcast', 'presence')
    and (
      (select realtime.topic()) in ('portal:presence', 'portal:feed')
      or (
        (select realtime.topic()) like 'portal:chat:%'
        and exists (
          select 1 from public.portal_conversation_members m
          where m.user_id = (select auth.uid()) and m.conversation_id::text = split_part((select realtime.topic()), ':', 3)
        )
      )
    )
  );
