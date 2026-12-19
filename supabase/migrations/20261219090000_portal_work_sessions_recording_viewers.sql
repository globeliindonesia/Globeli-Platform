-- Accounts allowed to watch work recordings (Executive Lead, or granted by them) also read the sessions those
-- recordings belong to, so the recordings page can show each session's title and times outside their own department.
drop policy if exists "Department, guests and HR read work sessions" on public.portal_work_sessions;
create policy "Department, guests, HR and recording viewers read work sessions" on public.portal_work_sessions
  for select to authenticated using (
    private.work_can_enter(id) or (select private.staff_can('attendance')) or (select private.work_can_view_recordings())
  );
