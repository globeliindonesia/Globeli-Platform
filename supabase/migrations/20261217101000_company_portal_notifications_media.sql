-- Applied to Supabase project "Globeli Indonesia Platform" on 2026-12-17.
-- Company Portal, part 3: notifications (written only by triggers), badge counts, pinned posts, realtime,
-- and the private bucket portal-media (50 MB per file, signed URLs):
--   feed/<uid>/<file>, stories/<uid>/<file>  → every active member can read, only the owner uploads
--   chat/<conversation>/<uid>/<file>          → only members of that chat read and upload

-- 5. Notifications ---------------------------------------------------------------------------------------------
create table public.portal_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete cascade,
  kind text not null check (kind in (
    'post_mention', 'post_tag', 'post_comment', 'comment_reply', 'comment_mention', 'post_reaction',
    'comment_reaction', 'message_mention', 'story_reaction', 'profile_request', 'profile_reviewed'
  )),
  post_id uuid references public.portal_posts (id) on delete cascade,
  comment_id uuid references public.portal_post_comments (id) on delete cascade,
  conversation_id uuid references public.portal_conversations (id) on delete cascade,
  message_id uuid references public.portal_messages (id) on delete cascade,
  story_id uuid references public.portal_stories (id) on delete cascade,
  change_request_id uuid references public.profile_change_requests (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
comment on table public.portal_notifications is
  'Company Portal notifications, written only by triggers. data: emoji, excerpt, approved.';
create index portal_notifications_user_idx on public.portal_notifications (user_id, created_at desc);
create index portal_notifications_unread_idx on public.portal_notifications (user_id) where read_at is null;
create index portal_notifications_actor_idx on public.portal_notifications (actor_id);
create index portal_notifications_post_idx on public.portal_notifications (post_id);
create index portal_notifications_comment_idx on public.portal_notifications (comment_id);
create index portal_notifications_conversation_idx on public.portal_notifications (conversation_id);
create index portal_notifications_message_idx on public.portal_notifications (message_id);
create index portal_notifications_story_idx on public.portal_notifications (story_id);
create index portal_notifications_request_idx on public.portal_notifications (change_request_id);
alter table public.portal_notifications enable row level security;
create policy "Read own notifications" on public.portal_notifications
  for select to authenticated using (user_id = (select auth.uid()));

create or replace function public.portal_read_notifications(p_ids uuid[])
returns void
language sql
security definer
set search_path = ''
as $$
  update public.portal_notifications set read_at = now()
  where user_id = (select auth.uid()) and read_at is null and (p_ids is null or id = any (p_ids));
$$;

create or replace function private.portal_excerpt(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(left(regexp_replace(btrim(coalesce(p, '')), '\s+', ' ', 'g'), 140), '');
$$;

create or replace function private.portal_notify_post()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  old_people uuid[] := '{}'::uuid[];
begin
  if tg_op = 'UPDATE' then old_people := old.mentions || old.tagged; end if;
  insert into public.portal_notifications (user_id, actor_id, kind, post_id, data)
  select x, new.author_id, case when x = any (new.tagged) then 'post_tag' else 'post_mention' end, new.id,
    jsonb_build_object('excerpt', private.portal_excerpt(new.body))
  from unnest(private.portal_people(new.mentions || new.tagged, new.author_id)) x
  where not (x = any (old_people));
  return null;
end;
$$;
create trigger portal_notify_post after insert or update of mentions on public.portal_posts
  for each row execute function private.portal_notify_post();

create or replace function private.portal_notify_comment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  post_author uuid;
  parent_author uuid;
  done uuid[] := array[new.author_id];
  excerpt jsonb := jsonb_build_object('excerpt', private.portal_excerpt(new.body));
begin
  select author_id into post_author from public.portal_posts where id = new.post_id;
  if new.parent_id is not null then
    select author_id into parent_author from public.portal_post_comments where id = new.parent_id;
    if parent_author is not null and not (parent_author = any (done)) then
      insert into public.portal_notifications (user_id, actor_id, kind, post_id, comment_id, data)
        values (parent_author, new.author_id, 'comment_reply', new.post_id, new.id, excerpt);
      done := done || parent_author;
    end if;
  end if;
  if post_author is not null and not (post_author = any (done)) then
    insert into public.portal_notifications (user_id, actor_id, kind, post_id, comment_id, data)
      values (post_author, new.author_id, 'post_comment', new.post_id, new.id, excerpt);
    done := done || post_author;
  end if;
  insert into public.portal_notifications (user_id, actor_id, kind, post_id, comment_id, data)
    select x, new.author_id, 'comment_mention', new.post_id, new.id, excerpt
    from unnest(new.mentions) x where not (x = any (done));
  return null;
end;
$$;
create trigger portal_notify_comment after insert on public.portal_post_comments
  for each row execute function private.portal_notify_comment();

-- Reactions: one notification per person per post / comment, replaced when the emoji changes, removed with the reaction.
create or replace function private.portal_notify_post_reaction()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  author uuid;
begin
  if tg_op = 'DELETE' then
    delete from public.portal_notifications
      where kind = 'post_reaction' and post_id = old.post_id and actor_id = old.user_id;
  else
    delete from public.portal_notifications
      where kind = 'post_reaction' and post_id = new.post_id and actor_id = new.user_id;
    select author_id into author from public.portal_posts where id = new.post_id;
    if author is not null and author <> new.user_id then
      insert into public.portal_notifications (user_id, actor_id, kind, post_id, data)
        values (author, new.user_id, 'post_reaction', new.post_id, jsonb_build_object('emoji', new.emoji));
    end if;
  end if;
  return null;
end;
$$;
create trigger portal_notify_post_reaction after insert or update or delete on public.portal_post_reactions
  for each row execute function private.portal_notify_post_reaction();

create or replace function private.portal_notify_comment_reaction()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.portal_post_comments;
begin
  if tg_op = 'DELETE' then
    delete from public.portal_notifications
      where kind = 'comment_reaction' and comment_id = old.comment_id and actor_id = old.user_id;
  else
    delete from public.portal_notifications
      where kind = 'comment_reaction' and comment_id = new.comment_id and actor_id = new.user_id;
    select * into c from public.portal_post_comments where id = new.comment_id;
    if found and c.author_id <> new.user_id then
      insert into public.portal_notifications (user_id, actor_id, kind, post_id, comment_id, data)
        values (c.author_id, new.user_id, 'comment_reaction', c.post_id, c.id,
                jsonb_build_object('emoji', new.emoji, 'excerpt', private.portal_excerpt(c.body)));
    end if;
  end if;
  return null;
end;
$$;
create trigger portal_notify_comment_reaction after insert or update or delete on public.portal_comment_reactions
  for each row execute function private.portal_notify_comment_reaction();

create or replace function private.portal_notify_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.sender_id is not null and cardinality(new.mentions) > 0 then
    insert into public.portal_notifications (user_id, actor_id, kind, conversation_id, message_id, data)
      select x, new.sender_id, 'message_mention', new.conversation_id, new.id,
        jsonb_build_object('excerpt', private.portal_excerpt(new.body))
      from unnest(new.mentions) x;
  end if;
  return null;
end;
$$;
create trigger portal_notify_message after insert on public.portal_messages
  for each row execute function private.portal_notify_message();

create or replace function private.portal_notify_story_reaction()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  author uuid;
begin
  if new.reaction is null then return null; end if;
  if tg_op = 'UPDATE' then
    if new.reaction is not distinct from old.reaction then return null; end if;
  end if;
  select author_id into author from public.portal_stories where id = new.story_id;
  delete from public.portal_notifications where kind = 'story_reaction' and story_id = new.story_id and actor_id = new.viewer_id;
  if author is not null and author <> new.viewer_id then
    insert into public.portal_notifications (user_id, actor_id, kind, story_id, data)
      values (author, new.viewer_id, 'story_reaction', new.story_id, jsonb_build_object('emoji', new.reaction));
  end if;
  return null;
end;
$$;
create trigger portal_notify_story_reaction after insert or update of reaction on public.portal_story_views
  for each row execute function private.portal_notify_story_reaction();

create or replace function private.portal_notify_profile_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.portal_notifications (user_id, actor_id, kind, change_request_id)
      select p.id, new.profile_id, 'profile_request', new.id
      from public.profiles p where p.is_owner and p.is_active and p.id <> new.profile_id;
  elsif old.status = 'pending' and new.status in ('approved', 'rejected') then
    delete from public.portal_notifications where kind = 'profile_request' and change_request_id = new.id;
    insert into public.portal_notifications (user_id, actor_id, kind, change_request_id, data)
      values (new.profile_id, new.reviewed_by, 'profile_reviewed', new.id,
              jsonb_build_object('approved', new.status = 'approved', 'note', new.review_note));
  elsif old.status = 'pending' and new.status = 'cancelled' then
    delete from public.portal_notifications where kind = 'profile_request' and change_request_id = new.id;
  end if;
  return null;
end;
$$;
create trigger portal_notify_profile_request after insert or update of status on public.profile_change_requests
  for each row execute function private.portal_notify_profile_request();

-- Badge counts for the portal header and sidebar.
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
      else 0 end);
$$;

-- 6. Pin a post (pimpinan) -------------------------------------------------------------------------------------
create or replace function public.portal_pin_post(p_post uuid, p_pinned boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_owner() then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.portal_posts set pinned_at = case when p_pinned then now() end where id = p_post;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
end;
$$;

-- 7. Grants ----------------------------------------------------------------------------------------------------
revoke execute on function
  private.portal_people(uuid[], uuid)
  from public, anon;
grant execute on function private.portal_people(uuid[], uuid) to authenticated;

revoke execute on function
  public.portal_open_direct(uuid),
  public.portal_create_group(text, uuid[]),
  public.portal_rename_group(uuid, text),
  public.portal_add_group_members(uuid, uuid[]),
  public.portal_remove_group_member(uuid, uuid),
  public.portal_set_group_admin(uuid, uuid, boolean),
  public.portal_mark_read(uuid),
  public.portal_conversation_list(),
  public.portal_read_notifications(uuid[]),
  public.portal_unread_counts(),
  public.portal_pin_post(uuid, boolean)
  from public, anon;
grant execute on function
  public.portal_open_direct(uuid),
  public.portal_create_group(text, uuid[]),
  public.portal_rename_group(uuid, text),
  public.portal_add_group_members(uuid, uuid[]),
  public.portal_remove_group_member(uuid, uuid),
  public.portal_set_group_admin(uuid, uuid, boolean),
  public.portal_mark_read(uuid),
  public.portal_conversation_list(),
  public.portal_read_notifications(uuid[]),
  public.portal_unread_counts(),
  public.portal_pin_post(uuid, boolean)
  to authenticated;

-- 8. Realtime --------------------------------------------------------------------------------------------------
alter publication supabase_realtime add table
  public.portal_messages,
  public.portal_message_reactions,
  public.portal_conversation_members,
  public.portal_notifications,
  public.portal_posts;

-- 9. Files: private bucket, signed URLs ------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('portal-media', 'portal-media', false, 52428800);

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
  return false;
end;
$$;
revoke execute on function private.portal_media_access(text, boolean) from public, anon;
grant execute on function private.portal_media_access(text, boolean) to authenticated;

create policy "Members read portal media" on storage.objects
  for select to authenticated
  using (bucket_id = 'portal-media' and private.portal_media_access(name, false));
create policy "Members upload portal media" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'portal-media' and private.portal_media_access(name, true));
create policy "Uploaders and pimpinan delete portal media" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'portal-media'
    and (owner_id = (select auth.uid())::text or (select private.is_owner()))
  );
