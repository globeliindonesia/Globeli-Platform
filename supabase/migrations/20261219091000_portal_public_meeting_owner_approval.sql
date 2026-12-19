-- Public Meeting (owner's decision, 2026-12-19): Meet is now "Public Meeting", meant for meetings with people
-- outside the company (e.g. job interviews); daily work happens in the department workspace. Only the Executive Lead
-- approves a meeting room: department heads and function managers no longer review their members' requests, and
-- only the Executive Lead's own meetings are scheduled at once.

create or replace function public.portal_meet_create(
  p_title text, p_agenda text, p_starts_at timestamptz, p_ends_at timestamptz, p_members uuid[],
  p_waiting_room boolean, p_mute_on_join boolean, p_screen_share text, p_chat_enabled boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  v_id uuid;
  v_members uuid[] := private.portal_people(p_members, me);
  v_auto boolean;
begin
  if not private.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  perform private.meet_check_fields(p_title, p_agenda, p_starts_at, p_ends_at, p_screen_share);
  if p_starts_at < now() - interval '10 minutes' then raise exception 'invalid_time' using errcode = '22023'; end if;
  if cardinality(v_members) < 1 or cardinality(v_members) > 19 then raise exception 'invalid_member_count' using errcode = '22023'; end if;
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
  if char_length(v_note) > 500 then raise exception 'invalid_note' using errcode = '22023'; end if;
  select * into mt from public.portal_meetings where id = p_meeting for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not private.is_owner() then raise exception 'forbidden' using errcode = '42501'; end if;
  if mt.status <> 'pending' then raise exception 'already_reviewed' using errcode = 'P0001'; end if;

  update public.portal_meetings set
    status = case when p_approve then 'approved' else 'rejected' end,
    reviewed_by = (select auth.uid()),
    reviewed_at = now(),
    review_note = v_note
  where id = p_meeting;
  delete from public.portal_notifications where kind = 'meeting_request' and meeting_id = p_meeting;

  perform private.meet_notify(array[mt.host_id], 'meeting_reviewed', p_meeting,
    jsonb_build_object('title', mt.title, 'approved', p_approve, 'note', v_note));
  if p_approve then
    perform private.meet_notify(
      array(select user_id from public.portal_meeting_members where meeting_id = p_meeting and role <> 'host'),
      'meeting_invite', p_meeting, jsonb_build_object('title', mt.title, 'starts_at', mt.starts_at));
  end if;
end;
$$;

-- Approvals badge: pending meetings now count for the Executive Lead only.
create or replace function public.portal_unread_counts()
returns table (chats integer, notifications integer, approvals integer)
language sql stable set search_path = '' as $$
  select
    (select count(*)::integer from public.portal_conversation_members me
     where me.user_id = (select auth.uid()) and exists (
       select 1 from public.portal_messages x
       where x.conversation_id = me.conversation_id and x.created_at > me.last_read_at and x.kind = 'text'
         and x.sender_id is distinct from (select auth.uid()) and x.deleted_at is null)),
    (select count(*)::integer from public.portal_notifications n where n.user_id = (select auth.uid()) and n.read_at is null),
    (case when (select private.is_owner()) or (select private.is_head()) then
        (select count(*)::integer from public.profile_change_requests r
          where r.status = 'pending' and r.profile_id <> (select auth.uid())
            and ((select private.is_owner()) or private.leads(r.profile_id)))
      + (case when (select private.is_owner())
          then (select count(*)::integer from public.portal_meetings mt where mt.status = 'pending' and mt.host_id <> (select auth.uid()))
            + (select count(*)::integer from public.portal_account_requests a where a.status = 'pending')
          else 0 end)
      + (select count(*)::integer from public.portal_leave_requests l
          where l.status = 'pending' and private.supervises(l.user_id))
      else 0 end);
$$;
