-- Department workspace, part 2 (owner's design, 2026-12-18): the department's live work session (one room per
-- department), clocking in with the camera on (camera off / leaving = clocked off), weekly schedules set by the
-- leader (the Executive Lead sets anyone's, leaders included), leave requests, daily attendance with approval
-- (members by their head / function manager, leaders by the Executive Lead) and automatic per-person recordings of
-- every work session, kept 30 days, visible only to the Executive Lead and the accounts they allow.
-- The Executive Lead may enter any department at any time, take over the host role, and is never clocked or recorded.

-- Who supervises whom -------------------------------------------------------------------------------------------
-- The caller approves p_user's attendance / leave and sets their schedule: the Executive Lead for anyone, a head or
-- function manager for their members (never for another leader: leaders are the Executive Lead's).
create or replace function private.supervises(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_user is distinct from (select auth.uid())
    and exists (select 1 from public.profiles where id = p_user and rank <> 'founder')
    and (private.is_owner() or (not private.is_leader(p_user) and private.leads(p_user)));
$$;

-- May read p_user's attendance, schedule and leave: themselves, their leaders, the Executive Lead, HR (attendance).
create or replace function private.sees_attendance(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_user = (select auth.uid()) or private.is_owner() or private.staff_can('attendance') or private.can_lead(p_user);
$$;

-- Who approves p_user's leave: their head / function manager, or the Executive Lead for leaders and for members
-- without a leader.
create or replace function private.approvers_of(p_user uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  with leaders as (
    select d.head_id x from public.profiles t
      join public.portal_departments d on d.id = t.department_id
      join public.profiles h on h.id = d.head_id and h.is_active
      where t.id = p_user and not private.is_leader(p_user)
    union
    select f.manager_id from public.profiles t
      join public.portal_department_functions f on f.id = t.function_id
      join public.profiles m on m.id = f.manager_id and m.is_active
      where t.id = p_user and not private.is_leader(p_user)
  )
  select case
    when exists (select 1 from leaders where x is distinct from p_user)
      then (select array_agg(distinct x) from leaders where x is distinct from p_user)
    else (select coalesce(array_agg(id), '{}'::uuid[]) from public.profiles where is_owner and is_active and id <> p_user)
  end;
$$;

-- Schedules -----------------------------------------------------------------------------------------------------
create table public.portal_work_schedules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  weekday smallint not null check (weekday between 1 and 7),
  start_time time not null,
  end_time time not null,
  time_zone text not null default 'Asia/Jakarta',
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, weekday),
  check (end_time > start_time)
);
comment on table public.portal_work_schedules is 'Weekly work hours per person (ISO weekday 1 = Monday) in one time zone.';
create trigger portal_work_schedules_set_updated_at before update on public.portal_work_schedules
  for each row execute function public.set_updated_at();

create table public.portal_schedule_exceptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  work_date date not null,
  kind text not null check (kind in ('off', 'shift')),
  start_time time,
  end_time time,
  note text not null default '' check (char_length(note) <= 300),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (user_id, work_date),
  check (kind = 'off' or (start_time is not null and end_time is not null and end_time > start_time))
);
comment on table public.portal_schedule_exceptions is 'One-day change of a schedule: day off or other hours.';

-- Time zone of a person's schedule (Jakarta when none is set).
create or replace function private.work_zone(p_user uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select time_zone from public.portal_work_schedules where user_id = p_user order by weekday limit 1), 'Asia/Jakarta');
$$;

-- Leave -----------------------------------------------------------------------------------------------------------
create table public.portal_leave_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('izin', 'sakit', 'cuti')),
  start_date date not null,
  end_date date not null,
  reason text not null check (char_length(btrim(reason)) between 3 and 1000),
  attachments jsonb not null default '[]'::jsonb,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  review_note text check (char_length(review_note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date and end_date - start_date <= 60)
);
comment on table public.portal_leave_requests is 'Leave (izin / sakit / cuti); approved by the head or function manager, leaders by the Executive Lead.';
create index portal_leave_requests_user_idx on public.portal_leave_requests (user_id, start_date desc);
create trigger portal_leave_requests_set_updated_at before update on public.portal_leave_requests
  for each row execute function public.set_updated_at();

-- Work sessions ---------------------------------------------------------------------------------------------------
create table public.portal_work_sessions (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.portal_departments(id) on delete cascade,
  status text not null default 'live' check (status in ('live', 'ended')),
  title text not null default '' check (char_length(title) <= 120),
  started_by uuid references public.profiles(id) on delete set null,
  host_id uuid references public.profiles(id) on delete set null,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  ended_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
comment on table public.portal_work_sessions is 'A department''s live work session (its room). One live session per department.';
create unique index portal_work_sessions_live_idx on public.portal_work_sessions (department_id) where status = 'live';
create index portal_work_sessions_dept_idx on public.portal_work_sessions (department_id, started_at desc);

create table public.portal_work_session_guests (
  session_id uuid not null references public.portal_work_sessions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  invited_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (session_id, user_id)
);
comment on table public.portal_work_session_guests is 'People from other departments invited into a work session by its leader.';

create table public.portal_work_presence (
  session_id uuid not null references public.portal_work_sessions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  in_room boolean not null default true,
  camera_on boolean not null default false,
  joined_at timestamptz not null default now(),
  last_ping_at timestamptz not null default now(),
  left_at timestamptz,
  primary key (session_id, user_id)
);
comment on table public.portal_work_presence is 'Who is in a work session room right now (heartbeat every 30 s).';

create table public.portal_work_segments (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.portal_work_sessions(id) on delete cascade,
  department_id uuid not null references public.portal_departments(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  started_at timestamptz not null default now(),
  last_ping_at timestamptz not null default now(),
  ended_at timestamptz,
  end_reason text check (end_reason in ('camera_off', 'left', 'session_ended', 'timeout', 'switched', 'removed')),
  check (ended_at is null or ended_at >= started_at)
);
comment on table public.portal_work_segments is 'Clocked-in time: camera on inside a live work session. One open segment per person.';
create unique index portal_work_segments_open_idx on public.portal_work_segments (user_id) where ended_at is null;
create index portal_work_segments_user_idx on public.portal_work_segments (user_id, started_at desc);
create index portal_work_segments_session_idx on public.portal_work_segments (session_id);

create table public.portal_attendance_days (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  work_date date not null,
  department_id uuid references public.portal_departments(id) on delete set null,
  time_zone text not null,
  scheduled_start timestamptz,
  scheduled_end timestamptz,
  first_in timestamptz,
  last_out timestamptz,
  worked_seconds integer not null default 0,
  late_minutes integer not null default 0,
  early_minutes integer not null default 0,
  status text not null check (status in ('scheduled', 'missing', 'working', 'present', 'late', 'absent', 'leave')),
  leave_id uuid references public.portal_leave_requests(id) on delete set null,
  approval text not null default 'pending' check (approval in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  review_note text check (char_length(review_note) <= 500),
  computed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (user_id, work_date)
);
comment on table public.portal_attendance_days is 'Daily attendance computed from schedules, leave and clock segments; approved by the supervisor.';
create index portal_attendance_days_dept_idx on public.portal_attendance_days (department_id, work_date desc);

-- Recordings --------------------------------------------------------------------------------------------------------
create table public.portal_work_recordings (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.portal_work_sessions(id) on delete cascade,
  department_id uuid not null references public.portal_departments(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  path text not null unique,
  started_at timestamptz not null,
  seconds integer not null check (seconds between 1 and 900),
  size_bytes bigint not null check (size_bytes between 1 and 52428800),
  mime text not null check (mime in ('video/webm', 'video/mp4')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days')
);
comment on table public.portal_work_recordings is 'Automatic camera + microphone recordings of work sessions (5-minute files per person), kept 30 days.';
create index portal_work_recordings_session_idx on public.portal_work_recordings (session_id, user_id, started_at);
create index portal_work_recordings_expiry_idx on public.portal_work_recordings (expires_at);

create table public.portal_work_recording_access (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  granted_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
comment on table public.portal_work_recording_access is 'Accounts the Executive Lead allowed to watch work recordings.';

create or replace function private.work_can_view_recordings() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_founder()
    or (private.is_staff() and exists (select 1 from public.portal_work_recording_access a where a.user_id = (select auth.uid())));
$$;

-- Session access --------------------------------------------------------------------------------------------------
create or replace function private.work_can_enter(p_session uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.portal_work_sessions s
    where s.id = p_session and (
      private.in_department(s.department_id)
      or (private.is_staff() and exists (
        select 1 from public.portal_work_session_guests g where g.session_id = s.id and g.user_id = (select auth.uid())
      ))
    )
  );
$$;

-- RLS ------------------------------------------------------------------------------------------------------------
alter table public.portal_work_schedules enable row level security;
alter table public.portal_schedule_exceptions enable row level security;
alter table public.portal_leave_requests enable row level security;
alter table public.portal_work_sessions enable row level security;
alter table public.portal_work_session_guests enable row level security;
alter table public.portal_work_presence enable row level security;
alter table public.portal_work_segments enable row level security;
alter table public.portal_attendance_days enable row level security;
alter table public.portal_work_recordings enable row level security;
alter table public.portal_work_recording_access enable row level security;

create policy "Colleagues and supervisors read schedules" on public.portal_work_schedules
  for select to authenticated using (private.sees_attendance(user_id) or private.colleague(user_id));
create policy "Colleagues and supervisors read schedule changes" on public.portal_schedule_exceptions
  for select to authenticated using (private.sees_attendance(user_id) or private.colleague(user_id));
create policy "Owner and supervisors read leave" on public.portal_leave_requests
  for select to authenticated using (private.sees_attendance(user_id));
create policy "Department, guests and HR read work sessions" on public.portal_work_sessions
  for select to authenticated using (private.work_can_enter(id) or (select private.staff_can('attendance')));
create policy "Department and the guest read guests" on public.portal_work_session_guests
  for select to authenticated using (user_id = (select auth.uid()) or private.work_can_enter(session_id));
create policy "Room members and HR read presence" on public.portal_work_presence
  for select to authenticated using (private.work_can_enter(session_id) or (select private.staff_can('attendance')));
create policy "Owner and supervisors read clock segments" on public.portal_work_segments
  for select to authenticated using (private.sees_attendance(user_id));
create policy "Colleagues and supervisors read attendance" on public.portal_attendance_days
  for select to authenticated using (private.sees_attendance(user_id) or private.colleague(user_id));
create policy "Allowed viewers read work recordings" on public.portal_work_recordings
  for select to authenticated using ((select private.work_can_view_recordings()) and expires_at > now());
create policy "Executive Lead and the grantee read recording access" on public.portal_work_recording_access
  for select to authenticated using (user_id = (select auth.uid()) or (select private.is_founder()));

-- Attendance -----------------------------------------------------------------------------------------------------
-- Recomputes one person's day from their schedule (or that day's change), approved leave and clock segments.
-- Late = first clock-in after the scheduled start (or after the department's session started, if that was later),
-- 5 minutes of grace. A day that changes after approval goes back to pending.
create or replace function private.attendance_compute(p_user uuid, p_date date) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_zone text := private.work_zone(p_user);
  v_dept uuid;
  v_rank text;
  v_day_start timestamptz := (p_date::timestamp) at time zone v_zone;
  v_day_end timestamptz := ((p_date + 1)::timestamp) at time zone v_zone;
  v_start time;
  v_end time;
  v_has boolean := false;
  v_exc public.portal_schedule_exceptions;
  v_sched_start timestamptz;
  v_sched_end timestamptz;
  v_leave uuid;
  v_first timestamptz;
  v_last timestamptz;
  v_seconds integer := 0;
  v_open boolean := false;
  v_base timestamptz;
  v_late integer := 0;
  v_early integer := 0;
  v_status text;
begin
  select department_id, rank into v_dept, v_rank from public.profiles where id = p_user;
  if not found or v_rank = 'founder' then return; end if;

  select * into v_exc from public.portal_schedule_exceptions where user_id = p_user and work_date = p_date;
  if found then
    if v_exc.kind = 'shift' then v_start := v_exc.start_time; v_end := v_exc.end_time; v_has := true; end if;
  else
    select start_time, end_time into v_start, v_end from public.portal_work_schedules
      where user_id = p_user and weekday = extract(isodow from p_date)::integer;
    v_has := found;
  end if;
  if v_has then
    v_sched_start := (p_date + v_start) at time zone v_zone;
    v_sched_end := (p_date + v_end) at time zone v_zone;
  end if;

  select id into v_leave from public.portal_leave_requests
    where user_id = p_user and status = 'approved' and p_date between start_date and end_date
    order by created_at limit 1;

  select min(greatest(started_at, v_day_start)),
         max(least(coalesce(ended_at, last_ping_at), v_day_end)),
         coalesce(sum(greatest(0, extract(epoch from (least(coalesce(ended_at, last_ping_at), v_day_end) - greatest(started_at, v_day_start)))))::integer, 0),
         coalesce(bool_or(ended_at is null), false)
    into v_first, v_last, v_seconds, v_open
    from public.portal_work_segments
    where user_id = p_user and started_at < v_day_end and coalesce(ended_at, last_ping_at) > v_day_start;

  if v_first is null and not v_has and v_leave is null then
    delete from public.portal_attendance_days where user_id = p_user and work_date = p_date and approval = 'pending';
    return;
  end if;

  if v_first is not null and v_has then
    select greatest(v_sched_start, min(s.started_at)) into v_base
      from public.portal_work_sessions s
      where s.department_id = v_dept and s.started_at < v_sched_end and coalesce(s.ended_at, 'infinity'::timestamptz) > v_sched_start - interval '6 hours';
    v_base := coalesce(v_base, v_sched_start);
    v_late := floor(extract(epoch from (v_first - v_base)) / 60)::integer;
    if v_late <= 5 then v_late := 0; end if;
    if not v_open then
      v_early := floor(extract(epoch from (v_sched_end - v_last)) / 60)::integer;
      if v_early <= 5 then v_early := 0; end if;
    end if;
  end if;

  v_status := case
    when v_open then 'working'
    when v_first is not null then case when v_late > 0 then 'late' else 'present' end
    when v_leave is not null then 'leave'
    when now() < v_sched_start then 'scheduled'
    when now() < v_sched_end then 'missing'
    else 'absent'
  end;

  insert into public.portal_attendance_days as a (
    user_id, work_date, department_id, time_zone, scheduled_start, scheduled_end, first_in, last_out,
    worked_seconds, late_minutes, early_minutes, status, leave_id, computed_at, approval
  ) values (
    p_user, p_date, v_dept, v_zone, v_sched_start, v_sched_end, v_first, case when v_open then null else v_last end,
    v_seconds, v_late, v_early, v_status, v_leave, now(), case when v_status = 'leave' then 'approved' else 'pending' end
  )
  on conflict (user_id, work_date) do update set
    department_id = excluded.department_id,
    time_zone = excluded.time_zone,
    scheduled_start = excluded.scheduled_start,
    scheduled_end = excluded.scheduled_end,
    first_in = excluded.first_in,
    last_out = excluded.last_out,
    worked_seconds = excluded.worked_seconds,
    late_minutes = excluded.late_minutes,
    early_minutes = excluded.early_minutes,
    status = excluded.status,
    leave_id = excluded.leave_id,
    computed_at = now(),
    approval = case
      when excluded.status = 'leave' then 'approved'
      when a.approval <> 'pending' and (a.status, a.worked_seconds / 60) is distinct from (excluded.status, excluded.worked_seconds / 60)
        then 'pending' else a.approval end,
    reviewed_by = case
      when a.approval <> 'pending' and (a.status, a.worked_seconds / 60) is distinct from (excluded.status, excluded.worked_seconds / 60)
        then null else a.reviewed_by end;
end;
$$;

-- Closes p_user's open clock segment (in p_session only, when given) and refreshes the affected days.
create or replace function private.work_close_segment(p_user uuid, p_reason text, p_at timestamptz, p_session uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  v_zone text := private.work_zone(p_user);
begin
  for r in
    update public.portal_work_segments set ended_at = greatest(started_at, p_at), end_reason = p_reason
    where user_id = p_user and ended_at is null and (p_session is null or session_id = p_session)
    returning started_at, ended_at
  loop
    perform private.attendance_compute(p_user, (r.started_at at time zone v_zone)::date);
    if (r.ended_at at time zone v_zone)::date <> (r.started_at at time zone v_zone)::date then
      perform private.attendance_compute(p_user, (r.ended_at at time zone v_zone)::date);
    end if;
  end loop;
end;
$$;

-- Session RPCs ----------------------------------------------------------------------------------------------------
-- Starts the department's work session (or returns the live one). Leaders and the Executive Lead only.
create or replace function public.portal_work_start(p_department uuid, p_title text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_id uuid;
begin
  if not private.runs_department(p_department) then raise exception 'forbidden' using errcode = '42501'; end if;
  if char_length(coalesce(p_title, '')) > 120 then raise exception 'invalid_title' using errcode = '22023'; end if;
  select id into v_id from public.portal_work_sessions where department_id = p_department and status = 'live';
  if v_id is not null then return v_id; end if;
  insert into public.portal_work_sessions (department_id, title, started_by, host_id)
  values (p_department, btrim(coalesce(p_title, '')), v_me, v_me)
  returning id into v_id;
  perform private.work_notify(
    array(select id from public.profiles where department_id = p_department and is_active),
    'work_started', null, p_department, jsonb_build_object('session', v_id)
  );
  return v_id;
end;
$$;

-- The Executive Lead or another leader of the department takes over as host (e.g. the leader is on leave).
create or replace function public.portal_work_take_host(p_session uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_dept uuid;
begin
  select department_id into v_dept from public.portal_work_sessions where id = p_session and status = 'live';
  if not found then raise exception 'session_ended' using errcode = '22023'; end if;
  if not private.runs_department(v_dept) then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.portal_work_sessions set host_id = (select auth.uid()) where id = p_session;
end;
$$;

create or replace function public.portal_work_set_title(p_session uuid, p_title text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.portal_work_sessions;
begin
  select * into s from public.portal_work_sessions where id = p_session and status = 'live';
  if not found then raise exception 'session_ended' using errcode = '22023'; end if;
  if not (private.runs_department(s.department_id) or s.host_id = (select auth.uid())) then raise exception 'forbidden' using errcode = '42501'; end if;
  if char_length(coalesce(p_title, '')) > 120 then raise exception 'invalid_title' using errcode = '22023'; end if;
  update public.portal_work_sessions set title = btrim(coalesce(p_title, '')) where id = p_session;
end;
$$;

-- Ends the session for everyone: open clock segments close, the room empties.
create or replace function public.portal_work_end(p_session uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.portal_work_sessions;
  r record;
begin
  select * into s from public.portal_work_sessions where id = p_session;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if s.status <> 'live' then return; end if;
  if not (private.runs_department(s.department_id) or s.host_id = (select auth.uid())) then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.portal_work_sessions set status = 'ended', ended_at = now(), ended_by = (select auth.uid()) where id = p_session;
  for r in select distinct user_id from public.portal_work_segments where session_id = p_session and ended_at is null loop
    perform private.work_close_segment(r.user_id, 'session_ended', now(), p_session);
  end loop;
  update public.portal_work_presence set in_room = false, camera_on = false, left_at = coalesce(left_at, now())
    where session_id = p_session and in_room;
end;
$$;

-- Enters the room. Returns what the client needs: department, whether this person is clocked (not the Executive
-- Lead), whether they run the room, and if they are a guest.
create or replace function public.portal_work_join(p_session uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  s public.portal_work_sessions;
  v_me uuid := (select auth.uid());
begin
  select * into s from public.portal_work_sessions where id = p_session;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if s.status <> 'live' then raise exception 'session_ended' using errcode = '22023'; end if;
  if not private.work_can_enter(p_session) then raise exception 'forbidden' using errcode = '42501'; end if;
  insert into public.portal_work_presence (session_id, user_id, in_room, camera_on, last_ping_at, left_at)
  values (p_session, v_me, true, false, now(), null)
  on conflict (session_id, user_id) do update set in_room = true, last_ping_at = now(), left_at = null;
  return jsonb_build_object(
    'department', s.department_id,
    'tracked', not private.is_founder(),
    'runs', private.runs_department(s.department_id) or s.host_id = v_me,
    'guest', not private.in_department(s.department_id)
  );
end;
$$;

-- Camera on = clocked in (opens a segment), camera off = clocked off. The Executive Lead is never clocked.
create or replace function public.portal_work_clock(p_session uuid, p_on boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  s public.portal_work_sessions;
  v_seg uuid;
begin
  select * into s from public.portal_work_sessions where id = p_session;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not private.work_can_enter(p_session) then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_on and s.status <> 'live' then raise exception 'session_ended' using errcode = '22023'; end if;
  insert into public.portal_work_presence (session_id, user_id, in_room, camera_on, last_ping_at, left_at)
  values (p_session, v_me, true, p_on, now(), null)
  on conflict (session_id, user_id) do update set in_room = true, camera_on = p_on, last_ping_at = now(), left_at = null;
  if private.is_founder() then return null; end if;
  if p_on then
    select id into v_seg from public.portal_work_segments where user_id = v_me and ended_at is null and session_id = p_session;
    if v_seg is null then
      perform private.work_close_segment(v_me, 'switched', now(), null);
      insert into public.portal_work_segments (session_id, department_id, user_id)
      values (p_session, s.department_id, v_me) returning id into v_seg;
      perform private.attendance_compute(v_me, (now() at time zone private.work_zone(v_me))::date);
    else
      update public.portal_work_segments set last_ping_at = now() where id = v_seg;
    end if;
    return v_seg;
  end if;
  perform private.work_close_segment(v_me, 'camera_off', now(), p_session);
  return null;
end;
$$;

-- Heartbeat every ~30 s from the room: 'ok', 'ended' (session over) or 'forbidden' (guest removed).
create or replace function public.portal_work_ping(p_session uuid, p_camera boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_status text;
begin
  select status into v_status from public.portal_work_sessions where id = p_session;
  if v_status is null then return 'ended'; end if;
  if not private.work_can_enter(p_session) or v_status <> 'live' then
    perform private.work_close_segment(v_me, case when v_status = 'live' then 'removed' else 'session_ended' end, now(), p_session);
    update public.portal_work_presence set in_room = false, camera_on = false, left_at = now()
      where session_id = p_session and user_id = v_me and in_room;
    return case when v_status = 'live' then 'forbidden' else 'ended' end;
  end if;
  insert into public.portal_work_presence (session_id, user_id, in_room, camera_on, last_ping_at, left_at)
  values (p_session, v_me, true, p_camera, now(), null)
  on conflict (session_id, user_id) do update set in_room = true, camera_on = p_camera, last_ping_at = now(), left_at = null;
  if private.is_founder() then return 'ok'; end if;
  if p_camera then
    update public.portal_work_segments set last_ping_at = now() where user_id = v_me and session_id = p_session and ended_at is null;
    if not found then perform public.portal_work_clock(p_session, true); end if;
  elsif exists (select 1 from public.portal_work_segments where user_id = v_me and session_id = p_session and ended_at is null) then
    perform private.work_close_segment(v_me, 'camera_off', now(), p_session);
  end if;
  return 'ok';
end;
$$;

create or replace function public.portal_work_leave(p_session uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
begin
  update public.portal_work_presence set in_room = false, camera_on = false, left_at = now()
    where session_id = p_session and user_id = v_me;
  perform private.work_close_segment(v_me, 'left', now(), p_session);
end;
$$;

-- A leader invites (or removes) someone from another department into the live session.
create or replace function public.portal_work_invite(p_session uuid, p_user uuid, p_invite boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.portal_work_sessions;
begin
  select * into s from public.portal_work_sessions where id = p_session and status = 'live';
  if not found then raise exception 'session_ended' using errcode = '22023'; end if;
  if not (private.runs_department(s.department_id) or s.host_id = (select auth.uid())) then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_invite then
    if not exists (
      select 1 from public.profiles where id = p_user and is_active and rank <> 'founder' and department_id is distinct from s.department_id
    ) then
      raise exception 'invalid_guest' using errcode = '22023';
    end if;
    insert into public.portal_work_session_guests (session_id, user_id, invited_by) values (p_session, p_user, (select auth.uid()))
    on conflict do nothing;
    perform private.work_notify(array[p_user], 'work_invite', null, s.department_id, jsonb_build_object('session', p_session));
  else
    delete from public.portal_work_session_guests where session_id = p_session and user_id = p_user;
    perform private.work_close_segment(p_user, 'removed', now(), p_session);
    update public.portal_work_presence set in_room = false, camera_on = false, left_at = now()
      where session_id = p_session and user_id = p_user and in_room;
  end if;
end;
$$;

-- Schedules -------------------------------------------------------------------------------------------------------
-- Replaces p_user's weekly hours: p_days = [{"weekday": 1, "start": "09:00", "end": "17:00"}, …]; missing days are off.
create or replace function public.portal_schedule_save(p_user uuid, p_zone text, p_days jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  d jsonb;
  v_seen integer[] := '{}';
  v_day integer;
begin
  if not private.supervises(p_user) then raise exception 'forbidden' using errcode = '42501'; end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p_zone) then raise exception 'invalid_zone' using errcode = '22023'; end if;
  if p_days is null or jsonb_typeof(p_days) <> 'array' or jsonb_array_length(p_days) > 7 then raise exception 'invalid_schedule' using errcode = '22023'; end if;
  for d in select * from jsonb_array_elements(p_days) loop
    if coalesce(d->>'weekday', '') !~ '^[1-7]$' or coalesce(d->>'start', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
       or coalesce(d->>'end', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or (d->>'end')::time <= (d->>'start')::time then
      raise exception 'invalid_schedule' using errcode = '22023';
    end if;
    v_day := (d->>'weekday')::integer;
    if v_day = any (v_seen) then raise exception 'invalid_schedule' using errcode = '22023'; end if;
    v_seen := v_seen || v_day;
  end loop;
  delete from public.portal_work_schedules where user_id = p_user;
  insert into public.portal_work_schedules (user_id, weekday, start_time, end_time, time_zone, updated_by)
  select p_user, (x->>'weekday')::smallint, (x->>'start')::time, (x->>'end')::time, p_zone, (select auth.uid())
  from jsonb_array_elements(p_days) x;
  perform private.work_notify(array[p_user], 'schedule_updated', null, (select department_id from public.profiles where id = p_user), '{}'::jsonb);
  perform private.attendance_compute(p_user, (now() at time zone p_zone)::date);
end;
$$;

create or replace function public.portal_schedule_exception_save(
  p_user uuid, p_date date, p_kind text, p_start text, p_end text, p_note text
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.supervises(p_user) then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_date is null or p_date < current_date - 31 or p_date > current_date + 366 then raise exception 'invalid_date' using errcode = '22023'; end if;
  if p_kind not in ('off', 'shift') then raise exception 'invalid_schedule' using errcode = '22023'; end if;
  if p_kind = 'shift' and (
    coalesce(p_start, '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or coalesce(p_end, '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
    or p_end::time <= p_start::time
  ) then
    raise exception 'invalid_schedule' using errcode = '22023';
  end if;
  if char_length(coalesce(p_note, '')) > 300 then raise exception 'invalid_note' using errcode = '22023'; end if;
  insert into public.portal_schedule_exceptions (user_id, work_date, kind, start_time, end_time, note, created_by)
  values (p_user, p_date, p_kind, case when p_kind = 'shift' then p_start::time end, case when p_kind = 'shift' then p_end::time end,
          btrim(coalesce(p_note, '')), (select auth.uid()))
  on conflict (user_id, work_date) do update set
    kind = excluded.kind, start_time = excluded.start_time, end_time = excluded.end_time, note = excluded.note, created_by = excluded.created_by;
  perform private.work_notify(array[p_user], 'schedule_updated', null, (select department_id from public.profiles where id = p_user),
    jsonb_build_object('date', p_date));
  perform private.attendance_compute(p_user, p_date);
end;
$$;

create or replace function public.portal_schedule_exception_delete(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  e public.portal_schedule_exceptions;
begin
  select * into e from public.portal_schedule_exceptions where id = p_id;
  if not found then return; end if;
  if not private.supervises(e.user_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.portal_schedule_exceptions where id = p_id;
  perform private.attendance_compute(e.user_id, e.work_date);
end;
$$;

-- Leave -------------------------------------------------------------------------------------------------------------
create or replace function public.portal_leave_request(
  p_kind text, p_start date, p_end date, p_reason text, p_attachments jsonb
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_dept uuid := private.my_department();
  v_id uuid;
begin
  if not private.is_staff() or private.is_founder() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_kind not in ('izin', 'sakit', 'cuti') then raise exception 'invalid_kind' using errcode = '22023'; end if;
  if p_start is null or p_end is null or p_end < p_start or p_end - p_start > 60
     or p_start < current_date - 14 or p_start > current_date + 366 then
    raise exception 'invalid_date' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) not between 3 and 1000 then raise exception 'invalid_reason' using errcode = '22023'; end if;
  if jsonb_array_length(coalesce(p_attachments, '[]'::jsonb)) > 0
     and (v_dept is null or not private.work_files_ok(v_dept, p_attachments, 5)) then
    raise exception 'invalid_attachments' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.portal_leave_requests
    where user_id = v_me and status in ('pending', 'approved') and start_date <= p_end and end_date >= p_start
  ) then
    raise exception 'leave_overlap' using errcode = '23505';
  end if;
  insert into public.portal_leave_requests (user_id, kind, start_date, end_date, reason, attachments)
  values (v_me, p_kind, p_start, p_end, btrim(p_reason), coalesce(p_attachments, '[]'::jsonb))
  returning id into v_id;
  perform private.work_notify(private.approvers_of(v_me), 'leave_request', null, v_dept,
    jsonb_build_object('leave', v_id, 'kind', p_kind, 'start', p_start, 'end', p_end));
  return v_id;
end;
$$;

create or replace function public.portal_leave_cancel(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.portal_leave_requests set status = 'cancelled'
    where id = p_id and user_id = (select auth.uid()) and status = 'pending';
  if not found then raise exception 'not_pending' using errcode = '22023'; end if;
end;
$$;

create or replace function public.portal_leave_review(p_id uuid, p_approve boolean, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  l public.portal_leave_requests;
  v_day date;
begin
  select * into l from public.portal_leave_requests where id = p_id;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if l.status <> 'pending' then raise exception 'not_pending' using errcode = '22023'; end if;
  if not private.supervises(l.user_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  if char_length(coalesce(p_note, '')) > 500 then raise exception 'invalid_note' using errcode = '22023'; end if;
  update public.portal_leave_requests set
    status = case when p_approve then 'approved' else 'rejected' end,
    reviewed_by = (select auth.uid()), reviewed_at = now(), review_note = nullif(btrim(coalesce(p_note, '')), '')
  where id = p_id;
  for v_day in select generate_series(l.start_date, least(l.end_date, current_date + 1), interval '1 day')::date loop
    perform private.attendance_compute(l.user_id, v_day);
  end loop;
  perform private.work_notify(array[l.user_id], 'leave_reviewed', null, (select department_id from public.profiles where id = l.user_id),
    jsonb_build_object('leave', p_id, 'approved', p_approve, 'kind', l.kind, 'start', l.start_date, 'end', l.end_date,
                       'note', nullif(btrim(coalesce(p_note, '')), '')));
end;
$$;

-- Attendance approval ---------------------------------------------------------------------------------------------
-- Approves or rejects finished days (members by their head / manager, leaders by the Executive Lead).
create or replace function public.portal_attendance_review(p_ids uuid[], p_approve boolean, p_note text) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
  r record;
begin
  if char_length(coalesce(p_note, '')) > 500 then raise exception 'invalid_note' using errcode = '22023'; end if;
  if not p_approve and char_length(btrim(coalesce(p_note, ''))) = 0 then raise exception 'note_required' using errcode = '22023'; end if;
  if exists (select 1 from public.portal_attendance_days a where a.id = any (p_ids) and not private.supervises(a.user_id)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  with done as (
    update public.portal_attendance_days a set
      approval = case when p_approve then 'approved' else 'rejected' end,
      reviewed_by = (select auth.uid()), reviewed_at = now(), review_note = nullif(btrim(coalesce(p_note, '')), '')
    where a.id = any (p_ids) and a.status not in ('scheduled', 'missing', 'working')
    returning a.user_id, a.work_date, a.department_id
  )
  select count(*) into v_count from done;
  if not p_approve then
    for r in select user_id, work_date, department_id from public.portal_attendance_days where id = any (p_ids) and approval = 'rejected' loop
      perform private.work_notify(array[r.user_id], 'attendance_reviewed', null, r.department_id,
        jsonb_build_object('date', r.work_date, 'approved', false, 'note', nullif(btrim(coalesce(p_note, '')), '')));
    end loop;
  end if;
  return v_count;
end;
$$;

-- Recomputes a department's day (e.g. when a leader opens an older date).
create or replace function public.portal_attendance_refresh(p_department uuid, p_date date) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r record;
begin
  if not (private.in_department(p_department) or private.staff_can('attendance')) then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_date is null or p_date < current_date - 62 or p_date > current_date + 1 then raise exception 'invalid_date' using errcode = '22023'; end if;
  for r in select id from public.profiles where department_id = p_department and is_active and rank <> 'founder' loop
    perform private.attendance_compute(r.id, p_date);
  end loop;
end;
$$;

-- Recordings ---------------------------------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('work-recordings', 'work-recordings', false, 52428800, array['video/webm', 'video/mp4'])
on conflict (id) do nothing;

-- Upload path <department>/<session>/<uploader>/<epoch ms>-<n>.(webm|mp4): only your own camera, only while the
-- session is live (or just ended, for the last file), never the Executive Lead.
create or replace function private.work_recording_upload(p_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  parts text[] := string_to_array(p_name, '/');
begin
  if cardinality(parts) <> 4 or parts[1] !~ '^[0-9a-f-]{36}$' or parts[2] !~ '^[0-9a-f-]{36}$'
     or parts[3] <> (select auth.uid())::text or parts[4] !~ '^[0-9]{13}-[0-9]{1,5}\.(webm|mp4)$' then
    return false;
  end if;
  return not private.is_founder() and exists (
    select 1 from public.portal_work_sessions s
    join public.portal_work_presence p on p.session_id = s.id and p.user_id = (select auth.uid())
    where s.id = parts[2]::uuid and s.department_id = parts[1]::uuid
      and (s.status = 'live' or s.ended_at > now() - interval '15 minutes')
  );
end;
$$;

create or replace function private.work_recording_readable(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_founder() or (
    private.work_can_view_recordings()
    and exists (select 1 from public.portal_work_recordings r where r.path = p_name and r.expires_at > now())
  );
$$;

create policy "Members upload their work recordings" on storage.objects
  for insert to authenticated with check (bucket_id = 'work-recordings' and private.work_recording_upload(name));
create policy "Allowed viewers read work recordings" on storage.objects
  for select to authenticated using (bucket_id = 'work-recordings' and private.work_recording_readable(name));
create policy "Executive Lead deletes work recordings" on storage.objects
  for delete to authenticated using (bucket_id = 'work-recordings' and (select private.is_founder()));

create or replace function public.portal_work_record_segment(
  p_session uuid, p_path text, p_started_at timestamptz, p_seconds integer, p_size bigint, p_mime text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  s public.portal_work_sessions;
  v_me uuid := (select auth.uid());
  v_id uuid;
begin
  select * into s from public.portal_work_sessions where id = p_session;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if p_path !~ ('^' || s.department_id::text || '/' || s.id::text || '/' || v_me::text || '/[0-9]{13}-[0-9]{1,5}\.(webm|mp4)$')
     or not exists (select 1 from storage.objects o where o.bucket_id = 'work-recordings' and o.name = p_path) then
    raise exception 'invalid_path' using errcode = '22023';
  end if;
  if p_seconds not between 1 and 900 or p_size not between 1 and 52428800 or p_mime not in ('video/webm', 'video/mp4')
     or p_started_at is null or p_started_at < s.started_at - interval '1 minute' or p_started_at > now() + interval '1 minute' then
    raise exception 'invalid_recording' using errcode = '22023';
  end if;
  insert into public.portal_work_recordings (session_id, department_id, user_id, path, started_at, seconds, size_bytes, mime)
  values (p_session, s.department_id, v_me, p_path, p_started_at, p_seconds, p_size, p_mime)
  on conflict (path) do nothing
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.portal_work_recording_grant(p_user uuid, p_grant boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_founder() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_grant then
    if not exists (select 1 from public.profiles where id = p_user and is_active and rank <> 'founder') then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    insert into public.portal_work_recording_access (user_id, granted_by) values (p_user, (select auth.uid())) on conflict do nothing;
  else
    delete from public.portal_work_recording_access where user_id = p_user;
  end if;
end;
$$;

-- Expired files for the Executive Lead to remove from storage (then portal_work_recordings_forget).
create or replace function public.portal_work_recordings_expired(p_limit integer)
returns table (id uuid, path text)
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_founder() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query select r.id, r.path from public.portal_work_recordings r where r.expires_at <= now()
    order by r.expires_at limit least(greatest(coalesce(p_limit, 100), 1), 1000);
end;
$$;

create or replace function public.portal_work_recordings_forget(p_ids uuid[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
begin
  if not private.is_founder() then raise exception 'forbidden' using errcode = '42501'; end if;
  with gone as (delete from public.portal_work_recordings where id = any (p_ids) returning 1) select count(*) into v_count from gone;
  return v_count;
end;
$$;

-- Background jobs (pg_cron) ----------------------------------------------------------------------------------------
-- Every minute: close clock segments whose heartbeat stopped (at the last heartbeat), empty stale presence and end
-- sessions nobody has been in for 30 minutes.
create or replace function private.work_sweep() returns void
language plpgsql security definer set search_path = '' as $$
declare
  r record;
begin
  for r in select user_id, last_ping_at from public.portal_work_segments where ended_at is null and last_ping_at < now() - interval '2 minutes' loop
    perform private.work_close_segment(r.user_id, 'timeout', r.last_ping_at, null);
  end loop;
  update public.portal_work_presence set in_room = false, camera_on = false, left_at = last_ping_at
    where in_room and last_ping_at < now() - interval '2 minutes';
  update public.portal_work_sessions s set status = 'ended', ended_at = now()
    where s.status = 'live' and s.started_at < now() - interval '30 minutes'
      and not exists (
        select 1 from public.portal_work_presence p
        where p.session_id = s.id and (p.in_room or p.last_ping_at > now() - interval '30 minutes')
      );
end;
$$;

-- Every 10 minutes: today's and yesterday's attendance for everyone with a schedule or recent work.
create or replace function private.attendance_tick() returns void
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  v_today date;
begin
  for r in
    select p.id from public.profiles p
    where p.is_active and p.rank <> 'founder' and (
      exists (select 1 from public.portal_work_schedules s where s.user_id = p.id)
      or exists (select 1 from public.portal_schedule_exceptions e where e.user_id = p.id and e.work_date >= current_date - 2)
      or exists (select 1 from public.portal_work_segments g where g.user_id = p.id and g.started_at > now() - interval '2 days')
    )
  loop
    v_today := (now() at time zone private.work_zone(r.id))::date;
    perform private.attendance_compute(r.id, v_today);
    perform private.attendance_compute(r.id, v_today - 1);
  end loop;
end;
$$;

-- Hourly: remind assignees of tasks due within 24 hours (once per due date).
create or replace function private.task_due_tick() returns void
language plpgsql security definer set search_path = '' as $$
declare
  r record;
begin
  for r in
    select t.id, t.title, t.department_id from public.portal_tasks t
    where t.completed_at is null and t.due_at is not null and t.due_notified_at is null
      and t.due_at < now() + interval '24 hours' and t.due_at > now() - interval '1 day'
  loop
    perform private.work_notify(array(select user_id from public.portal_task_assignees where task_id = r.id), 'task_due', r.id, r.department_id,
      jsonb_build_object('title', r.title));
    update public.portal_tasks set due_notified_at = now() where id = r.id;
  end loop;
end;
$$;

create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('portal-work-sweep', '* * * * *', 'select private.work_sweep()');
select cron.schedule('portal-attendance-tick', '*/10 * * * *', 'select private.attendance_tick()');
select cron.schedule('portal-task-due', '7 * * * *', 'select private.task_due_tick()');

-- Badge: pending leave requests count as approvals for their reviewers. ----------------------------------------------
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
      + (select count(*)::integer from public.portal_meetings mt
          where mt.status = 'pending' and mt.host_id <> (select auth.uid())
            and ((select private.is_owner()) or private.leads(mt.host_id)))
      + (case when (select private.is_owner())
          then (select count(*)::integer from public.portal_account_requests a where a.status = 'pending') else 0 end)
      + (select count(*)::integer from public.portal_leave_requests l
          where l.status = 'pending' and private.supervises(l.user_id))
      else 0 end);
$$;

-- Grants --------------------------------------------------------------------------------------------------------------
do $$
declare
  f text;
begin
  foreach f in array array[
    'portal_work_start(uuid, text)', 'portal_work_take_host(uuid)', 'portal_work_set_title(uuid, text)', 'portal_work_end(uuid)',
    'portal_work_join(uuid)', 'portal_work_clock(uuid, boolean)', 'portal_work_ping(uuid, boolean)', 'portal_work_leave(uuid)',
    'portal_work_invite(uuid, uuid, boolean)', 'portal_schedule_save(uuid, text, jsonb)',
    'portal_schedule_exception_save(uuid, date, text, text, text, text)', 'portal_schedule_exception_delete(uuid)',
    'portal_leave_request(text, date, date, text, jsonb)', 'portal_leave_cancel(uuid)', 'portal_leave_review(uuid, boolean, text)',
    'portal_attendance_review(uuid[], boolean, text)', 'portal_attendance_refresh(uuid, date)',
    'portal_work_record_segment(uuid, text, timestamptz, integer, bigint, text)', 'portal_work_recording_grant(uuid, boolean)',
    'portal_work_recordings_expired(integer)', 'portal_work_recordings_forget(uuid[])'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;
revoke all on function private.work_sweep() from public, anon, authenticated;
revoke all on function private.attendance_tick() from public, anon, authenticated;
revoke all on function private.task_due_tick() from public, anon, authenticated;
revoke all on function private.attendance_compute(uuid, date) from public, anon, authenticated;
revoke all on function private.work_close_segment(uuid, text, timestamptz, uuid) from public, anon, authenticated;

-- Realtime (presence and clock segments change every heartbeat and stay out on purpose). -----------------------------
alter publication supabase_realtime add table
  public.portal_work_sessions, public.portal_work_session_guests, public.portal_attendance_days,
  public.portal_leave_requests, public.portal_work_schedules, public.portal_schedule_exceptions;
