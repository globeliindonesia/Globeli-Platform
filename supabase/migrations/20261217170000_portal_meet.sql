-- Company Portal "Meet": internal video meetings (2026-12-17).
--   * Anyone may request a meeting room; the founder or a co-founder approves or rejects it (their own requests are
--     approved at once). No calls outside an approved meeting.
--   * 2-20 accounts per meeting (host included), schedule, invitations, RSVP, waiting room, host / co-host,
--     per-person rights (speak, camera, share screen), remove from the meeting, lock.
--   * In-meeting chat with files (portal-media meet/<meeting>/<uid>/...), kept as the meeting archive.
--   * Summary, decisions, action items and notes per meeting.
--   * Recordings in the private bucket meet-recordings, started only after every person in the room has agreed.
--     Only the founder (and people the founder grants access to) can open the meeting storage.
-- Audio / video run on LiveKit (SFU); the app mints a LiveKit token only after portal_meet_connect() allows it.

-- 1. Tables ----------------------------------------------------------------------------------------------------
create table public.portal_meetings (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 120),
  agenda text not null default '' check (char_length(agenda) <= 4000),
  host_id uuid references public.profiles (id) on delete set null,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'cancelled', 'live', 'ended')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  waiting_room boolean not null default true,
  mute_on_join boolean not null default false,
  screen_share text not null default 'everyone' check (screen_share in ('everyone', 'hosts')),
  chat_enabled boolean not null default true,
  locked boolean not null default false,
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  review_note text check (char_length(review_note) <= 500),
  started_at timestamptz,
  ended_at timestamptz,
  summary text not null default '' check (char_length(summary) <= 20000),
  summary_updated_by uuid references public.profiles (id) on delete set null,
  summary_updated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint portal_meetings_time_check check (ends_at > starts_at and ends_at <= starts_at + interval '12 hours')
);
comment on table public.portal_meetings is
  'Company Portal meetings (Meet). Written only through portal_meet_* functions.';
create index portal_meetings_starts_idx on public.portal_meetings (starts_at);
create index portal_meetings_status_idx on public.portal_meetings (status);
create index portal_meetings_host_idx on public.portal_meetings (host_id);
create index portal_meetings_reviewed_by_idx on public.portal_meetings (reviewed_by);
create index portal_meetings_summary_by_idx on public.portal_meetings (summary_updated_by);
create trigger portal_meetings_set_updated_at before update on public.portal_meetings
  for each row execute function public.set_updated_at();

create table public.portal_meeting_members (
  meeting_id uuid not null references public.portal_meetings (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'participant' check (role in ('host', 'cohost', 'participant')),
  rsvp text not null default 'pending' check (rsvp in ('pending', 'accepted', 'declined')),
  admission text not null default 'invited' check (admission in ('invited', 'waiting', 'admitted', 'denied', 'removed')),
  can_speak boolean not null default true,
  can_video boolean not null default true,
  can_share boolean not null default true,
  in_room boolean not null default false,
  last_ping_at timestamptz,
  first_joined_at timestamptz,
  last_joined_at timestamptz,
  last_left_at timestamptz,
  seconds_attended integer not null default 0,
  added_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (meeting_id, user_id)
);
comment on table public.portal_meeting_members is
  'Invited accounts per meeting: role, RSVP, waiting-room admission, rights and attendance.';
create index portal_meeting_members_user_idx on public.portal_meeting_members (user_id);
create index portal_meeting_members_added_by_idx on public.portal_meeting_members (added_by);
create trigger portal_meeting_members_set_updated_at before update on public.portal_meeting_members
  for each row execute function public.set_updated_at();

create table public.portal_meeting_messages (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.portal_meetings (id) on delete cascade,
  sender_id uuid references public.profiles (id) on delete set null default auth.uid(),
  body text not null default '' check (char_length(body) <= 4000),
  attachments jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint portal_meeting_messages_content_check
    check (deleted_at is not null or char_length(btrim(body)) > 0 or jsonb_array_length(attachments) > 0)
);
comment on table public.portal_meeting_messages is 'Meeting chat and shared files (the meeting archive).';
create index portal_meeting_messages_meeting_idx on public.portal_meeting_messages (meeting_id, created_at);
create index portal_meeting_messages_sender_idx on public.portal_meeting_messages (sender_id);

create table public.portal_meeting_items (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.portal_meetings (id) on delete cascade,
  kind text not null check (kind in ('decision', 'action', 'note')),
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  assignee_id uuid references public.profiles (id) on delete set null,
  due_date date,
  done boolean not null default false,
  done_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.portal_meeting_items is 'Meeting minutes: decisions, action items (assignee, due date, done) and notes.';
create index portal_meeting_items_meeting_idx on public.portal_meeting_items (meeting_id, created_at);
create index portal_meeting_items_assignee_idx on public.portal_meeting_items (assignee_id);
create index portal_meeting_items_created_by_idx on public.portal_meeting_items (created_by);
create trigger portal_meeting_items_set_updated_at before update on public.portal_meeting_items
  for each row execute function public.set_updated_at();

create table public.portal_meeting_recordings (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.portal_meetings (id) on delete cascade,
  requested_by uuid references public.profiles (id) on delete set null,
  status text not null default 'consent' check (status in ('consent', 'recording', 'ready', 'failed', 'cancelled')),
  title text not null default '',
  host_id uuid references public.profiles (id) on delete set null,
  requested_at timestamptz not null default now(),
  started_at timestamptz,
  ended_at timestamptz,
  duration_seconds integer not null default 0,
  size_bytes bigint not null default 0,
  mime text,
  segments jsonb not null default '[]'::jsonb,
  participants uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.portal_meeting_recordings is
  'Meeting recordings: consent round, then segments [{path, size, seconds}] in the bucket meet-recordings.';
create index portal_meeting_recordings_meeting_idx on public.portal_meeting_recordings (meeting_id);
create index portal_meeting_recordings_requested_by_idx on public.portal_meeting_recordings (requested_by);
create index portal_meeting_recordings_host_idx on public.portal_meeting_recordings (host_id);
create unique index portal_meeting_recordings_active_idx on public.portal_meeting_recordings (meeting_id)
  where status in ('consent', 'recording');
create trigger portal_meeting_recordings_set_updated_at before update on public.portal_meeting_recordings
  for each row execute function public.set_updated_at();

create table public.portal_meeting_consents (
  recording_id uuid not null references public.portal_meeting_recordings (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  accepted boolean not null,
  answered_at timestamptz not null default now(),
  primary key (recording_id, user_id)
);
comment on table public.portal_meeting_consents is 'Each person''s answer before a meeting is recorded.';
create index portal_meeting_consents_user_idx on public.portal_meeting_consents (user_id);

create table public.portal_meet_storage_access (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  granted_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
comment on table public.portal_meet_storage_access is
  'Accounts the founder allowed to open Meeting Storage (recordings). The founder always can.';
create index portal_meet_storage_access_granted_by_idx on public.portal_meet_storage_access (granted_by);

-- Notifications point at the meeting.
alter table public.portal_notifications
  add column meeting_id uuid references public.portal_meetings (id) on delete cascade;
create index portal_notifications_meeting_idx on public.portal_notifications (meeting_id);
alter table public.portal_notifications drop constraint portal_notifications_kind_check;
alter table public.portal_notifications add constraint portal_notifications_kind_check check (kind in (
  'post_mention', 'post_tag', 'post_comment', 'comment_reply', 'comment_mention', 'post_reaction',
  'comment_reaction', 'message_mention', 'story_reaction', 'profile_request', 'profile_reviewed',
  'announcement', 'kudos',
  'meeting_request', 'meeting_reviewed', 'meeting_invite', 'meeting_updated', 'meeting_started',
  'meeting_cancelled', 'meeting_action'
));

-- 2. Helpers ---------------------------------------------------------------------------------------------------
create or replace function private.meet_role(p_meeting uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select m.role from public.portal_meeting_members m
  where m.meeting_id = p_meeting and m.user_id = (select auth.uid());
$$;

-- Members see their meetings; pimpinan see every meeting (they approve them).
create or replace function private.meet_can_see(p_meeting uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_staff() and (private.is_owner() or private.meet_role(p_meeting) is not null);
$$;

-- Host, co-host, or pimpinan.
create or replace function private.meet_can_manage(p_meeting uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_staff() and (private.is_owner() or coalesce(private.meet_role(p_meeting) in ('host', 'cohost'), false));
$$;

create or replace function private.meet_can_view_recordings()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_founder()
    or (private.is_staff() and exists (select 1 from public.portal_meet_storage_access a where a.user_id = (select auth.uid())));
$$;

create or replace function private.meet_notify(p_users uuid[], p_kind text, p_meeting uuid, p_data jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.portal_notifications (user_id, actor_id, kind, meeting_id, data)
  select x, (select auth.uid()), p_kind, p_meeting, coalesce(p_data, '{}'::jsonb)
  from unnest(private.portal_people(p_users, (select auth.uid()))) x;
$$;

create or replace function private.meet_member_ids(p_meeting uuid)
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(user_id), '{}'::uuid[]) from public.portal_meeting_members where meeting_id = p_meeting;
$$;

-- Closes an open attendance stretch (counted up to the last heartbeat + 60 s, so a closed tab stops counting).
create or replace function private.meet_leave_row(p_meeting uuid, p_user uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.portal_meeting_members set
    in_room = false,
    last_left_at = least(now(), coalesce(last_ping_at, now()) + interval '60 seconds'),
    seconds_attended = seconds_attended + greatest(0, extract(epoch from
      least(now(), coalesce(last_ping_at, now()) + interval '60 seconds') - coalesce(last_joined_at, now()))::integer)
  where meeting_id = p_meeting and user_id = p_user and in_room;
$$;

-- Chat and meeting files: members who were not removed, while the meeting is approved or live.
create or replace function private.meet_can_chat(p_meeting uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_staff() and exists (
    select 1 from public.portal_meeting_members m
    join public.portal_meetings mt on mt.id = m.meeting_id
    where m.meeting_id = p_meeting and m.user_id = (select auth.uid())
      and m.admission not in ('removed', 'denied')
      and mt.status in ('approved', 'live')
      and (mt.chat_enabled or m.role in ('host', 'cohost'))
  );
$$;

-- Housekeeping for one meeting (or every live meeting when p_meeting is null):
--   * people whose room page stopped sending heartbeats for 2 minutes leave the room;
--   * a recording whose recorder left the room 2+ minutes ago is closed (ready if it has segments);
--   * an unanswered consent round older than 10 minutes is cancelled;
--   * a live meeting past its end time with nobody in the room ends.
create or replace function private.meet_sweep(p_meeting uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  for r in
    select m.meeting_id, m.user_id from public.portal_meeting_members m
    join public.portal_meetings mt on mt.id = m.meeting_id
    where (p_meeting is null or m.meeting_id = p_meeting) and mt.status = 'live'
      and m.in_room and coalesce(m.last_ping_at, m.last_joined_at, now()) < now() - interval '2 minutes'
  loop
    perform private.meet_leave_row(r.meeting_id, r.user_id);
  end loop;

  update public.portal_meeting_recordings rec set
    status = case when jsonb_array_length(rec.segments) > 0 then 'ready' else 'failed' end,
    ended_at = now(),
    participants = array(select c.user_id from public.portal_meeting_consents c where c.recording_id = rec.id and c.accepted)
  where (p_meeting is null or rec.meeting_id = p_meeting) and rec.status = 'recording'
    and rec.updated_at < now() - interval '2 minutes'
    and not exists (
      select 1 from public.portal_meeting_members m
      where m.meeting_id = rec.meeting_id and m.user_id = rec.requested_by and m.in_room
    );

  update public.portal_meeting_recordings set status = 'cancelled'
  where (p_meeting is null or meeting_id = p_meeting) and status = 'consent' and requested_at < now() - interval '10 minutes';

  update public.portal_meetings mt set status = 'ended', ended_at = now(), locked = false
  where (p_meeting is null or mt.id = p_meeting) and mt.status = 'live' and now() > mt.ends_at
    and not exists (select 1 from public.portal_meeting_members m where m.meeting_id = mt.id and m.in_room)
    and not exists (select 1 from public.portal_meeting_recordings rec where rec.meeting_id = mt.id and rec.status = 'recording');
  update public.portal_meeting_members m set admission = 'invited'
  from public.portal_meetings mt
  where mt.id = m.meeting_id and mt.status = 'ended' and m.admission = 'waiting'
    and (p_meeting is null or m.meeting_id = p_meeting);
  update public.portal_meeting_recordings rec set status = 'cancelled'
  from public.portal_meetings mt
  where mt.id = rec.meeting_id and mt.status = 'ended' and rec.status = 'consent'
    and (p_meeting is null or rec.meeting_id = p_meeting);
end;
$$;

-- Called by the meeting list so abandoned rooms close even when nobody opens them again.
create or replace function public.portal_meet_sweep()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  perform private.meet_sweep(null);
end;
$$;

-- 3. Row level security ----------------------------------------------------------------------------------------
alter table public.portal_meetings enable row level security;
alter table public.portal_meeting_members enable row level security;
alter table public.portal_meeting_messages enable row level security;
alter table public.portal_meeting_items enable row level security;
alter table public.portal_meeting_recordings enable row level security;
alter table public.portal_meeting_consents enable row level security;
alter table public.portal_meet_storage_access enable row level security;

create policy "Members and pimpinan read meetings" on public.portal_meetings
  for select to authenticated using ((select private.meet_can_see(id)));
create policy "Members and pimpinan read meeting members" on public.portal_meeting_members
  for select to authenticated using ((select private.meet_can_see(meeting_id)));

create policy "Members read meeting chat" on public.portal_meeting_messages
  for select to authenticated using ((select private.meet_can_see(meeting_id)));
create policy "Members write meeting chat" on public.portal_meeting_messages
  for insert to authenticated with check (sender_id = (select auth.uid()) and (select private.meet_can_chat(meeting_id)));
create policy "Senders delete own meeting messages" on public.portal_meeting_messages
  for update to authenticated using (sender_id = (select auth.uid())) with check (sender_id = (select auth.uid()));

create policy "Members read meeting minutes" on public.portal_meeting_items
  for select to authenticated using ((select private.meet_can_see(meeting_id)));
create policy "Hosts add meeting minutes" on public.portal_meeting_items
  for insert to authenticated with check ((select private.meet_can_manage(meeting_id)) and created_by = (select auth.uid()));
create policy "Hosts and assignees update meeting minutes" on public.portal_meeting_items
  for update to authenticated
  using ((select private.meet_can_manage(meeting_id)) or assignee_id = (select auth.uid()))
  with check ((select private.meet_can_manage(meeting_id)) or assignee_id = (select auth.uid()));
create policy "Hosts delete meeting minutes" on public.portal_meeting_items
  for delete to authenticated using ((select private.meet_can_manage(meeting_id)));

create policy "Members and storage viewers read recordings" on public.portal_meeting_recordings
  for select to authenticated
  using ((select private.meet_can_see(meeting_id)) or (select private.meet_can_view_recordings()));
create policy "Members read recording consents" on public.portal_meeting_consents
  for select to authenticated using (
    exists (select 1 from public.portal_meeting_recordings r where r.id = recording_id and (select private.meet_can_see(r.meeting_id)))
  );
create policy "Founder and grantees read storage access" on public.portal_meet_storage_access
  for select to authenticated using ((select private.is_founder()) or user_id = (select auth.uid()));

-- 4. Guards ----------------------------------------------------------------------------------------------------
-- Chat: files only under meet/<meeting>/<sender>/; an update can only delete (clears the content).
create or replace function private.portal_meeting_message_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if not private.portal_valid_attachments(new.attachments, 'meet/' || new.meeting_id || '/' || new.sender_id || '/', 10) then
      raise exception 'invalid_attachments' using errcode = '22023';
    end if;
    new.created_at := now();
    new.deleted_at := null;
    return new;
  end if;
  if new.meeting_id <> old.meeting_id or new.sender_id is distinct from old.sender_id or new.created_at <> old.created_at then
    raise exception 'immutable' using errcode = '22023';
  end if;
  new.deleted_at := coalesce(old.deleted_at, case when new.deleted_at is not null then now() end);
  if new.deleted_at is not null then
    new.body := '';
    new.attachments := '[]'::jsonb;
  else
    new.body := old.body;
    new.attachments := old.attachments;
  end if;
  return new;
end;
$$;
create trigger portal_meeting_message_guard before insert or update on public.portal_meeting_messages
  for each row execute function private.portal_meeting_message_guard();

-- Minutes: assignees must be members; someone who is only the assignee can only tick "done".
create or replace function private.portal_meeting_item_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.body := btrim(new.body);
  if new.assignee_id is not null and not exists (
    select 1 from public.portal_meeting_members m where m.meeting_id = new.meeting_id and m.user_id = new.assignee_id
  ) then
    raise exception 'invalid_assignee' using errcode = '22023';
  end if;
  if new.kind <> 'action' then
    new.assignee_id := null;
    new.due_date := null;
    new.done := false;
  end if;
  if tg_op = 'UPDATE' then
    if new.meeting_id <> old.meeting_id or new.created_by is distinct from old.created_by or new.created_at <> old.created_at then
      raise exception 'immutable' using errcode = '22023';
    end if;
    if not private.meet_can_manage(old.meeting_id) then
      new.kind := old.kind;
      new.body := old.body;
      new.assignee_id := old.assignee_id;
      new.due_date := old.due_date;
    end if;
  end if;
  new.done_at := case when new.done then coalesce(case when tg_op = 'UPDATE' then old.done_at end, now()) end;
  return new;
end;
$$;
create trigger portal_meeting_item_guard before insert or update on public.portal_meeting_items
  for each row execute function private.portal_meeting_item_guard();

-- 5. Notifications ---------------------------------------------------------------------------------------------

-- New or reassigned action items notify the assignee.
create or replace function private.portal_notify_meeting_item()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.kind = 'action' and new.assignee_id is not null
     and (tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id) then
    perform private.meet_notify(array[new.assignee_id], 'meeting_action', new.meeting_id,
      jsonb_build_object('excerpt', private.portal_excerpt(new.body), 'due', new.due_date));
  end if;
  return null;
end;
$$;
create trigger portal_notify_meeting_item after insert or update of assignee_id on public.portal_meeting_items
  for each row execute function private.portal_notify_meeting_item();

-- Badge: pending profile changes and pending meeting requests for pimpinan.
create or replace function public.portal_unread_counts()
returns table (chats integer, notifications integer, approvals integer)
language sql
stable
set search_path = ''
as $$
  select
    (select count(*)::integer from public.portal_conversation_members me
     where me.user_id = (select auth.uid()) and exists (
       select 1 from public.portal_messages x
       where x.conversation_id = me.conversation_id and x.created_at > me.last_read_at and x.kind = 'text'
         and x.sender_id is distinct from (select auth.uid()) and x.deleted_at is null)),
    (select count(*)::integer from public.portal_notifications n where n.user_id = (select auth.uid()) and n.read_at is null),
    (case when (select private.is_owner())
      then (select count(*)::integer from public.profile_change_requests r where r.status = 'pending')
         + (select count(*)::integer from public.portal_meetings mt where mt.status = 'pending')
      else 0 end);
$$;

-- 6. Meeting lifecycle -----------------------------------------------------------------------------------------
create or replace function private.meet_check_fields(p_title text, p_agenda text, p_starts timestamptz, p_ends timestamptz, p_screen_share text)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_title is null or char_length(btrim(p_title)) not between 3 and 120 then raise exception 'invalid_title' using errcode = '22023'; end if;
  if char_length(coalesce(p_agenda, '')) > 4000 then raise exception 'invalid_agenda' using errcode = '22023'; end if;
  if p_starts is null or p_ends is null or p_ends <= p_starts or p_ends > p_starts + interval '12 hours' then
    raise exception 'invalid_time' using errcode = '22023';
  end if;
  if p_screen_share not in ('everyone', 'hosts') then raise exception 'invalid_settings' using errcode = '22023'; end if;
end;
$$;

-- Request (or, for pimpinan, create) a meeting with 1-19 other people.
create or replace function public.portal_meet_create(
  p_title text,
  p_agenda text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_members uuid[],
  p_waiting_room boolean,
  p_mute_on_join boolean,
  p_screen_share text,
  p_chat_enabled boolean
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  v_id uuid;
  v_members uuid[] := private.portal_people(p_members, me);
  v_owner boolean := private.is_owner();
begin
  if not private.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  perform private.meet_check_fields(p_title, p_agenda, p_starts_at, p_ends_at, p_screen_share);
  if p_starts_at < now() - interval '10 minutes' then raise exception 'invalid_time' using errcode = '22023'; end if;
  if cardinality(v_members) < 1 or cardinality(v_members) > 19 then raise exception 'invalid_member_count' using errcode = '22023'; end if;

  insert into public.portal_meetings (
    title, agenda, host_id, status, starts_at, ends_at, waiting_room, mute_on_join, screen_share, chat_enabled,
    reviewed_by, reviewed_at
  ) values (
    btrim(p_title), btrim(coalesce(p_agenda, '')), me, case when v_owner then 'approved' else 'pending' end,
    p_starts_at, p_ends_at, coalesce(p_waiting_room, true), coalesce(p_mute_on_join, false), p_screen_share,
    coalesce(p_chat_enabled, true), case when v_owner then me end, case when v_owner then now() end
  ) returning id into v_id;

  insert into public.portal_meeting_members (meeting_id, user_id, role, rsvp, admission, added_by)
  values (v_id, me, 'host', 'accepted', 'admitted', me);
  insert into public.portal_meeting_members (meeting_id, user_id, role, added_by)
  select v_id, x, 'participant', me from unnest(v_members) x;

  if v_owner then
    perform private.meet_notify(v_members, 'meeting_invite', v_id, jsonb_build_object('title', btrim(p_title), 'starts_at', p_starts_at));
  else
    perform private.meet_notify(
      (select coalesce(array_agg(id), '{}'::uuid[]) from public.profiles where is_owner and is_active),
      'meeting_request', v_id, jsonb_build_object('title', btrim(p_title), 'starts_at', p_starts_at)
    );
  end if;
  return v_id;
end;
$$;

create or replace function public.portal_meet_update(
  p_meeting uuid,
  p_title text,
  p_agenda text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_waiting_room boolean,
  p_mute_on_join boolean,
  p_screen_share text,
  p_chat_enabled boolean,
  p_locked boolean
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  mt public.portal_meetings;
begin
  select * into mt from public.portal_meetings where id = p_meeting for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not private.meet_can_manage(p_meeting) then raise exception 'forbidden' using errcode = '42501'; end if;
  if mt.status in ('rejected', 'cancelled', 'ended') then raise exception 'meeting_closed' using errcode = 'P0001'; end if;
  perform private.meet_check_fields(p_title, p_agenda, p_starts_at, p_ends_at, p_screen_share);

  update public.portal_meetings set
    title = btrim(p_title),
    agenda = btrim(coalesce(p_agenda, '')),
    starts_at = p_starts_at,
    ends_at = p_ends_at,
    waiting_room = coalesce(p_waiting_room, waiting_room),
    mute_on_join = coalesce(p_mute_on_join, mute_on_join),
    screen_share = p_screen_share,
    chat_enabled = coalesce(p_chat_enabled, chat_enabled),
    locked = coalesce(p_locked, locked)
  where id = p_meeting;

  if mt.status in ('approved', 'live') and (mt.starts_at <> p_starts_at or mt.ends_at <> p_ends_at or mt.title <> btrim(p_title)) then
    perform private.meet_notify(private.meet_member_ids(p_meeting), 'meeting_updated', p_meeting,
      jsonb_build_object('title', btrim(p_title), 'starts_at', p_starts_at));
  end if;
end;
$$;

create or replace function public.portal_meet_review(p_meeting uuid, p_approve boolean, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  mt public.portal_meetings;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not private.is_owner() then raise exception 'forbidden' using errcode = '42501'; end if;
  if char_length(v_note) > 500 then raise exception 'invalid_note' using errcode = '22023'; end if;
  select * into mt from public.portal_meetings where id = p_meeting for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if mt.status <> 'pending' then raise exception 'already_reviewed' using errcode = 'P0001'; end if;

  update public.portal_meetings set
    status = case when p_approve then 'approved' else 'rejected' end,
    reviewed_by = (select auth.uid()),
    reviewed_at = now(),
    review_note = v_note
  where id = p_meeting;

  perform private.meet_notify(array[mt.host_id], 'meeting_reviewed', p_meeting,
    jsonb_build_object('title', mt.title, 'approved', p_approve, 'note', v_note));
  if p_approve then
    perform private.meet_notify(
      array(select user_id from public.portal_meeting_members where meeting_id = p_meeting and role <> 'host'),
      'meeting_invite', p_meeting, jsonb_build_object('title', mt.title, 'starts_at', mt.starts_at));
  end if;
end;
$$;

create or replace function public.portal_meet_cancel(p_meeting uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  mt public.portal_meetings;
begin
  select * into mt from public.portal_meetings where id = p_meeting for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not (private.is_owner() or private.meet_role(p_meeting) = 'host') then raise exception 'forbidden' using errcode = '42501'; end if;
  if mt.status not in ('pending', 'approved') then raise exception 'meeting_closed' using errcode = 'P0001'; end if;
  update public.portal_meetings set status = 'cancelled' where id = p_meeting;
  perform private.meet_notify(private.meet_member_ids(p_meeting), 'meeting_cancelled', p_meeting, jsonb_build_object('title', mt.title));
end;
$$;

-- Add / remove invitees (2-20 people in total, the host stays).
create or replace function public.portal_meet_members(p_meeting uuid, p_add uuid[], p_remove uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
  if v_total < 2 or v_total > 20 then raise exception 'invalid_member_count' using errcode = '22023'; end if;

  if mt.status in ('approved', 'live') then
    perform private.meet_notify(v_add, 'meeting_invite', p_meeting, jsonb_build_object('title', mt.title, 'starts_at', mt.starts_at));
  end if;
end;
$$;

create or replace function public.portal_meet_set_role(p_meeting uuid, p_user uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (private.is_owner() or private.meet_role(p_meeting) = 'host') then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_role not in ('cohost', 'participant') then raise exception 'invalid_role' using errcode = '22023'; end if;
  update public.portal_meeting_members set role = p_role
  where meeting_id = p_meeting and user_id = p_user and role <> 'host';
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
end;
$$;

create or replace function public.portal_meet_set_rights(p_meeting uuid, p_user uuid, p_can_speak boolean, p_can_video boolean, p_can_share boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.meet_can_manage(p_meeting) then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.portal_meeting_members set
    can_speak = coalesce(p_can_speak, can_speak),
    can_video = coalesce(p_can_video, can_video),
    can_share = coalesce(p_can_share, can_share)
  where meeting_id = p_meeting and user_id = p_user and role <> 'host'
    and (role = 'participant' or private.is_owner() or private.meet_role(p_meeting) = 'host');
  if not found then raise exception 'forbidden' using errcode = '42501'; end if;
end;
$$;

create or replace function public.portal_meet_rsvp(p_meeting uuid, p_rsvp text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_rsvp not in ('accepted', 'declined') then raise exception 'invalid_rsvp' using errcode = '22023'; end if;
  update public.portal_meeting_members set rsvp = p_rsvp
  where meeting_id = p_meeting and user_id = (select auth.uid()) and role <> 'host';
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
end;
$$;

create or replace function public.portal_meet_start(p_meeting uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  mt public.portal_meetings;
begin
  select * into mt from public.portal_meetings where id = p_meeting for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if coalesce(private.meet_role(p_meeting) not in ('host', 'cohost'), true) or not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if mt.status = 'live' then return; end if;
  if mt.status <> 'approved' then raise exception 'not_approved' using errcode = 'P0001'; end if;
  update public.portal_meetings set status = 'live', started_at = now() where id = p_meeting;
  perform private.meet_notify(private.meet_member_ids(p_meeting), 'meeting_started', p_meeting, jsonb_build_object('title', mt.title));
end;
$$;

create or replace function public.portal_meet_end(p_meeting uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  if not (private.is_owner() or coalesce(private.meet_role(p_meeting) in ('host', 'cohost'), false)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.portal_meetings set status = 'ended', ended_at = now(), locked = false
  where id = p_meeting and status = 'live';
  if not found then raise exception 'not_live' using errcode = 'P0001'; end if;
  for r in select user_id from public.portal_meeting_members where meeting_id = p_meeting and in_room loop
    perform private.meet_leave_row(p_meeting, r.user_id);
  end loop;
  update public.portal_meeting_members set admission = 'invited'
  where meeting_id = p_meeting and admission = 'waiting';
  update public.portal_meeting_recordings set status = 'cancelled' where meeting_id = p_meeting and status = 'consent';
end;
$$;

-- Ask to enter: 'not_started' | 'admitted' | 'waiting' | 'removed' | 'locked'.
create or replace function public.portal_meet_join(p_meeting uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  mt public.portal_meetings;
  m public.portal_meeting_members;
begin
  if not private.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into mt from public.portal_meetings where id = p_meeting;
  select * into m from public.portal_meeting_members where meeting_id = p_meeting and user_id = (select auth.uid()) for update;
  if mt.id is null or m.user_id is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  if mt.status in ('pending', 'rejected', 'cancelled', 'ended') then raise exception 'meeting_closed' using errcode = 'P0001'; end if;
  if mt.status = 'approved' then return 'not_started'; end if;
  if m.role in ('host', 'cohost') then
    update public.portal_meeting_members set admission = 'admitted' where meeting_id = p_meeting and user_id = m.user_id;
    return 'admitted';
  end if;
  if m.admission = 'removed' then return 'removed'; end if;
  if m.admission = 'admitted' then return 'admitted'; end if;
  if mt.locked then return 'locked'; end if;
  update public.portal_meeting_members
    set admission = case when mt.waiting_room then 'waiting' else 'admitted' end
  where meeting_id = p_meeting and user_id = m.user_id;
  return case when mt.waiting_room then 'waiting' else 'admitted' end;
end;
$$;

create or replace function public.portal_meet_admit(p_meeting uuid, p_users uuid[], p_admit boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.meet_can_manage(p_meeting) then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.portal_meeting_members
    set admission = case when p_admit then 'admitted' else 'denied' end
  where meeting_id = p_meeting and user_id = any (coalesce(p_users, '{}'::uuid[])) and admission = 'waiting';
end;
$$;

-- Remove someone from the running meeting (they can come back only if a host lets them in again).
create or replace function public.portal_meet_remove(p_meeting uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.meet_can_manage(p_meeting) then raise exception 'forbidden' using errcode = '42501'; end if;
  perform private.meet_leave_row(p_meeting, p_user);
  update public.portal_meeting_members set admission = 'removed'
  where meeting_id = p_meeting and user_id = p_user and role <> 'host'
    and (role = 'participant' or private.is_owner() or private.meet_role(p_meeting) = 'host');
  if not found then raise exception 'forbidden' using errcode = '42501'; end if;
end;
$$;

create or replace function public.portal_meet_readmit(p_meeting uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.meet_can_manage(p_meeting) then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.portal_meeting_members set admission = 'admitted'
  where meeting_id = p_meeting and user_id = p_user and admission in ('removed', 'denied');
end;
$$;

-- Attendance: the room page reports entering and leaving.
create or replace function public.portal_meet_presence(p_meeting uuid, p_in_room boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  mt public.portal_meetings;
begin
  select * into mt from public.portal_meetings where id = p_meeting;
  if not found or private.meet_role(p_meeting) is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  if p_in_room then
    -- Also the heartbeat: the room page calls this every 45 seconds.
    if mt.status <> 'live' then raise exception 'not_live' using errcode = 'P0001'; end if;
    update public.portal_meeting_members set
      in_room = true,
      last_ping_at = now(),
      last_joined_at = case when in_room then last_joined_at else now() end,
      first_joined_at = coalesce(first_joined_at, now())
    where meeting_id = p_meeting and user_id = me and (admission = 'admitted' or role in ('host', 'cohost'));
    if not found then raise exception 'not_admitted' using errcode = '42501'; end if;
  else
    perform private.meet_leave_row(p_meeting, me);
  end if;
  perform private.meet_sweep(p_meeting);
end;
$$;

-- What the LiveKit token may allow. Raises if the caller may not be in the room right now.
create or replace function public.portal_meet_connect(p_meeting uuid)
returns table (
  role text, can_speak boolean, can_video boolean, can_share boolean, mute_on_join boolean,
  name text, code text, title text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  mt public.portal_meetings;
  m public.portal_meeting_members;
  rec public.portal_meeting_recordings;
begin
  if not private.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into mt from public.portal_meetings where id = p_meeting;
  select * into m from public.portal_meeting_members where meeting_id = p_meeting and user_id = me;
  if mt.id is null or m.user_id is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  if mt.status <> 'live' then raise exception 'not_live' using errcode = 'P0001'; end if;
  if m.role = 'participant' and m.admission <> 'admitted' then raise exception 'not_admitted' using errcode = '42501'; end if;
  perform private.meet_sweep(p_meeting);
  select * into rec from public.portal_meeting_recordings r where r.meeting_id = p_meeting and r.status = 'recording';
  if rec.id is not null and not exists (
    select 1 from public.portal_meeting_consents c where c.recording_id = rec.id and c.user_id = me and c.accepted
  ) then
    raise exception 'consent_required' using errcode = 'P0001';
  end if;
  return query
    select m.role, m.can_speak or m.role <> 'participant', m.can_video or m.role <> 'participant',
      (m.can_share and mt.screen_share = 'everyone') or m.role <> 'participant',
      mt.mute_on_join, private.portal_name(me), p.employee_code, mt.title
    from public.profiles p where p.id = me;
end;
$$;

create or replace function public.portal_meet_save_summary(p_meeting uuid, p_summary text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.meet_can_manage(p_meeting) then raise exception 'forbidden' using errcode = '42501'; end if;
  if char_length(coalesce(p_summary, '')) > 20000 then raise exception 'invalid_summary' using errcode = '22023'; end if;
  update public.portal_meetings set
    summary = coalesce(p_summary, ''),
    summary_updated_by = (select auth.uid()),
    summary_updated_at = now()
  where id = p_meeting;
end;
$$;

-- 7. Recording -------------------------------------------------------------------------------------------------
create or replace function public.portal_meet_record_request(p_meeting uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  mt public.portal_meetings;
  v_id uuid;
begin
  select * into mt from public.portal_meetings where id = p_meeting;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if coalesce(private.meet_role(p_meeting) not in ('host', 'cohost'), true) then raise exception 'forbidden' using errcode = '42501'; end if;
  if mt.status <> 'live' then raise exception 'not_live' using errcode = 'P0001'; end if;
  perform private.meet_sweep(p_meeting);
  if exists (select 1 from public.portal_meeting_recordings where meeting_id = p_meeting and status in ('consent', 'recording')) then
    raise exception 'recording_active' using errcode = 'P0001';
  end if;
  insert into public.portal_meeting_recordings (meeting_id, requested_by, title, host_id)
  values (p_meeting, (select auth.uid()), mt.title, mt.host_id)
  returning id into v_id;
  insert into public.portal_meeting_consents (recording_id, user_id, accepted) values (v_id, (select auth.uid()), true);
  return v_id;
end;
$$;

create or replace function public.portal_meet_record_consent(p_recording uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  rec public.portal_meeting_recordings;
begin
  select * into rec from public.portal_meeting_recordings where id = p_recording;
  if not found or private.meet_role(rec.meeting_id) is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  if rec.status not in ('consent', 'recording') then raise exception 'recording_closed' using errcode = 'P0001'; end if;
  insert into public.portal_meeting_consents (recording_id, user_id, accepted)
  values (p_recording, (select auth.uid()), coalesce(p_accept, false))
  on conflict (recording_id, user_id) do update set accepted = excluded.accepted, answered_at = now();
end;
$$;

-- Starts once everyone in the room said yes.
create or replace function public.portal_meet_record_start(p_recording uuid, p_mime text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  rec public.portal_meeting_recordings;
begin
  select * into rec from public.portal_meeting_recordings where id = p_recording for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if rec.requested_by is distinct from (select auth.uid()) then raise exception 'forbidden' using errcode = '42501'; end if;
  if rec.status <> 'consent' then raise exception 'recording_closed' using errcode = 'P0001'; end if;
  if p_mime !~ '^video/(webm|mp4)' then raise exception 'invalid_mime' using errcode = '22023'; end if;
  perform private.meet_sweep(rec.meeting_id);
  if exists (
    select 1 from public.portal_meeting_members m
    join public.portal_meeting_consents c on c.recording_id = p_recording and c.user_id = m.user_id
    where m.meeting_id = rec.meeting_id and m.in_room and not c.accepted
  ) then
    raise exception 'consent_declined' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.portal_meeting_members m
    where m.meeting_id = rec.meeting_id and m.in_room
      and not exists (select 1 from public.portal_meeting_consents c where c.recording_id = p_recording and c.user_id = m.user_id)
  ) then
    raise exception 'consent_pending' using errcode = 'P0001';
  end if;
  update public.portal_meeting_recordings set status = 'recording', started_at = now(), mime = left(p_mime, 80)
  where id = p_recording;
end;
$$;

create or replace function public.portal_meet_record_cancel(p_recording uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  rec public.portal_meeting_recordings;
begin
  select * into rec from public.portal_meeting_recordings where id = p_recording for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not (rec.requested_by = (select auth.uid()) or private.meet_can_manage(rec.meeting_id)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.portal_meeting_recordings set status = 'cancelled' where id = p_recording and status = 'consent';
end;
$$;

-- The recorder uploads a finished segment, then registers it here.
create or replace function public.portal_meet_record_segment(p_recording uuid, p_path text, p_seconds numeric)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  rec public.portal_meeting_recordings;
  v_size bigint;
begin
  select * into rec from public.portal_meeting_recordings where id = p_recording for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if rec.requested_by is distinct from (select auth.uid()) then raise exception 'forbidden' using errcode = '42501'; end if;
  if rec.status <> 'recording' then raise exception 'recording_closed' using errcode = 'P0001'; end if;
  if not starts_with(p_path, rec.meeting_id || '/' || rec.id || '/') or p_path ~ '\.\.' then
    raise exception 'invalid_path' using errcode = '22023';
  end if;
  select coalesce((o.metadata ->> 'size')::bigint, 0) into v_size
  from storage.objects o where o.bucket_id = 'meet-recordings' and o.name = p_path;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  update public.portal_meeting_recordings set
    segments = segments || jsonb_build_array(jsonb_build_object('path', p_path, 'size', v_size, 'seconds', round(greatest(p_seconds, 0), 1))),
    size_bytes = size_bytes + v_size,
    duration_seconds = duration_seconds + greatest(round(p_seconds), 0)::integer
  where id = p_recording;
end;
$$;

create or replace function public.portal_meet_record_stop(p_recording uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  rec public.portal_meeting_recordings;
begin
  select * into rec from public.portal_meeting_recordings where id = p_recording for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not (rec.requested_by = (select auth.uid()) or private.meet_can_manage(rec.meeting_id)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if rec.status <> 'recording' then return; end if;
  update public.portal_meeting_recordings set
    status = case when jsonb_array_length(segments) > 0 then 'ready' else 'failed' end,
    ended_at = now(),
    participants = array(
      select c.user_id from public.portal_meeting_consents c where c.recording_id = p_recording and c.accepted
    )
  where id = p_recording;
end;
$$;

create or replace function public.portal_meet_record_delete(p_recording uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_founder() then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.portal_meeting_recordings where id = p_recording and status not in ('consent', 'recording');
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
end;
$$;

create or replace function public.portal_meet_storage_grant(p_user uuid, p_grant boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_founder() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_grant then
    if not exists (select 1 from public.profiles where id = p_user and is_active and rank <> 'founder') then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    insert into public.portal_meet_storage_access (user_id, granted_by) values (p_user, (select auth.uid()))
    on conflict (user_id) do nothing;
  else
    delete from public.portal_meet_storage_access where user_id = p_user;
  end if;
end;
$$;

-- 8. Storage ---------------------------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('meet-recordings', 'meet-recordings', false, 52428800, array['video/webm', 'video/mp4'])
on conflict (id) do nothing;

-- <meeting>/<recording>/<n>.webm: only the person recording, only while recording.
create or replace function private.meet_recording_upload(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  parts text[] := string_to_array(p_name, '/');
begin
  if cardinality(parts) <> 3 or parts[1] !~ '^[0-9a-f-]{36}$' or parts[2] !~ '^[0-9a-f-]{36}$'
     or parts[3] !~ '^[0-9]{1,4}\.(webm|mp4)$' then
    return false;
  end if;
  return exists (
    select 1 from public.portal_meeting_recordings r
    where r.id = parts[2]::uuid and r.meeting_id = parts[1]::uuid
      and r.status = 'recording' and r.requested_by = (select auth.uid())
  );
end;
$$;

create policy "Recorder uploads meeting recordings" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'meet-recordings' and private.meet_recording_upload(name));
create policy "Storage viewers read meeting recordings" on storage.objects
  for select to authenticated
  using (bucket_id = 'meet-recordings' and (select private.meet_can_view_recordings()));
create policy "Founder deletes meeting recordings" on storage.objects
  for delete to authenticated
  using (bucket_id = 'meet-recordings' and (select private.is_founder()));

-- Meeting files in portal-media: meet/<meeting>/<uid>/<file>.
create or replace function private.portal_media_access(p_name text, p_write boolean)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  parts text[] := string_to_array(p_name, '/');
  me text := (select auth.uid())::text;
begin
  if me is null or not private.is_staff() or p_name ~ '\.\.' then return false; end if;
  if parts[1] in ('feed', 'stories') then
    return not p_write or (parts[2] = me and cardinality(parts) = 3);
  end if;
  if parts[1] = 'chat' and parts[2] ~ '^[0-9a-f-]{36}$' then
    return private.is_conversation_member(parts[2]::uuid)
      and (not p_write or (parts[3] = me and cardinality(parts) = 4));
  end if;
  if parts[1] = 'meet' and parts[2] ~ '^[0-9a-f-]{36}$' then
    if not p_write then return private.meet_can_see(parts[2]::uuid); end if;
    return parts[3] = me and cardinality(parts) = 4 and private.meet_can_chat(parts[2]::uuid);
  end if;
  return false;
end;
$$;

-- 9. Realtime --------------------------------------------------------------------------------------------------
alter publication supabase_realtime add table
  public.portal_meetings,
  public.portal_meeting_members,
  public.portal_meeting_messages,
  public.portal_meeting_items,
  public.portal_meeting_recordings,
  public.portal_meeting_consents;

-- 10. Grants ---------------------------------------------------------------------------------------------------
revoke execute on function
  private.meet_notify(uuid[], text, uuid, jsonb),
  private.meet_leave_row(uuid, uuid),
  private.meet_member_ids(uuid),
  private.meet_sweep(uuid),
  private.meet_check_fields(text, text, timestamptz, timestamptz, text)
  from public, anon, authenticated;
revoke execute on function
  private.meet_role(uuid),
  private.meet_can_see(uuid),
  private.meet_can_manage(uuid),
  private.meet_can_view_recordings(),
  private.meet_recording_upload(text),
  private.meet_can_chat(uuid)
  from public, anon;
grant execute on function
  private.meet_role(uuid),
  private.meet_can_see(uuid),
  private.meet_can_manage(uuid),
  private.meet_can_view_recordings(),
  private.meet_recording_upload(text),
  private.meet_can_chat(uuid)
  to authenticated;

revoke execute on function
  public.portal_meet_create(text, text, timestamptz, timestamptz, uuid[], boolean, boolean, text, boolean),
  public.portal_meet_update(uuid, text, text, timestamptz, timestamptz, boolean, boolean, text, boolean, boolean),
  public.portal_meet_review(uuid, boolean, text),
  public.portal_meet_cancel(uuid),
  public.portal_meet_members(uuid, uuid[], uuid[]),
  public.portal_meet_set_role(uuid, uuid, text),
  public.portal_meet_set_rights(uuid, uuid, boolean, boolean, boolean),
  public.portal_meet_rsvp(uuid, text),
  public.portal_meet_start(uuid),
  public.portal_meet_end(uuid),
  public.portal_meet_join(uuid),
  public.portal_meet_admit(uuid, uuid[], boolean),
  public.portal_meet_remove(uuid, uuid),
  public.portal_meet_readmit(uuid, uuid),
  public.portal_meet_presence(uuid, boolean),
  public.portal_meet_connect(uuid),
  public.portal_meet_save_summary(uuid, text),
  public.portal_meet_record_request(uuid),
  public.portal_meet_record_consent(uuid, boolean),
  public.portal_meet_record_start(uuid, text),
  public.portal_meet_record_cancel(uuid),
  public.portal_meet_record_segment(uuid, text, numeric),
  public.portal_meet_record_stop(uuid),
  public.portal_meet_record_delete(uuid),
  public.portal_meet_storage_grant(uuid, boolean),
  public.portal_meet_sweep()
  from public, anon;
grant execute on function
  public.portal_meet_create(text, text, timestamptz, timestamptz, uuid[], boolean, boolean, text, boolean),
  public.portal_meet_update(uuid, text, text, timestamptz, timestamptz, boolean, boolean, text, boolean, boolean),
  public.portal_meet_review(uuid, boolean, text),
  public.portal_meet_cancel(uuid),
  public.portal_meet_members(uuid, uuid[], uuid[]),
  public.portal_meet_set_role(uuid, uuid, text),
  public.portal_meet_set_rights(uuid, uuid, boolean, boolean, boolean),
  public.portal_meet_rsvp(uuid, text),
  public.portal_meet_start(uuid),
  public.portal_meet_end(uuid),
  public.portal_meet_join(uuid),
  public.portal_meet_admit(uuid, uuid[], boolean),
  public.portal_meet_remove(uuid, uuid),
  public.portal_meet_readmit(uuid, uuid),
  public.portal_meet_presence(uuid, boolean),
  public.portal_meet_connect(uuid),
  public.portal_meet_save_summary(uuid, text),
  public.portal_meet_record_request(uuid),
  public.portal_meet_record_consent(uuid, boolean),
  public.portal_meet_record_start(uuid, text),
  public.portal_meet_record_cancel(uuid),
  public.portal_meet_record_segment(uuid, text, numeric),
  public.portal_meet_record_stop(uuid),
  public.portal_meet_record_delete(uuid),
  public.portal_meet_storage_grant(uuid, boolean),
  public.portal_meet_sweep()
  to authenticated;
