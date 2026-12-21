-- Public Meeting guest link (2026-12-21): people outside the company (e.g. a job candidate in an interview) join an
-- approved meeting through a secret link, wait until the host, a co-host or the Executive Lead admits them, then
-- join the LiveKit room with camera and microphone only.
--
-- Anonymous access: the guest-side functions (portal_meet_guest_info / _request / _status / _connect / _leave) are
-- SECURITY DEFINER and executable by anon. Each one is gated by a secret: the link token (24 random bytes) or the
-- guest's own secret (24 random bytes, stored only as a SHA-256 hash). They never return other guests or members.
-- New guests are limited per meeting (20 an hour, 60 in total).
-- Also allows meetings with no other employee (Executive Lead + candidate), so 1-20 people in total.

-- ---------------------------------------------------------------------------------------------------------------
-- Tables

create table public.portal_meeting_guest_links (
  meeting_id uuid primary key references public.portal_meetings (id) on delete cascade,
  token text not null unique check (token ~ '^[A-Za-z0-9_-]{20,64}$'),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.portal_meeting_guest_links is
  'Secret guest link of a Public Meeting (one per meeting). Read by the meeting''s managers; written by portal_meet_guest_link.';
alter table public.portal_meeting_guest_links enable row level security;
create policy "Meeting managers read the guest link" on public.portal_meeting_guest_links
  for select to authenticated using ((select private.meet_can_manage(meeting_id)));
create trigger set_updated_at before update on public.portal_meeting_guest_links
  for each row execute function public.set_updated_at();

create table public.portal_meeting_guests (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.portal_meetings (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  email text check (email is null or (char_length(email) <= 200 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')),
  status text not null default 'waiting' check (status in ('waiting', 'admitted', 'denied', 'removed', 'left')),
  secret_hash text not null,
  consent_at timestamptz not null default now(),
  last_ping_at timestamptz not null default now(),
  joined_at timestamptz,
  left_at timestamptz,
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.portal_meeting_guests is
  'Outside guests of a Public Meeting (joined through the guest link). Read by the meeting''s managers; written only by portal_meet_guest_* functions.';
create index portal_meeting_guests_meeting_idx on public.portal_meeting_guests (meeting_id, created_at);
alter table public.portal_meeting_guests enable row level security;
create policy "Meeting managers read guests" on public.portal_meeting_guests
  for select to authenticated using ((select private.meet_can_manage(meeting_id)));
create trigger set_updated_at before update on public.portal_meeting_guests
  for each row execute function public.set_updated_at();

alter publication supabase_realtime add table public.portal_meeting_guests;

-- ---------------------------------------------------------------------------------------------------------------
-- Notifications

alter table public.portal_notifications drop constraint portal_notifications_kind_check;
alter table public.portal_notifications add constraint portal_notifications_kind_check check (kind = any (array[
  'post_mention', 'post_tag', 'post_comment', 'comment_reply', 'comment_mention', 'post_reaction', 'comment_reaction',
  'message_mention', 'story_reaction', 'profile_request', 'profile_reviewed', 'announcement', 'kudos',
  'meeting_request', 'meeting_reviewed', 'meeting_invite', 'meeting_updated', 'meeting_started', 'meeting_cancelled',
  'meeting_action', 'meeting_guest', 'account_request', 'account_reviewed', 'access_changed', 'task_assigned',
  'task_comment', 'task_submitted', 'task_reviewed', 'task_due', 'work_started', 'work_invite', 'schedule_updated',
  'leave_request', 'leave_reviewed', 'attendance_reviewed', 'attendance_missing'
]::text[]));

-- ---------------------------------------------------------------------------------------------------------------
-- Helpers

create or replace function private.guest_token()
returns text language sql volatile set search_path = '' as $$
  select translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/=', '-_');
$$;

create or replace function private.guest_hash(p_secret text)
returns text language sql immutable set search_path = '' as $$
  select encode(extensions.digest(coalesce(p_secret, ''), 'sha256'), 'hex');
$$;

/** The guest row for an id + secret pair (null when they don't match). */
create or replace function private.guest_row(p_guest uuid, p_secret text)
returns public.portal_meeting_guests language sql stable security definer set search_path = '' as $$
  select g.* from public.portal_meeting_guests g
  where g.id = p_guest and p_secret is not null and char_length(p_secret) between 32 and 128
    and g.secret_hash = private.guest_hash(p_secret);
$$;

/** Host and co-hosts: who hears that a guest is waiting. */
create or replace function private.meet_managers(p_meeting uuid)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(m.user_id), '{}'::uuid[]) from public.portal_meeting_members m
  where m.meeting_id = p_meeting and m.role in ('host', 'cohost');
$$;

revoke all on function private.guest_token(), private.guest_hash(text), private.guest_row(uuid, text),
  private.meet_managers(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Host side (authenticated)

create or replace function public.portal_meet_guest_link(p_meeting uuid, p_action text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  mt public.portal_meetings;
  v_token text;
begin
  select * into mt from public.portal_meetings where id = p_meeting;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not private.meet_can_manage(p_meeting) then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_action = 'disable' then
    delete from public.portal_meeting_guest_links where meeting_id = p_meeting;
    update public.portal_meeting_guests set status = 'denied', decided_by = (select auth.uid()), decided_at = now()
      where meeting_id = p_meeting and status = 'waiting';
    return null;
  end if;
  if mt.status not in ('approved', 'live') then raise exception 'meeting_closed' using errcode = 'P0001'; end if;
  if p_action = 'enable' then
    select token into v_token from public.portal_meeting_guest_links where meeting_id = p_meeting;
    if v_token is not null then return v_token; end if;
    insert into public.portal_meeting_guest_links (meeting_id, token, created_by)
      values (p_meeting, private.guest_token(), (select auth.uid()))
      returning token into v_token;
    return v_token;
  elsif p_action = 'rotate' then
    insert into public.portal_meeting_guest_links (meeting_id, token, created_by)
      values (p_meeting, private.guest_token(), (select auth.uid()))
      on conflict (meeting_id) do update set token = excluded.token, created_by = excluded.created_by
      returning token into v_token;
    return v_token;
  end if;
  raise exception 'invalid_action' using errcode = '22023';
end;
$$;

create or replace function public.portal_meet_guest_admit(p_meeting uuid, p_guests uuid[], p_admit boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.meet_can_manage(p_meeting) then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.portal_meeting_guests set
    status = case when p_admit then 'admitted' else 'denied' end,
    decided_by = (select auth.uid()), decided_at = now()
  where meeting_id = p_meeting and id = any (coalesce(p_guests, '{}'::uuid[]))
    and (status = 'waiting' or (p_admit and status in ('denied', 'removed')));
end;
$$;

create or replace function public.portal_meet_guest_remove(p_meeting uuid, p_guest uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.meet_can_manage(p_meeting) then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.portal_meeting_guests set status = 'removed', left_at = coalesce(left_at, now()),
    decided_by = (select auth.uid()), decided_at = now()
  where meeting_id = p_meeting and id = p_guest and status in ('waiting', 'admitted', 'left');
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
end;
$$;

revoke all on function public.portal_meet_guest_link(uuid, text), public.portal_meet_guest_admit(uuid, uuid[], boolean),
  public.portal_meet_guest_remove(uuid, uuid) from public, anon;
grant execute on function public.portal_meet_guest_link(uuid, text), public.portal_meet_guest_admit(uuid, uuid[], boolean),
  public.portal_meet_guest_remove(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Guest side (anon + authenticated, gated by the link token / the guest secret)

create or replace function public.portal_meet_guest_info(p_token text)
returns table (title text, starts_at timestamptz, ends_at timestamptz, status text, host_name text)
language sql stable security definer set search_path = '' as $$
  select mt.title, mt.starts_at, mt.ends_at,
    case when mt.status in ('approved', 'live', 'ended') then mt.status else 'closed' end,
    private.portal_name(mt.host_id)
  from public.portal_meeting_guest_links l
  join public.portal_meetings mt on mt.id = l.meeting_id
  where p_token is not null and char_length(p_token) between 20 and 64 and l.token = p_token;
$$;

create or replace function public.portal_meet_guest_request(p_token text, p_name text, p_email text, p_consent boolean)
returns table (guest_id uuid, secret text)
language plpgsql security definer set search_path = '' as $$
declare
  v_meeting uuid;
  mt public.portal_meetings;
  v_name text := regexp_replace(btrim(coalesce(p_name, '')), '[[:space:]]+', ' ', 'g');
  v_email text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  v_secret text := encode(extensions.gen_random_bytes(24), 'hex');
  v_id uuid;
begin
  select l.meeting_id into v_meeting from public.portal_meeting_guest_links l
    where p_token is not null and char_length(p_token) between 20 and 64 and l.token = p_token;
  if v_meeting is null then raise exception 'invalid_link' using errcode = 'P0002'; end if;
  select * into mt from public.portal_meetings where id = v_meeting for update;
  if mt.status not in ('approved', 'live') or now() > mt.ends_at then raise exception 'meeting_closed' using errcode = 'P0001'; end if;
  if not coalesce(p_consent, false) then raise exception 'consent_required' using errcode = '22023'; end if;
  if char_length(v_name) < 2 or char_length(v_name) > 80 then raise exception 'invalid_name' using errcode = '22023'; end if;
  if v_email is not null and (char_length(v_email) > 200 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$') then
    raise exception 'invalid_email' using errcode = '22023';
  end if;
  if (select count(*) from public.portal_meeting_guests g where g.meeting_id = v_meeting and g.created_at > now() - interval '1 hour') >= 20
    or (select count(*) from public.portal_meeting_guests g where g.meeting_id = v_meeting) >= 60 then
    raise exception 'too_many_guests' using errcode = 'P0001';
  end if;

  insert into public.portal_meeting_guests (meeting_id, name, email, secret_hash)
    values (v_meeting, v_name, v_email, private.guest_hash(v_secret))
    returning id into v_id;
  perform private.meet_notify(private.meet_managers(v_meeting), 'meeting_guest', v_meeting,
    jsonb_build_object('title', mt.title, 'name', v_name, 'live', mt.status = 'live'));
  return query select v_id, v_secret;
end;
$$;

/** The guest's heartbeat while waiting or in the room (every ~15 s). */
create or replace function public.portal_meet_guest_status(p_guest uuid, p_secret text)
returns table (status text, meeting_status text, title text, ends_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  g public.portal_meeting_guests := private.guest_row(p_guest, p_secret);
begin
  if g.id is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  update public.portal_meeting_guests set last_ping_at = now()
    where id = g.id and last_ping_at < now() - interval '10 seconds';
  return query select g.status, mt.status, mt.title, mt.ends_at from public.portal_meetings mt where mt.id = g.meeting_id;
end;
$$;

/** Checks that an admitted guest may enter the live room now; the app then mints a LiveKit token. */
create or replace function public.portal_meet_guest_connect(p_guest uuid, p_secret text)
returns table (meeting_id uuid, name text, mute_on_join boolean, title text)
language plpgsql security definer set search_path = '' as $$
declare
  g public.portal_meeting_guests := private.guest_row(p_guest, p_secret);
  mt public.portal_meetings;
begin
  if g.id is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  select * into mt from public.portal_meetings where id = g.meeting_id;
  if g.status <> 'admitted' then raise exception 'not_admitted' using errcode = '42501'; end if;
  if mt.status <> 'live' then raise exception 'not_live' using errcode = 'P0001'; end if;
  update public.portal_meeting_guests set joined_at = coalesce(joined_at, now()), left_at = null, last_ping_at = now()
    where id = g.id;
  return query select g.meeting_id, g.name, mt.mute_on_join, mt.title;
end;
$$;

create or replace function public.portal_meet_guest_leave(p_guest uuid, p_secret text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  g public.portal_meeting_guests := private.guest_row(p_guest, p_secret);
begin
  if g.id is null then return; end if;
  update public.portal_meeting_guests set
    status = case when status = 'waiting' then 'left' else status end,
    left_at = now()
  where id = g.id;
end;
$$;

revoke all on function public.portal_meet_guest_info(text), public.portal_meet_guest_request(text, text, text, boolean),
  public.portal_meet_guest_status(uuid, text), public.portal_meet_guest_connect(uuid, text),
  public.portal_meet_guest_leave(uuid, text) from public;
grant execute on function public.portal_meet_guest_info(text), public.portal_meet_guest_request(text, text, text, boolean),
  public.portal_meet_guest_status(uuid, text), public.portal_meet_guest_connect(uuid, text),
  public.portal_meet_guest_leave(uuid, text) to anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Interviews: a meeting may have no other employee (host + outside guests), so 1-20 people in total.

create or replace function public.portal_meet_create(p_title text, p_agenda text, p_starts_at timestamp with time zone,
  p_ends_at timestamp with time zone, p_members uuid[], p_waiting_room boolean, p_mute_on_join boolean,
  p_screen_share text, p_chat_enabled boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  v_id uuid;
  v_members uuid[] := private.portal_people(p_members, me);
  v_auto boolean;
begin
  if not private.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  perform private.meet_check_fields(p_title, p_agenda, p_starts_at, p_ends_at, p_screen_share);
  if p_starts_at < now() - interval '10 minutes' then raise exception 'invalid_time' using errcode = '22023'; end if;
  if cardinality(v_members) > 19 then raise exception 'invalid_member_count' using errcode = '22023'; end if;
  v_auto := private.is_owner();

  insert into public.portal_meetings (
    title, agenda, host_id, status, starts_at, ends_at, waiting_room, mute_on_join, screen_share, chat_enabled,
    reviewed_by, reviewed_at
  ) values (
    btrim(p_title), btrim(coalesce(p_agenda, '')), me, case when v_auto then 'approved' else 'pending' end,
    p_starts_at, p_ends_at, coalesce(p_waiting_room, true), coalesce(p_mute_on_join, false), p_screen_share,
    coalesce(p_chat_enabled, true), case when v_auto then me end, case when v_auto then now() end
  ) returning id into v_id;

  insert into public.portal_meeting_members (meeting_id, user_id, role, rsvp, admission, added_by)
  values (v_id, me, 'host', 'accepted', 'admitted', me);
  insert into public.portal_meeting_members (meeting_id, user_id, role, added_by)
  select v_id, x, 'participant', me from unnest(v_members) x;

  if v_auto then
    perform private.meet_notify(v_members, 'meeting_invite', v_id, jsonb_build_object('title', btrim(p_title), 'starts_at', p_starts_at));
  else
    perform private.meet_notify(
      array(select id from public.profiles where is_owner and is_active and id <> me), 'meeting_request', v_id,
      jsonb_build_object('title', btrim(p_title), 'starts_at', p_starts_at));
  end if;
  return v_id;
end;
$$;

create or replace function public.portal_meet_members(p_meeting uuid, p_add uuid[], p_remove uuid[])
returns void language plpgsql security definer set search_path = '' as $$
declare
  mt public.portal_meetings;
  me uuid := (select auth.uid());
  v_add uuid[];
  v_total integer;
begin
  select * into mt from public.portal_meetings where id = p_meeting for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not private.meet_can_manage(p_meeting) then raise exception 'forbidden' using errcode = '42501'; end if;
  if mt.status in ('rejected', 'cancelled', 'ended') then raise exception 'meeting_closed' using errcode = 'P0001'; end if;

  delete from public.portal_meeting_members
  where meeting_id = p_meeting and user_id = any (coalesce(p_remove, '{}'::uuid[])) and role <> 'host';

  v_add := array(
    select x from unnest(private.portal_people(p_add, null)) x
    where not exists (select 1 from public.portal_meeting_members m where m.meeting_id = p_meeting and m.user_id = x)
  );
  insert into public.portal_meeting_members (meeting_id, user_id, role, added_by)
  select p_meeting, x, 'participant', me from unnest(v_add) x;

  select count(*) into v_total from public.portal_meeting_members where meeting_id = p_meeting;
  if v_total < 1 or v_total > 20 then raise exception 'invalid_member_count' using errcode = '22023'; end if;

  if mt.status in ('approved', 'live') then
    perform private.meet_notify(v_add, 'meeting_invite', p_meeting, jsonb_build_object('title', mt.title, 'starts_at', mt.starts_at));
  end if;
end;
$$;
