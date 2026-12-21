-- Attendance refinements (2026-12-21). Schedules stay manual (set by the supervisor); attendance is automatic:
-- * Leaders (heads / function managers) start the session themselves, so their lateness counts from the scheduled
--   start; members' lateness counts from the later of the scheduled start and the first session start.
-- * New status 'no_session': a member's scheduled day passed without any work session of their department
--   overlapping it (not the member's fault). Leaders get 'absent' in that case.
-- * Automatic reminder: 10+ minutes after a scheduled start with nobody clocked in, the person and their approvers
--   (head / manager, or the Executive Lead for leaders) get one 'attendance_missing' notification.

alter table public.portal_attendance_days drop constraint portal_attendance_days_status_check;
alter table public.portal_attendance_days add constraint portal_attendance_days_status_check check (status = any (array[
  'scheduled', 'missing', 'working', 'present', 'late', 'absent', 'leave', 'no_session'
]::text[]));
alter table public.portal_attendance_days add column missing_notified_at timestamptz;

create or replace function private.attendance_compute(p_user uuid, p_date date)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_zone text := private.work_zone(p_user);
  v_dept uuid;
  v_rank text;
  v_leader boolean;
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
  v_leader := private.is_leader(p_user);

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
    if v_leader then
      v_base := v_sched_start;
    else
      select greatest(v_sched_start, min(s.started_at)) into v_base
        from public.portal_work_sessions s
        where s.department_id = v_dept and s.started_at < v_sched_end and coalesce(s.ended_at, 'infinity'::timestamptz) > v_sched_start - interval '6 hours';
      v_base := coalesce(v_base, v_sched_start);
    end if;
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
    when not v_leader and not exists (
      select 1 from public.portal_work_sessions s
      where s.department_id = v_dept and s.started_at < v_sched_end and coalesce(s.ended_at, 'infinity'::timestamptz) > v_sched_start
    ) then 'no_session'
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
    -- A changed start time may need a new reminder.
    missing_notified_at = case when a.scheduled_start is distinct from excluded.scheduled_start then null else a.missing_notified_at end,
    approval = case
      when excluded.status = 'leave' then 'approved'
      when a.approval <> 'pending' and (a.status, a.worked_seconds / 60) is distinct from (excluded.status, excluded.worked_seconds / 60)
        then 'pending' else a.approval end,
    reviewed_by = case
      when a.approval <> 'pending' and (a.status, a.worked_seconds / 60) is distinct from (excluded.status, excluded.worked_seconds / 60)
        then null else a.reviewed_by end;
end;
$$;

/** One reminder per day when someone has not clocked in 10+ minutes after their scheduled start. */
create or replace function private.attendance_remind()
returns void language plpgsql security definer set search_path = '' as $$
declare
  r record;
  v_live boolean;
  v_data jsonb;
begin
  for r in
    select a.id, a.user_id, a.department_id, a.work_date, a.scheduled_start, a.time_zone
    from public.portal_attendance_days a
    join public.profiles p on p.id = a.user_id and p.is_active
    where a.status = 'missing' and a.missing_notified_at is null
      and a.scheduled_start < now() - interval '10 minutes'
      and a.scheduled_end > now()
  loop
    v_live := exists (select 1 from public.portal_work_sessions s where s.department_id = r.department_id and s.status = 'live');
    v_data := jsonb_build_object(
      'date', r.work_date, 'start', to_char(r.scheduled_start at time zone r.time_zone, 'HH24.MI'),
      'zone', r.time_zone, 'live', v_live);
    insert into public.portal_notifications (user_id, actor_id, kind, department_id, data)
      values (r.user_id, null, 'attendance_missing', r.department_id, v_data || jsonb_build_object('self', true));
    insert into public.portal_notifications (user_id, actor_id, kind, department_id, data)
      select x, r.user_id, 'attendance_missing', r.department_id, v_data || jsonb_build_object('self', false)
      from unnest(private.approvers_of(r.user_id)) x
      join public.profiles p on p.id = x and p.is_active
      where x <> r.user_id;
    update public.portal_attendance_days set missing_notified_at = now() where id = r.id;
  end loop;
end;
$$;
revoke all on function private.attendance_remind() from public, anon, authenticated;

create or replace function private.attendance_tick()
returns void language plpgsql security definer set search_path = '' as $$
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
  perform private.attendance_remind();
end;
$$;
