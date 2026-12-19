-- Department workspace, part 1 (owner's design, 2026-12-18): every department has its own workspace, open only to
-- its members and the Executive Lead (any department, any time). This part adds the shared helpers, the department
-- chat and the task system (projects → columns → tasks with assignees, checklist, comments, submitted results with
-- review, activity log). Every write goes through a SECURITY DEFINER portal_* function; tables are read with RLS.

-- Helpers ---------------------------------------------------------------------------------------------------------
create or replace function private.my_department() returns uuid
language sql stable security definer set search_path = '' as $$
  select department_id from public.profiles where id = (select auth.uid()) and is_active;
$$;

-- The caller leads department p_dept: its head or the manager of one of its functions.
create or replace function private.leads_department(p_dept uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_staff() and (
    exists (select 1 from public.portal_departments d where d.id = p_dept and d.head_id = (select auth.uid()))
    or exists (select 1 from public.portal_department_functions f where f.department_id = p_dept and f.manager_id = (select auth.uid()))
  );
$$;

-- Workspace member: the Executive Lead (every department) or an active member of the department.
create or replace function private.in_department(p_dept uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_dept is not null and (private.is_owner() or private.my_department() = p_dept);
$$;

-- Runs the department's workspace: the Executive Lead or one of the department's leaders.
create or replace function private.runs_department(p_dept uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_owner() or private.leads_department(p_dept);
$$;

-- p_user heads a department or manages a function: their attendance, leave and schedule are the Executive Lead's.
create or replace function private.is_leader(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.portal_departments where head_id = p_user)
      or exists (select 1 from public.portal_department_functions where manager_id = p_user);
$$;

-- Same department as the caller.
create or replace function private.colleague(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles t where t.id = p_user and t.department_id is not null and t.department_id = private.my_department()
  );
$$;

-- Validates workspace attachments: [{kind image|video|file, path work/<dept>/…, name, size, mime, w?, h?}].
create or replace function private.work_files_ok(p_dept uuid, p_files jsonb, p_max integer) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  f jsonb;
begin
  if p_files is null or jsonb_typeof(p_files) <> 'array' or jsonb_array_length(p_files) > p_max then return false; end if;
  for f in select * from jsonb_array_elements(p_files) loop
    if jsonb_typeof(f) <> 'object'
       or coalesce(f->>'kind', '') not in ('image', 'video', 'file')
       or coalesce(f->>'path', '') !~ ('^work/' || p_dept::text || '/[0-9a-f-]{36}/[A-Za-z0-9._-]{1,160}$')
       or char_length(coalesce(f->>'name', '')) not between 1 and 200
       or jsonb_typeof(f->'size') is distinct from 'number'
    then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

-- Workspace files live in the private bucket portal-media under work/<department>/<uploader>/<file>.
create or replace function private.portal_media_access(p_name text, p_write boolean)
returns boolean language plpgsql stable security definer set search_path = '' as $$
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
  if parts[1] = 'work' and parts[2] ~ '^[0-9a-f-]{36}$' then
    return private.in_department(parts[2]::uuid) and (not p_write or (parts[3] = me and cardinality(parts) = 4));
  end if;
  return false;
end;
$$;

-- Notifications: workspace kinds + links to a task / department. ------------------------------------------------
alter table public.portal_notifications
  add column if not exists department_id uuid references public.portal_departments(id) on delete cascade;
alter table public.portal_notifications drop constraint portal_notifications_kind_check;
alter table public.portal_notifications add constraint portal_notifications_kind_check check (kind = any (array[
  'post_mention', 'post_tag', 'post_comment', 'comment_reply', 'comment_mention', 'post_reaction', 'comment_reaction',
  'message_mention', 'story_reaction', 'profile_request', 'profile_reviewed', 'announcement', 'kudos',
  'meeting_request', 'meeting_reviewed', 'meeting_invite', 'meeting_updated', 'meeting_started', 'meeting_cancelled',
  'meeting_action', 'account_request', 'account_reviewed', 'access_changed',
  'task_assigned', 'task_comment', 'task_submitted', 'task_reviewed', 'task_due',
  'work_started', 'work_invite', 'schedule_updated', 'leave_request', 'leave_reviewed', 'attendance_reviewed'
]::text[]));

-- Department chat -----------------------------------------------------------------------------------------------
create table public.portal_work_messages (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.portal_departments(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null default '' check (char_length(body) <= 4000),
  attachments jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  check (char_length(btrim(body)) > 0 or jsonb_array_length(attachments) > 0)
);
comment on table public.portal_work_messages is 'Department workspace chat (members + Executive Lead).';
create index portal_work_messages_dept_idx on public.portal_work_messages (department_id, created_at desc);
alter table public.portal_work_messages enable row level security;
create policy "Workspace members read department chat" on public.portal_work_messages
  for select to authenticated using ((select private.in_department(department_id)));
create policy "Workspace members write department chat" on public.portal_work_messages
  for insert to authenticated with check (
    author_id = (select auth.uid()) and (select private.in_department(department_id))
    and private.work_files_ok(department_id, attachments, 10)
  );
create policy "Authors and leaders delete department chat" on public.portal_work_messages
  for delete to authenticated using (author_id = (select auth.uid()) or (select private.runs_department(department_id)));

-- Projects ------------------------------------------------------------------------------------------------------
create table public.portal_projects (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.portal_departments(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 80),
  key text not null check (key ~ '^[A-Z][A-Z0-9]{1,5}$'),
  description text not null default '' check (char_length(description) <= 2000),
  color text not null default 'orange' check (color in ('orange', 'blue', 'green', 'violet', 'pink', 'teal', 'amber', 'slate')),
  status text not null default 'active' check (status in ('active', 'archived')),
  lead_id uuid references public.profiles(id) on delete set null,
  due_date date,
  labels jsonb not null default '[]'::jsonb check (jsonb_typeof(labels) = 'array' and jsonb_array_length(labels) <= 20),
  task_seq integer not null default 0,
  sort_order integer not null default 0,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (department_id, key)
);
comment on table public.portal_projects is 'Workspace projects (boards) of a department. Labels: [{id, name, color}].';
create trigger portal_projects_set_updated_at before update on public.portal_projects
  for each row execute function public.set_updated_at();

create table public.portal_task_columns (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.portal_projects(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  category text not null check (category in ('todo', 'doing', 'review', 'done')),
  wip_limit integer check (wip_limit between 1 and 99),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
comment on table public.portal_task_columns is 'Board columns; category todo / doing / review / done drives the task status.';
create index portal_task_columns_project_idx on public.portal_task_columns (project_id, sort_order);

create table public.portal_tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.portal_projects(id) on delete cascade,
  department_id uuid not null references public.portal_departments(id) on delete cascade,
  column_id uuid not null references public.portal_task_columns(id),
  number integer not null,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  description text not null default '' check (char_length(description) <= 10000),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  labels text[] not null default '{}' check (cardinality(labels) <= 10),
  start_date date,
  due_at timestamptz,
  estimate_minutes integer check (estimate_minutes between 1 and 100000),
  attachments jsonb not null default '[]'::jsonb,
  sort_order double precision not null default 0,
  created_by uuid references public.profiles(id) on delete set null,
  completed_at timestamptz,
  due_notified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, number)
);
comment on table public.portal_tasks is 'Workspace tasks (cards). Status = category of column_id.';
create index portal_tasks_column_idx on public.portal_tasks (column_id, sort_order);
create index portal_tasks_department_idx on public.portal_tasks (department_id);
create index portal_tasks_due_idx on public.portal_tasks (due_at) where completed_at is null;
create trigger portal_tasks_set_updated_at before update on public.portal_tasks
  for each row execute function public.set_updated_at();

alter table public.portal_notifications
  add column if not exists task_id uuid references public.portal_tasks(id) on delete cascade;

create table public.portal_task_assignees (
  task_id uuid not null references public.portal_tasks(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  assigned_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (task_id, user_id)
);
create index portal_task_assignees_user_idx on public.portal_task_assignees (user_id);

create table public.portal_task_checklist (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.portal_tasks(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 300),
  done boolean not null default false,
  done_by uuid references public.profiles(id) on delete set null,
  done_at timestamptz,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index portal_task_checklist_task_idx on public.portal_task_checklist (task_id, sort_order);

create table public.portal_task_comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.portal_tasks(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null default '' check (char_length(body) <= 5000),
  attachments jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  edited_at timestamptz
);
create index portal_task_comments_task_idx on public.portal_task_comments (task_id, created_at);

create table public.portal_task_submissions (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.portal_tasks(id) on delete cascade,
  submitted_by uuid not null references public.profiles(id) on delete cascade,
  note text not null default '' check (char_length(note) <= 5000),
  attachments jsonb not null default '[]'::jsonb,
  links text[] not null default '{}' check (cardinality(links) <= 10),
  status text not null default 'pending' check (status in ('pending', 'approved', 'revision')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  review_note text check (char_length(review_note) <= 2000),
  created_at timestamptz not null default now()
);
comment on table public.portal_task_submissions is 'Results handed in for a task; a reviewer approves (done) or asks for a revision.';
create index portal_task_submissions_task_idx on public.portal_task_submissions (task_id, created_at desc);

create table public.portal_task_activity (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.portal_tasks(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  kind text not null,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index portal_task_activity_task_idx on public.portal_task_activity (task_id, created_at desc);

-- Access helpers for tasks --------------------------------------------------------------------------------------
create or replace function private.task_department(p_task uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select department_id from public.portal_tasks where id = p_task;
$$;

create or replace function private.can_see_task(p_task uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.in_department(private.task_department(p_task)), false);
$$;

-- Reviewer / organiser of a task: the Executive Lead, the department's leaders, the project lead or the creator.
create or replace function private.task_can_manage(p_task uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select private.in_department(t.department_id) and (
      private.runs_department(t.department_id) or p.lead_id = (select auth.uid()) or t.created_by = (select auth.uid())
    )
    from public.portal_tasks t join public.portal_projects p on p.id = t.project_id
    where t.id = p_task
  ), false);
$$;

-- Can change the card (fields, column, checklist): managers and assignees.
create or replace function private.task_can_edit(p_task uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.task_can_manage(p_task) or (
    private.can_see_task(p_task)
    and exists (select 1 from public.portal_task_assignees a where a.task_id = p_task and a.user_id = (select auth.uid()))
  );
$$;

create or replace function private.project_can_manage(p_project uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select private.in_department(p.department_id)
      and (private.runs_department(p.department_id) or p.lead_id = (select auth.uid()))
    from public.portal_projects p where p.id = p_project
  ), false);
$$;

create or replace function private.task_log(p_task uuid, p_kind text, p_data jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.portal_task_activity (task_id, actor_id, kind, data) values (p_task, (select auth.uid()), p_kind, coalesce(p_data, '{}'::jsonb));
$$;

-- Everyone who should hear about a task: assignees, creator, project lead (minus the actor).
create or replace function private.task_people(p_task uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct x) filter (where x is not null), '{}'::uuid[]) from (
    select a.user_id x from public.portal_task_assignees a where a.task_id = p_task
    union all select t.created_by from public.portal_tasks t where t.id = p_task
    union all select p.lead_id from public.portal_tasks t join public.portal_projects p on p.id = t.project_id where t.id = p_task
  ) s;
$$;

-- Reviewers of a submitted result: creator, project lead and the department's leaders.
create or replace function private.task_reviewers(p_task uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct x) filter (where x is not null), '{}'::uuid[]) from (
    select t.created_by x from public.portal_tasks t where t.id = p_task
    union all select p.lead_id from public.portal_tasks t join public.portal_projects p on p.id = t.project_id where t.id = p_task
    union all select d.head_id from public.portal_tasks t join public.portal_departments d on d.id = t.department_id where t.id = p_task
    union all select f.manager_id from public.portal_tasks t join public.portal_department_functions f on f.department_id = t.department_id where t.id = p_task
  ) s;
$$;

-- Sends one workspace notification to each listed active account (never to the actor).
create or replace function private.work_notify(p_users uuid[], p_kind text, p_task uuid, p_dept uuid, p_data jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.portal_notifications (user_id, actor_id, kind, task_id, department_id, data)
  select distinct u, (select auth.uid()), p_kind, p_task, p_dept, coalesce(p_data, '{}'::jsonb)
  from unnest(p_users) u
  join public.profiles p on p.id = u and p.is_active
  where u is distinct from (select auth.uid());
$$;

-- RLS: read-only for workspace members; every write is an RPC. ---------------------------------------------------
alter table public.portal_projects enable row level security;
alter table public.portal_task_columns enable row level security;
alter table public.portal_tasks enable row level security;
alter table public.portal_task_assignees enable row level security;
alter table public.portal_task_checklist enable row level security;
alter table public.portal_task_comments enable row level security;
alter table public.portal_task_submissions enable row level security;
alter table public.portal_task_activity enable row level security;

create policy "Workspace members read projects" on public.portal_projects
  for select to authenticated using ((select private.in_department(department_id)));
create policy "Workspace members read columns" on public.portal_task_columns
  for select to authenticated using (exists (
    select 1 from public.portal_projects p where p.id = project_id and (select private.in_department(p.department_id))
  ));
create policy "Workspace members read tasks" on public.portal_tasks
  for select to authenticated using ((select private.in_department(department_id)));
create policy "Workspace members read assignees" on public.portal_task_assignees
  for select to authenticated using (private.can_see_task(task_id));
create policy "Workspace members read checklists" on public.portal_task_checklist
  for select to authenticated using (private.can_see_task(task_id));
create policy "Workspace members read task comments" on public.portal_task_comments
  for select to authenticated using (private.can_see_task(task_id));
create policy "Workspace members read submissions" on public.portal_task_submissions
  for select to authenticated using (private.can_see_task(task_id));
create policy "Workspace members read task activity" on public.portal_task_activity
  for select to authenticated using (private.can_see_task(task_id));

-- Project RPCs ----------------------------------------------------------------------------------------------------
create or replace function private.project_labels_ok(p_labels jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  l jsonb;
begin
  if p_labels is null or jsonb_typeof(p_labels) <> 'array' or jsonb_array_length(p_labels) > 20 then return false; end if;
  for l in select * from jsonb_array_elements(p_labels) loop
    if jsonb_typeof(l) <> 'object' or coalesce(l->>'id', '') !~ '^[a-z0-9]{1,12}$'
       or char_length(btrim(coalesce(l->>'name', ''))) not between 1 and 30
       or coalesce(l->>'color', '') not in ('orange', 'blue', 'green', 'violet', 'pink', 'teal', 'amber', 'slate', 'red')
    then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

create or replace function public.portal_project_save(
  p_id uuid, p_department uuid, p_name text, p_key text, p_description text, p_color text,
  p_lead uuid, p_due_date date, p_labels jsonb
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := p_id;
  v_dept uuid := p_department;
  v_key text := upper(btrim(coalesce(p_key, '')));
begin
  if v_id is not null then
    select department_id into v_dept from public.portal_projects where id = v_id;
    if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
    if not private.project_can_manage(v_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  elsif not private.runs_department(v_dept) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 2 and 80 then raise exception 'invalid_name' using errcode = '22023'; end if;
  if v_key !~ '^[A-Z][A-Z0-9]{1,5}$' then raise exception 'invalid_key' using errcode = '22023'; end if;
  if char_length(coalesce(p_description, '')) > 2000 then raise exception 'invalid_description' using errcode = '22023'; end if;
  if not private.project_labels_ok(coalesce(p_labels, '[]'::jsonb)) then raise exception 'invalid_labels' using errcode = '22023'; end if;
  if p_lead is not null and not exists (
    select 1 from public.profiles where id = p_lead and is_active and (department_id = v_dept or rank = 'founder')
  ) then
    raise exception 'invalid_assignee' using errcode = '22023';
  end if;
  if exists (select 1 from public.portal_projects where department_id = v_dept and key = v_key and id is distinct from v_id) then
    raise exception 'key_taken' using errcode = '23505';
  end if;

  if v_id is null then
    insert into public.portal_projects (department_id, name, key, description, color, lead_id, due_date, labels, created_by, sort_order)
    values (v_dept, btrim(p_name), v_key, coalesce(p_description, ''), coalesce(nullif(p_color, ''), 'orange'), p_lead, p_due_date,
            coalesce(p_labels, '[]'::jsonb), (select auth.uid()),
            coalesce((select max(sort_order) + 10 from public.portal_projects where department_id = v_dept), 10))
    returning id into v_id;
    insert into public.portal_task_columns (project_id, name, category, sort_order) values
      (v_id, 'Backlog', 'todo', 10), (v_id, 'Dikerjakan', 'doing', 20), (v_id, 'Review', 'review', 30), (v_id, 'Selesai', 'done', 40);
  else
    update public.portal_projects set
      name = btrim(p_name), key = v_key, description = coalesce(p_description, ''), color = coalesce(nullif(p_color, ''), color),
      lead_id = p_lead, due_date = p_due_date, labels = coalesce(p_labels, '[]'::jsonb)
    where id = v_id;
  end if;
  return v_id;
end;
$$;

create or replace function public.portal_project_archive(p_id uuid, p_archived boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.project_can_manage(p_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.portal_projects set status = case when p_archived then 'archived' else 'active' end where id = p_id;
end;
$$;

-- Deletes a project with its tasks; returns the file paths the caller should remove from storage.
create or replace function public.portal_project_delete(p_id uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare
  v_paths text[];
begin
  if not exists (select 1 from public.portal_projects p where p.id = p_id and private.runs_department(p.department_id)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select coalesce(array_agg(distinct f->>'path'), '{}'::text[]) into v_paths from (
    select jsonb_array_elements(t.attachments) f from public.portal_tasks t where t.project_id = p_id
    union all
    select jsonb_array_elements(c.attachments) from public.portal_task_comments c join public.portal_tasks t on t.id = c.task_id where t.project_id = p_id
    union all
    select jsonb_array_elements(s.attachments) from public.portal_task_submissions s join public.portal_tasks t on t.id = s.task_id where t.project_id = p_id
  ) x;
  delete from public.portal_tasks where project_id = p_id;
  delete from public.portal_projects where id = p_id;
  return v_paths;
end;
$$;

-- Columns -----------------------------------------------------------------------------------------------------
create or replace function public.portal_column_save(p_id uuid, p_project uuid, p_name text, p_category text, p_wip integer)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := p_id;
  v_project uuid := p_project;
begin
  if v_id is not null then
    select project_id into v_project from public.portal_task_columns where id = v_id;
    if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  end if;
  if not private.project_can_manage(v_project) then raise exception 'forbidden' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 40 then raise exception 'invalid_name' using errcode = '22023'; end if;
  if p_category not in ('todo', 'doing', 'review', 'done') then raise exception 'invalid_category' using errcode = '22023'; end if;
  if v_id is null then
    if (select count(*) from public.portal_task_columns where project_id = v_project) >= 12 then
      raise exception 'too_many' using errcode = '22023';
    end if;
    insert into public.portal_task_columns (project_id, name, category, wip_limit, sort_order)
    values (v_project, btrim(p_name), p_category, p_wip,
            coalesce((select max(sort_order) + 10 from public.portal_task_columns where project_id = v_project), 10))
    returning id into v_id;
  else
    update public.portal_task_columns set name = btrim(p_name), category = p_category, wip_limit = p_wip where id = v_id;
  end if;
  return v_id;
end;
$$;

-- Moves a column one step left (-1) or right (+1).
create or replace function public.portal_column_move(p_id uuid, p_step integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_project uuid;
  v_ids uuid[];
  v_pos integer;
  v_other integer;
begin
  select project_id into v_project from public.portal_task_columns where id = p_id;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not private.project_can_manage(v_project) then raise exception 'forbidden' using errcode = '42501'; end if;
  select array_agg(id order by sort_order, created_at) into v_ids from public.portal_task_columns where project_id = v_project;
  v_pos := array_position(v_ids, p_id);
  v_other := v_pos + sign(p_step)::integer;
  if v_other < 1 or v_other > cardinality(v_ids) then return; end if;
  v_ids[v_pos] := v_ids[v_other];
  v_ids[v_other] := p_id;
  update public.portal_task_columns c set sort_order = x.n * 10
  from unnest(v_ids) with ordinality as x(id, n) where c.id = x.id;
end;
$$;

-- Deletes a column; its tasks move to p_move_to (another column of the same project).
create or replace function public.portal_column_delete(p_id uuid, p_move_to uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_project uuid;
begin
  select project_id into v_project from public.portal_task_columns where id = p_id;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not private.project_can_manage(v_project) then raise exception 'forbidden' using errcode = '42501'; end if;
  if (select count(*) from public.portal_task_columns where project_id = v_project) <= 1 then
    raise exception 'last_column' using errcode = '22023';
  end if;
  if exists (select 1 from public.portal_tasks where column_id = p_id) then
    if p_move_to is null or p_move_to = p_id
       or not exists (select 1 from public.portal_task_columns where id = p_move_to and project_id = v_project) then
      raise exception 'invalid_column' using errcode = '22023';
    end if;
    update public.portal_tasks set column_id = p_move_to where column_id = p_id;
  end if;
  delete from public.portal_task_columns where id = p_id;
end;
$$;

-- Tasks ---------------------------------------------------------------------------------------------------------
create or replace function private.task_assignees_ok(p_dept uuid, p_users uuid[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select cardinality(coalesce(p_users, '{}'::uuid[])) <= 10 and not exists (
    select 1 from unnest(coalesce(p_users, '{}'::uuid[])) u
    where not exists (select 1 from public.profiles p where p.id = u and p.is_active and (p.department_id = p_dept or p.rank = 'founder'))
  );
$$;

create or replace function public.portal_task_create(
  p_project uuid, p_column uuid, p_title text, p_description text, p_priority text, p_labels text[],
  p_start_date date, p_due_at timestamptz, p_estimate_minutes integer, p_assignees uuid[], p_attachments jsonb, p_checklist text[]
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_dept uuid;
  v_status text;
  v_column uuid := p_column;
  v_number integer;
  v_id uuid;
  v_assignees uuid[] := coalesce((select array_agg(distinct u) from unnest(p_assignees) u where u is not null), '{}'::uuid[]);
  v_item text;
  v_n integer := 0;
begin
  select department_id, status into v_dept, v_status from public.portal_projects where id = p_project;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not private.in_department(v_dept) then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_status <> 'active' then raise exception 'project_archived' using errcode = '22023'; end if;
  if v_column is null then
    select id into v_column from public.portal_task_columns where project_id = p_project order by sort_order limit 1;
  elsif not exists (select 1 from public.portal_task_columns where id = v_column and project_id = p_project) then
    raise exception 'invalid_column' using errcode = '22023';
  end if;
  if exists (select 1 from public.portal_task_columns where id = v_column and category = 'done') and not private.runs_department(v_dept)
     and not exists (select 1 from public.portal_projects where id = p_project and lead_id = v_me) then
    raise exception 'review_needed' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_title, ''))) not between 1 and 200 then raise exception 'invalid_title' using errcode = '22023'; end if;
  if char_length(coalesce(p_description, '')) > 10000 then raise exception 'invalid_description' using errcode = '22023'; end if;
  if coalesce(p_priority, 'medium') not in ('low', 'medium', 'high', 'urgent') then raise exception 'invalid_priority' using errcode = '22023'; end if;
  if not private.task_assignees_ok(v_dept, v_assignees) then raise exception 'invalid_assignee' using errcode = '22023'; end if;
  if not private.work_files_ok(v_dept, coalesce(p_attachments, '[]'::jsonb), 20) then raise exception 'invalid_attachments' using errcode = '22023'; end if;
  if cardinality(coalesce(p_checklist, '{}'::text[])) > 50 then raise exception 'invalid_checklist' using errcode = '22023'; end if;

  update public.portal_projects set task_seq = task_seq + 1 where id = p_project returning task_seq into v_number;
  insert into public.portal_tasks (
    project_id, department_id, column_id, number, title, description, priority, labels, start_date, due_at,
    estimate_minutes, attachments, sort_order, created_by,
    completed_at
  ) values (
    p_project, v_dept, v_column, v_number, btrim(p_title), coalesce(p_description, ''), coalesce(p_priority, 'medium'),
    coalesce(p_labels, '{}'::text[]), p_start_date, p_due_at, p_estimate_minutes, coalesce(p_attachments, '[]'::jsonb),
    coalesce((select min(sort_order) - 1024 from public.portal_tasks where column_id = v_column), 0), v_me,
    case when exists (select 1 from public.portal_task_columns where id = v_column and category = 'done') then now() end
  ) returning id into v_id;

  insert into public.portal_task_assignees (task_id, user_id, assigned_by) select v_id, u, v_me from unnest(v_assignees) u;
  foreach v_item in array coalesce(p_checklist, '{}'::text[]) loop
    if char_length(btrim(v_item)) between 1 and 300 then
      v_n := v_n + 10;
      insert into public.portal_task_checklist (task_id, body, sort_order) values (v_id, btrim(v_item), v_n);
    end if;
  end loop;
  perform private.task_log(v_id, 'created', jsonb_build_object('column', v_column));
  perform private.work_notify(v_assignees, 'task_assigned', v_id, v_dept, jsonb_build_object('title', btrim(p_title)));
  return v_id;
end;
$$;

-- Changes the given fields: title, description, priority, labels, start_date, due_at, estimate_minutes, attachments.
create or replace function public.portal_task_update(p_id uuid, p_patch jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  t public.portal_tasks;
  v_fields text[] := '{}';
  k text;
begin
  select * into t from public.portal_tasks where id = p_id;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not private.task_can_edit(p_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  for k in select jsonb_object_keys(coalesce(p_patch, '{}'::jsonb)) loop
    if k not in ('title', 'description', 'priority', 'labels', 'start_date', 'due_at', 'estimate_minutes', 'attachments') then
      raise exception 'invalid_field' using errcode = '22023';
    end if;
    v_fields := v_fields || k;
  end loop;
  if p_patch ? 'title' then
    if char_length(btrim(coalesce(p_patch->>'title', ''))) not between 1 and 200 then raise exception 'invalid_title' using errcode = '22023'; end if;
    t.title := btrim(p_patch->>'title');
  end if;
  if p_patch ? 'description' then
    if char_length(coalesce(p_patch->>'description', '')) > 10000 then raise exception 'invalid_description' using errcode = '22023'; end if;
    t.description := coalesce(p_patch->>'description', '');
  end if;
  if p_patch ? 'priority' then
    if coalesce(p_patch->>'priority', '') not in ('low', 'medium', 'high', 'urgent') then raise exception 'invalid_priority' using errcode = '22023'; end if;
    t.priority := p_patch->>'priority';
  end if;
  if p_patch ? 'labels' then
    if jsonb_typeof(p_patch->'labels') <> 'array' or jsonb_array_length(p_patch->'labels') > 10 then
      raise exception 'invalid_labels' using errcode = '22023';
    end if;
    t.labels := coalesce((select array_agg(x) from jsonb_array_elements_text(p_patch->'labels') x), '{}'::text[]);
  end if;
  if p_patch ? 'start_date' then t.start_date := nullif(p_patch->>'start_date', '')::date; end if;
  if p_patch ? 'due_at' then
    t.due_at := nullif(p_patch->>'due_at', '')::timestamptz;
    t.due_notified_at := null;
  end if;
  if p_patch ? 'estimate_minutes' then t.estimate_minutes := nullif(p_patch->>'estimate_minutes', '')::integer; end if;
  if p_patch ? 'attachments' then
    if not private.work_files_ok(t.department_id, p_patch->'attachments', 20) then raise exception 'invalid_attachments' using errcode = '22023'; end if;
    t.attachments := p_patch->'attachments';
  end if;
  update public.portal_tasks set
    title = t.title, description = t.description, priority = t.priority, labels = t.labels, start_date = t.start_date,
    due_at = t.due_at, due_notified_at = t.due_notified_at, estimate_minutes = t.estimate_minutes, attachments = t.attachments
  where id = p_id;
  if cardinality(v_fields) > 0 then perform private.task_log(p_id, 'updated', jsonb_build_object('fields', to_jsonb(v_fields))); end if;
end;
$$;

-- Moves a card to a column at a position (sort value computed by the client between its new neighbours).
create or replace function public.portal_task_move(p_id uuid, p_column uuid, p_sort double precision) returns void
language plpgsql security definer set search_path = '' as $$
declare
  t public.portal_tasks;
  v_from text;
  v_to text;
begin
  select * into t from public.portal_tasks where id = p_id;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not private.task_can_edit(p_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  select category into v_to from public.portal_task_columns where id = p_column and project_id = t.project_id;
  if not found then raise exception 'invalid_column' using errcode = '22023'; end if;
  select category into v_from from public.portal_task_columns where id = t.column_id;
  if (v_to = 'done' or v_from = 'done') and v_to is distinct from v_from and not private.task_can_manage(p_id) then
    raise exception 'review_needed' using errcode = '42501';
  end if;
  update public.portal_tasks set
    column_id = p_column,
    sort_order = coalesce(p_sort, sort_order),
    completed_at = case when v_to = 'done' then coalesce(completed_at, now()) else null end
  where id = p_id;
  if t.column_id is distinct from p_column then
    perform private.task_log(p_id, 'moved', jsonb_build_object('from', t.column_id, 'to', p_column));
  end if;
end;
$$;

-- Replaces the assignees.
create or replace function public.portal_task_assign(p_id uuid, p_users uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  t public.portal_tasks;
  v_new uuid[] := coalesce((select array_agg(distinct u) from unnest(p_users) u where u is not null), '{}'::uuid[]);
  v_old uuid[];
  v_added uuid[];
  v_removed uuid[];
  v_me uuid := (select auth.uid());
begin
  select * into t from public.portal_tasks where id = p_id;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  select coalesce(array_agg(user_id), '{}'::uuid[]) into v_old from public.portal_task_assignees where task_id = p_id;
  -- Managers assign anyone in the department; an assignee may only add or remove themselves.
  if not private.task_can_manage(p_id) then
    if not private.can_see_task(p_id)
       or exists (select 1 from unnest(v_new) u where u <> v_me and not (u = any (v_old)))
       or exists (select 1 from unnest(v_old) u where u <> v_me and not (u = any (v_new))) then
      raise exception 'forbidden' using errcode = '42501';
    end if;
  end if;
  if not private.task_assignees_ok(t.department_id, v_new) then raise exception 'invalid_assignee' using errcode = '22023'; end if;
  v_added := coalesce((select array_agg(u) from unnest(v_new) u where not (u = any (v_old))), '{}'::uuid[]);
  v_removed := coalesce((select array_agg(u) from unnest(v_old) u where not (u = any (v_new))), '{}'::uuid[]);
  if cardinality(v_added) = 0 and cardinality(v_removed) = 0 then return; end if;
  delete from public.portal_task_assignees where task_id = p_id and user_id = any (v_removed);
  insert into public.portal_task_assignees (task_id, user_id, assigned_by) select p_id, u, v_me from unnest(v_added) u;
  perform private.task_log(p_id, 'assigned', jsonb_build_object('added', to_jsonb(v_added), 'removed', to_jsonb(v_removed)));
  perform private.work_notify(v_added, 'task_assigned', p_id, t.department_id, jsonb_build_object('title', t.title));
end;
$$;

create or replace function public.portal_task_delete(p_id uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare
  v_paths text[];
begin
  if not exists (
    select 1 from public.portal_tasks t
    where t.id = p_id and private.in_department(t.department_id)
      and (private.runs_department(t.department_id) or t.created_by = (select auth.uid())
           or exists (select 1 from public.portal_projects p where p.id = t.project_id and p.lead_id = (select auth.uid())))
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select coalesce(array_agg(distinct f->>'path'), '{}'::text[]) into v_paths from (
    select jsonb_array_elements(attachments) f from public.portal_tasks where id = p_id
    union all select jsonb_array_elements(attachments) from public.portal_task_comments where task_id = p_id
    union all select jsonb_array_elements(attachments) from public.portal_task_submissions where task_id = p_id
  ) x;
  delete from public.portal_tasks where id = p_id;
  return v_paths;
end;
$$;

-- Checklist -----------------------------------------------------------------------------------------------------
create or replace function public.portal_task_check_save(p_id uuid, p_task uuid, p_body text, p_done boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := p_id;
  v_task uuid := p_task;
  v_was boolean;
begin
  if v_id is not null then
    select task_id, done into v_task, v_was from public.portal_task_checklist where id = v_id;
    if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  end if;
  if not private.task_can_edit(v_task) then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_body is not null and char_length(btrim(p_body)) not between 1 and 300 then raise exception 'invalid_checklist' using errcode = '22023'; end if;
  if v_id is null then
    if p_body is null then raise exception 'invalid_checklist' using errcode = '22023'; end if;
    if (select count(*) from public.portal_task_checklist where task_id = v_task) >= 50 then raise exception 'too_many' using errcode = '22023'; end if;
    insert into public.portal_task_checklist (task_id, body, sort_order)
    values (v_task, btrim(p_body), coalesce((select max(sort_order) + 10 from public.portal_task_checklist where task_id = v_task), 10))
    returning id into v_id;
  else
    update public.portal_task_checklist set
      body = coalesce(btrim(p_body), body),
      done = coalesce(p_done, done),
      done_by = case when p_done is null then done_by when p_done then case when v_was then done_by else (select auth.uid()) end end,
      done_at = case when p_done is null then done_at when p_done then case when v_was then done_at else now() end end
    where id = v_id;
    if p_done is true and not v_was then
      perform private.task_log(v_task, 'checked', jsonb_build_object('item', (select body from public.portal_task_checklist where id = v_id)));
    end if;
  end if;
  return v_id;
end;
$$;

create or replace function public.portal_task_check_delete(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_task uuid;
begin
  select task_id into v_task from public.portal_task_checklist where id = p_id;
  if not found then return; end if;
  if not private.task_can_edit(v_task) then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.portal_task_checklist where id = p_id;
end;
$$;

-- Comments ------------------------------------------------------------------------------------------------------
create or replace function public.portal_task_comment(p_task uuid, p_body text, p_attachments jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_dept uuid := private.task_department(p_task);
  v_id uuid;
  v_title text;
begin
  if v_dept is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not private.in_department(v_dept) then raise exception 'forbidden' using errcode = '42501'; end if;
  if char_length(coalesce(p_body, '')) > 5000 then raise exception 'invalid_body' using errcode = '22023'; end if;
  if not private.work_files_ok(v_dept, coalesce(p_attachments, '[]'::jsonb), 10) then raise exception 'invalid_attachments' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_body, ''))) = 0 and jsonb_array_length(coalesce(p_attachments, '[]'::jsonb)) = 0 then
    raise exception 'invalid_body' using errcode = '22023';
  end if;
  insert into public.portal_task_comments (task_id, author_id, body, attachments)
  values (p_task, (select auth.uid()), coalesce(p_body, ''), coalesce(p_attachments, '[]'::jsonb))
  returning id into v_id;
  select title into v_title from public.portal_tasks where id = p_task;
  perform private.work_notify(private.task_people(p_task), 'task_comment', p_task, v_dept,
    jsonb_build_object('title', v_title, 'excerpt', left(btrim(coalesce(p_body, '')), 120)));
  return v_id;
end;
$$;

create or replace function public.portal_task_comment_delete(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c public.portal_task_comments;
begin
  select * into c from public.portal_task_comments where id = p_id;
  if not found then return '[]'::jsonb; end if;
  if c.author_id <> (select auth.uid()) and not private.runs_department(private.task_department(c.task_id)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  delete from public.portal_task_comments where id = p_id;
  return c.attachments;
end;
$$;

-- Results: an assignee hands in work; a reviewer approves (moves to done) or asks for a revision. ----------------
create or replace function public.portal_task_submit(p_task uuid, p_note text, p_attachments jsonb, p_links text[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  t public.portal_tasks;
  v_me uuid := (select auth.uid());
  v_id uuid;
  v_review uuid;
  v_links text[] := coalesce((select array_agg(btrim(l)) from unnest(p_links) l where btrim(l) <> ''), '{}'::text[]);
begin
  select * into t from public.portal_tasks where id = p_task;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not private.in_department(t.department_id)
     or not exists (select 1 from public.portal_task_assignees where task_id = p_task and user_id = v_me) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if char_length(coalesce(p_note, '')) > 5000 then raise exception 'invalid_body' using errcode = '22023'; end if;
  if not private.work_files_ok(t.department_id, coalesce(p_attachments, '[]'::jsonb), 20) then raise exception 'invalid_attachments' using errcode = '22023'; end if;
  if cardinality(v_links) > 10 or exists (select 1 from unnest(v_links) l where l !~* '^https?://\S{3,}$' or char_length(l) > 500) then
    raise exception 'invalid_link' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_note, ''))) = 0 and jsonb_array_length(coalesce(p_attachments, '[]'::jsonb)) = 0 and cardinality(v_links) = 0 then
    raise exception 'invalid_body' using errcode = '22023';
  end if;
  if exists (select 1 from public.portal_task_submissions where task_id = p_task and status = 'pending') then
    raise exception 'submission_pending' using errcode = '22023';
  end if;
  insert into public.portal_task_submissions (task_id, submitted_by, note, attachments, links)
  values (p_task, v_me, coalesce(p_note, ''), coalesce(p_attachments, '[]'::jsonb), v_links)
  returning id into v_id;
  select id into v_review from public.portal_task_columns where project_id = t.project_id and category = 'review' order by sort_order limit 1;
  if v_review is not null then
    update public.portal_tasks set column_id = v_review, completed_at = null where id = p_task;
  end if;
  perform private.task_log(p_task, 'submitted', jsonb_build_object('submission', v_id));
  perform private.work_notify(private.task_reviewers(p_task), 'task_submitted', p_task, t.department_id, jsonb_build_object('title', t.title));
  return v_id;
end;
$$;

create or replace function public.portal_task_review(p_submission uuid, p_approve boolean, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.portal_task_submissions;
  t public.portal_tasks;
  v_target uuid;
begin
  select * into s from public.portal_task_submissions where id = p_submission;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if s.status <> 'pending' then raise exception 'not_pending' using errcode = '22023'; end if;
  if not private.task_can_manage(s.task_id) or (s.submitted_by = (select auth.uid()) and not private.is_owner()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if char_length(coalesce(p_note, '')) > 2000 then raise exception 'invalid_body' using errcode = '22023'; end if;
  if not p_approve and char_length(btrim(coalesce(p_note, ''))) = 0 then raise exception 'note_required' using errcode = '22023'; end if;
  select * into t from public.portal_tasks where id = s.task_id;
  update public.portal_task_submissions set
    status = case when p_approve then 'approved' else 'revision' end,
    reviewed_by = (select auth.uid()), reviewed_at = now(), review_note = nullif(btrim(coalesce(p_note, '')), '')
  where id = p_submission;
  select id into v_target from public.portal_task_columns
    where project_id = t.project_id and category = case when p_approve then 'done' else 'doing' end
    order by sort_order limit 1;
  if v_target is not null then
    update public.portal_tasks set column_id = v_target, completed_at = case when p_approve then now() end where id = t.id;
  end if;
  perform private.task_log(t.id, case when p_approve then 'approved' else 'revision' end, jsonb_build_object('note', nullif(btrim(coalesce(p_note, '')), '')));
  perform private.work_notify(
    array(select user_id from public.portal_task_assignees where task_id = t.id) || s.submitted_by,
    'task_reviewed', t.id, t.department_id,
    jsonb_build_object('title', t.title, 'approved', p_approve, 'note', nullif(btrim(coalesce(p_note, '')), ''))
  );
end;
$$;

-- Grants ----------------------------------------------------------------------------------------------------------
do $$
declare
  f text;
begin
  foreach f in array array[
    'portal_project_save(uuid, uuid, text, text, text, text, uuid, date, jsonb)',
    'portal_project_archive(uuid, boolean)', 'portal_project_delete(uuid)',
    'portal_column_save(uuid, uuid, text, text, integer)', 'portal_column_move(uuid, integer)', 'portal_column_delete(uuid, uuid)',
    'portal_task_create(uuid, uuid, text, text, text, text[], date, timestamptz, integer, uuid[], jsonb, text[])',
    'portal_task_update(uuid, jsonb)', 'portal_task_move(uuid, uuid, double precision)', 'portal_task_assign(uuid, uuid[])',
    'portal_task_delete(uuid)', 'portal_task_check_save(uuid, uuid, text, boolean)', 'portal_task_check_delete(uuid)',
    'portal_task_comment(uuid, text, jsonb)', 'portal_task_comment_delete(uuid)',
    'portal_task_submit(uuid, text, jsonb, text[])', 'portal_task_review(uuid, boolean, text)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;

-- Realtime ------------------------------------------------------------------------------------------------------
alter publication supabase_realtime add table
  public.portal_work_messages, public.portal_projects, public.portal_task_columns, public.portal_tasks,
  public.portal_task_assignees, public.portal_task_checklist, public.portal_task_comments,
  public.portal_task_submissions, public.portal_task_activity;
