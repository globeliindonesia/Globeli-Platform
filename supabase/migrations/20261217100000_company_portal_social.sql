-- Applied to Supabase project "Globeli Indonesia Platform" on 2026-12-17.
-- Company Portal, part 2: office social network for every active portal account.
--   * Feed: portal_posts (text, photos, videos, documents, mentions, tagged people, pinned by pimpinan),
--     portal_post_comments (one reply level, GIF / emoji / photo / document), emoji reactions on posts and comments.
--   * Stories (24 hours): portal_stories + portal_story_views (who saw it, optional emoji reaction).
--   * Chat: portal_conversations (direct or group), portal_conversation_members (last_read_at = read receipts),
--     portal_messages (reply to a message, mentions, attachments, edit, delete), emoji reactions on messages.
--   Notifications, realtime and the file bucket are in 20261217101000_company_portal_notifications_media.sql.
-- Attachment JSON: [{kind: image|video|file|gif, path | url (GIPHY only, kind gif), name, size, mime, w, h}]

-- 1. Helpers ---------------------------------------------------------------------------------------------------
create or replace function private.portal_valid_attachments(p jsonb, p_prefix text, p_max integer)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p) = 'array'
    and jsonb_array_length(p) <= p_max
    and not exists (
      select 1 from jsonb_array_elements(p) a
      where jsonb_typeof(a) <> 'object'
        or coalesce(a ->> 'kind', '') not in ('image', 'video', 'file', 'gif')
        or char_length(coalesce(a ->> 'name', '')) > 200
        or not coalesce(
          (a ? 'path' and starts_with(a ->> 'path', p_prefix) and char_length(a ->> 'path') <= 300
            and (a ->> 'path') !~ '\.\.')
          or (a ->> 'kind' = 'gif' and (a ->> 'url') ~ '^https://(media[0-9]?|i)\.giphy\.com/[A-Za-z0-9/._-]+$'),
          false
        )
    );
$$;

-- Keeps only active portal accounts, once each (and drops p_exclude).
create or replace function private.portal_people(p uuid[], p_exclude uuid)
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(distinct x), '{}'::uuid[])
  from unnest(coalesce(p, '{}'::uuid[])) x
  where x is distinct from p_exclude
    and exists (select 1 from public.profiles pr where pr.id = x and pr.is_active);
$$;

-- 2. Feed ------------------------------------------------------------------------------------------------------
create table public.portal_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null default '' check (char_length(body) <= 5000),
  attachments jsonb not null default '[]'::jsonb,
  mentions uuid[] not null default '{}' check (cardinality(mentions) <= 50),
  tagged uuid[] not null default '{}' check (cardinality(tagged) <= 50),
  pinned_at timestamptz,
  edited_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint portal_posts_attachments_check
    check (private.portal_valid_attachments(attachments, 'feed/' || author_id::text || '/', 10)),
  constraint portal_posts_not_empty check (char_length(btrim(body)) > 0 or jsonb_array_length(attachments) > 0)
);
comment on table public.portal_posts is 'Company Portal feed posts. mentions = @people in the text, tagged = people tagged in the photos.';
create index portal_posts_created_idx on public.portal_posts (created_at desc);
create index portal_posts_author_idx on public.portal_posts (author_id, created_at desc);
create index portal_posts_pinned_idx on public.portal_posts (pinned_at desc) where pinned_at is not null;
create trigger set_updated_at before update on public.portal_posts
  for each row execute function public.set_updated_at();

create table public.portal_post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.portal_posts (id) on delete cascade,
  parent_id uuid references public.portal_post_comments (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null default '' check (char_length(body) <= 2000),
  attachments jsonb not null default '[]'::jsonb,
  mentions uuid[] not null default '{}' check (cardinality(mentions) <= 30),
  edited_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint portal_post_comments_attachments_check
    check (private.portal_valid_attachments(attachments, 'feed/' || author_id::text || '/', 4)),
  constraint portal_post_comments_not_empty check (char_length(btrim(body)) > 0 or jsonb_array_length(attachments) > 0)
);
comment on table public.portal_post_comments is 'Comments on feed posts; parent_id = reply to a top-level comment (one level).';
create index portal_post_comments_post_idx on public.portal_post_comments (post_id, created_at);
create index portal_post_comments_parent_idx on public.portal_post_comments (parent_id);
create index portal_post_comments_author_idx on public.portal_post_comments (author_id);
create trigger set_updated_at before update on public.portal_post_comments
  for each row execute function public.set_updated_at();

create table public.portal_post_reactions (
  post_id uuid not null references public.portal_posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  emoji text not null check (char_length(emoji) between 1 and 16),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
comment on table public.portal_post_reactions is 'One emoji reaction per person per post.';
create index portal_post_reactions_user_idx on public.portal_post_reactions (user_id);

create table public.portal_comment_reactions (
  comment_id uuid not null references public.portal_post_comments (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  emoji text not null check (char_length(emoji) between 1 and 16),
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);
comment on table public.portal_comment_reactions is 'One emoji reaction per person per comment or reply.';
create index portal_comment_reactions_user_idx on public.portal_comment_reactions (user_id);

-- Authors may only edit the text; replies attach to the top-level comment of the same post.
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
    if new.pinned_at is distinct from old.pinned_at and not private.is_owner() then
      new.pinned_at := old.pinned_at;
    end if;
    if new.body is distinct from old.body then new.edited_at := now(); end if;
  elsif not private.is_owner() then
    new.pinned_at := null;
  end if;
  new.mentions := private.portal_people(new.mentions, null);
  new.tagged := private.portal_people(new.tagged, null);
  return new;
end;
$$;
create trigger portal_post_guard before insert or update on public.portal_posts
  for each row execute function private.portal_post_guard();

create or replace function private.portal_comment_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  parent public.portal_post_comments;
begin
  if tg_op = 'UPDATE' then
    new.author_id := old.author_id;
    new.post_id := old.post_id;
    new.parent_id := old.parent_id;
    new.created_at := old.created_at;
    new.attachments := old.attachments;
    if new.body is distinct from old.body then new.edited_at := now(); end if;
  elsif new.parent_id is not null then
    select * into parent from public.portal_post_comments where id = new.parent_id;
    if not found or parent.post_id <> new.post_id then
      raise exception 'invalid_parent' using errcode = '22023';
    end if;
    new.parent_id := coalesce(parent.parent_id, parent.id);
  end if;
  new.mentions := private.portal_people(new.mentions, null);
  return new;
end;
$$;
create trigger portal_comment_guard before insert or update on public.portal_post_comments
  for each row execute function private.portal_comment_guard();

alter table public.portal_posts enable row level security;
alter table public.portal_post_comments enable row level security;
alter table public.portal_post_reactions enable row level security;
alter table public.portal_comment_reactions enable row level security;

create policy "Members read posts" on public.portal_posts
  for select to authenticated using ((select private.is_staff()));
create policy "Members write own posts" on public.portal_posts
  for insert to authenticated
  with check ((select private.is_staff()) and author_id = (select auth.uid()) and edited_at is null);
create policy "Authors and pimpinan update posts" on public.portal_posts
  for update to authenticated
  using ((select private.is_staff()) and (author_id = (select auth.uid()) or (select private.is_owner())))
  with check ((select private.is_staff()) and (author_id = (select auth.uid()) or (select private.is_owner())));
create policy "Authors and pimpinan delete posts" on public.portal_posts
  for delete to authenticated
  using (author_id = (select auth.uid()) or (select private.is_owner()));

create policy "Members read comments" on public.portal_post_comments
  for select to authenticated using ((select private.is_staff()));
create policy "Members write own comments" on public.portal_post_comments
  for insert to authenticated
  with check ((select private.is_staff()) and author_id = (select auth.uid()) and edited_at is null);
create policy "Authors update comments" on public.portal_post_comments
  for update to authenticated
  using ((select private.is_staff()) and author_id = (select auth.uid()))
  with check ((select private.is_staff()) and author_id = (select auth.uid()));
create policy "Authors, post owners and pimpinan delete comments" on public.portal_post_comments
  for delete to authenticated
  using (
    author_id = (select auth.uid())
    or (select private.is_owner())
    or exists (select 1 from public.portal_posts p where p.id = post_id and p.author_id = (select auth.uid()))
  );

create policy "Members read post reactions" on public.portal_post_reactions
  for select to authenticated using ((select private.is_staff()));
create policy "Members react to posts" on public.portal_post_reactions
  for insert to authenticated with check ((select private.is_staff()) and user_id = (select auth.uid()));
create policy "Members change own post reaction" on public.portal_post_reactions
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check ((select private.is_staff()) and user_id = (select auth.uid()));
create policy "Members remove own post reaction" on public.portal_post_reactions
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "Members read comment reactions" on public.portal_comment_reactions
  for select to authenticated using ((select private.is_staff()));
create policy "Members react to comments" on public.portal_comment_reactions
  for insert to authenticated with check ((select private.is_staff()) and user_id = (select auth.uid()));
create policy "Members change own comment reaction" on public.portal_comment_reactions
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check ((select private.is_staff()) and user_id = (select auth.uid()));
create policy "Members remove own comment reaction" on public.portal_comment_reactions
  for delete to authenticated using (user_id = (select auth.uid()));

-- 3. Stories ---------------------------------------------------------------------------------------------------
create table public.portal_stories (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  media_path text check (char_length(media_path) <= 300),
  media_kind text check (media_kind in ('image', 'video')),
  caption text check (char_length(caption) <= 300),
  background smallint not null default 0 check (background between 0 and 7),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours',
  constraint portal_stories_media_check check (
    (media_path is null and media_kind is null and char_length(btrim(coalesce(caption, ''))) > 0)
    or (media_path is not null and media_kind is not null
        and starts_with(media_path, 'stories/' || author_id::text || '/') and media_path !~ '\.\.')
  )
);
comment on table public.portal_stories is
  'Stories visible for 24 hours: a photo / video, or a text card (caption + background preset).';
create index portal_stories_active_idx on public.portal_stories (expires_at desc, author_id);

create table public.portal_story_views (
  story_id uuid not null references public.portal_stories (id) on delete cascade,
  viewer_id uuid not null references public.profiles (id) on delete cascade,
  reaction text check (char_length(reaction) between 1 and 16),
  viewed_at timestamptz not null default now(),
  primary key (story_id, viewer_id)
);
comment on table public.portal_story_views is 'Who saw a story (the author sees the list) and their emoji reaction.';
create index portal_story_views_viewer_idx on public.portal_story_views (viewer_id);

alter table public.portal_stories enable row level security;
alter table public.portal_story_views enable row level security;

create policy "Members read live stories" on public.portal_stories
  for select to authenticated
  using ((select private.is_staff()) and (expires_at > now() or author_id = (select auth.uid())));
create policy "Members post own stories" on public.portal_stories
  for insert to authenticated
  with check ((select private.is_staff()) and author_id = (select auth.uid()) and expires_at <= now() + interval '25 hours');
create policy "Authors and pimpinan delete stories" on public.portal_stories
  for delete to authenticated
  using (author_id = (select auth.uid()) or (select private.is_owner()));

create policy "Viewers and authors read story views" on public.portal_story_views
  for select to authenticated
  using (
    viewer_id = (select auth.uid())
    or exists (select 1 from public.portal_stories s where s.id = story_id and s.author_id = (select auth.uid()))
  );
create policy "Members record own story views" on public.portal_story_views
  for insert to authenticated
  with check ((select private.is_staff()) and viewer_id = (select auth.uid()));
create policy "Members update own story views" on public.portal_story_views
  for update to authenticated
  using (viewer_id = (select auth.uid()))
  with check ((select private.is_staff()) and viewer_id = (select auth.uid()));

-- 4. Chat ------------------------------------------------------------------------------------------------------
create table public.portal_conversations (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('direct', 'group')),
  title text check (char_length(title) <= 80),
  direct_key text unique,
  created_by uuid references public.profiles (id) on delete set null,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint portal_conversations_shape_check check (
    (kind = 'direct' and direct_key is not null)
    or (kind = 'group' and direct_key is null and char_length(btrim(coalesce(title, ''))) between 1 and 80)
  )
);
comment on table public.portal_conversations is 'Chats: direct (two people, direct_key = sorted ids) or group (title).';
create index portal_conversations_last_idx on public.portal_conversations (last_message_at desc);
create trigger set_updated_at before update on public.portal_conversations
  for each row execute function public.set_updated_at();

create table public.portal_conversation_members (
  conversation_id uuid not null references public.portal_conversations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('admin', 'member')),
  last_read_at timestamptz not null default now(),
  joined_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
comment on table public.portal_conversation_members is
  'Chat members. last_read_at drives unread counts and read receipts ("Dibaca").';
create index portal_conversation_members_user_idx on public.portal_conversation_members (user_id);

create table public.portal_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.portal_conversations (id) on delete cascade,
  sender_id uuid references public.profiles (id) on delete set null,
  kind text not null default 'text' check (kind in ('text', 'system')),
  body text not null default '' check (char_length(body) <= 4000),
  attachments jsonb not null default '[]'::jsonb,
  mentions uuid[] not null default '{}' check (cardinality(mentions) <= 50),
  reply_to_id uuid references public.portal_messages (id) on delete set null,
  story_id uuid references public.portal_stories (id) on delete set null,
  edited_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  constraint portal_messages_attachments_check check (
    private.portal_valid_attachments(attachments, 'chat/' || conversation_id::text || '/', 10)
  ),
  constraint portal_messages_not_empty check (
    deleted_at is not null or char_length(btrim(body)) > 0 or jsonb_array_length(attachments) > 0
  )
);
comment on table public.portal_messages is
  'Chat messages: reply_to_id = reply to a specific message, story_id = reply to a story, deleted_at = "Pesan dihapus".';
create index portal_messages_conversation_idx on public.portal_messages (conversation_id, created_at desc);
create index portal_messages_sender_idx on public.portal_messages (sender_id);
create index portal_messages_reply_idx on public.portal_messages (reply_to_id);
create index portal_messages_story_idx on public.portal_messages (story_id);

create table public.portal_message_reactions (
  message_id uuid not null references public.portal_messages (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  emoji text not null check (char_length(emoji) between 1 and 16),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);
comment on table public.portal_message_reactions is 'One emoji reaction per person per chat message.';
create index portal_message_reactions_user_idx on public.portal_message_reactions (user_id);

create or replace function private.is_conversation_member(p_conversation uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_staff() and exists (
    select 1 from public.portal_conversation_members
    where conversation_id = p_conversation and user_id = (select auth.uid())
  );
$$;
revoke execute on function private.is_conversation_member(uuid) from public, anon;
grant execute on function private.is_conversation_member(uuid) to authenticated;

-- New messages: chat members only in mentions, reply target in the same chat; edits only change the text;
-- deleting clears the content.
create or replace function private.portal_message_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.reply_to_id is not null and not exists (
      select 1 from public.portal_messages m where m.id = new.reply_to_id and m.conversation_id = new.conversation_id
    ) then
      raise exception 'invalid_reply' using errcode = '22023';
    end if;
    new.mentions := coalesce((
      select array_agg(distinct x) from unnest(new.mentions) x
      where x is distinct from new.sender_id and exists (
        select 1 from public.portal_conversation_members cm where cm.conversation_id = new.conversation_id and cm.user_id = x
      )
    ), '{}'::uuid[]);
    return new;
  end if;
  if new.conversation_id <> old.conversation_id or new.kind <> old.kind or new.created_at <> old.created_at
     or (new.sender_id is distinct from old.sender_id and new.sender_id is not null)
     or (new.reply_to_id is distinct from old.reply_to_id and new.reply_to_id is not null)
     or (new.story_id is distinct from old.story_id and new.story_id is not null) then
    raise exception 'immutable' using errcode = '22023';
  end if;
  if old.deleted_at is not null then
    new.deleted_at := old.deleted_at;
    new.body := '';
    new.attachments := '[]'::jsonb;
    return new;
  end if;
  if new.deleted_at is not null then
    new.deleted_at := now();
    new.body := '';
    new.attachments := '[]'::jsonb;
    new.mentions := '{}';
  else
    new.attachments := old.attachments;
    new.mentions := old.mentions;
    if new.body is distinct from old.body then new.edited_at := now(); end if;
  end if;
  return new;
end;
$$;
create trigger portal_message_guard before insert or update on public.portal_messages
  for each row execute function private.portal_message_guard();

-- After a message: bump the chat and mark it read for the sender.
create or replace function private.portal_message_after()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.portal_conversations set last_message_at = new.created_at where id = new.conversation_id;
  if new.sender_id is not null then
    update public.portal_conversation_members set last_read_at = greatest(last_read_at, new.created_at)
      where conversation_id = new.conversation_id and user_id = new.sender_id;
  end if;
  return null;
end;
$$;
create trigger portal_message_after after insert on public.portal_messages
  for each row execute function private.portal_message_after();

alter table public.portal_conversations enable row level security;
alter table public.portal_conversation_members enable row level security;
alter table public.portal_messages enable row level security;
alter table public.portal_message_reactions enable row level security;

create policy "Members read their chats" on public.portal_conversations
  for select to authenticated using ((select private.is_conversation_member(id)));
create policy "Chat members read members" on public.portal_conversation_members
  for select to authenticated using ((select private.is_conversation_member(conversation_id)));
create policy "Chat members read messages" on public.portal_messages
  for select to authenticated using ((select private.is_conversation_member(conversation_id)));
create policy "Chat members send messages" on public.portal_messages
  for insert to authenticated
  with check (
    (select private.is_conversation_member(conversation_id))
    and sender_id = (select auth.uid()) and kind = 'text' and edited_at is null and deleted_at is null
  );
create policy "Senders edit or delete own messages" on public.portal_messages
  for update to authenticated
  using (sender_id = (select auth.uid()) and (select private.is_conversation_member(conversation_id)))
  with check (sender_id = (select auth.uid()));
create policy "Chat members read reactions" on public.portal_message_reactions
  for select to authenticated
  using (exists (
    select 1 from public.portal_messages m
    where m.id = message_id and (select private.is_conversation_member(m.conversation_id))
  ));
create policy "Chat members react" on public.portal_message_reactions
  for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (
    select 1 from public.portal_messages m
    where m.id = message_id and m.deleted_at is null and (select private.is_conversation_member(m.conversation_id))
  ));
create policy "Chat members change own reaction" on public.portal_message_reactions
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "Chat members remove own reaction" on public.portal_message_reactions
  for delete to authenticated using (user_id = (select auth.uid()));

-- Chat RPCs ----------------------------------------------------------------------------------------------------
create or replace function public.portal_open_direct(p_other uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  key text;
  conv uuid;
begin
  if not private.is_staff() or p_other is null or p_other = me
     or not exists (select 1 from public.profiles where id = p_other and is_active) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  key := least(me::text, p_other::text) || ':' || greatest(me::text, p_other::text);
  insert into public.portal_conversations (kind, direct_key, created_by) values ('direct', key, me)
    on conflict (direct_key) do nothing;
  select id into conv from public.portal_conversations where direct_key = key;
  insert into public.portal_conversation_members (conversation_id, user_id, last_read_at)
    values (conv, me, now()), (conv, p_other, now())
    on conflict do nothing;
  return conv;
end;
$$;

create or replace function private.portal_system_message(p_conversation uuid, p_body text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.portal_messages (conversation_id, sender_id, kind, body)
  values (p_conversation, null, 'system', left(p_body, 4000));
$$;
revoke execute on function private.portal_system_message(uuid, text) from public, anon, authenticated;

create or replace function private.portal_name(p_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(nullif(btrim(full_name), ''), username, email, 'Seseorang') from public.profiles where id = p_id;
$$;
revoke execute on function private.portal_name(uuid) from public, anon, authenticated;

create or replace function public.portal_create_group(p_title text, p_members uuid[])
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  conv uuid;
  people uuid[] := private.portal_people(p_members, auth.uid());
begin
  if not private.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_title, ''))) not between 1 and 80 then
    raise exception 'invalid_title' using errcode = '22023';
  end if;
  if cardinality(people) < 1 then raise exception 'no_members' using errcode = '22023'; end if;
  insert into public.portal_conversations (kind, title, created_by) values ('group', btrim(p_title), me)
    returning id into conv;
  insert into public.portal_conversation_members (conversation_id, user_id, role) values (conv, me, 'admin');
  insert into public.portal_conversation_members (conversation_id, user_id)
    select conv, x from unnest(people) x;
  perform private.portal_system_message(conv, private.portal_name(me) || ' membuat grup "' || btrim(p_title) || '"');
  return conv;
end;
$$;

create or replace function public.portal_rename_group(p_conversation uuid, p_title text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.portal_conversation_members m join public.portal_conversations c on c.id = m.conversation_id
    where m.conversation_id = p_conversation and m.user_id = auth.uid() and m.role = 'admin' and c.kind = 'group'
  ) or not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_title, ''))) not between 1 and 80 then
    raise exception 'invalid_title' using errcode = '22023';
  end if;
  update public.portal_conversations set title = btrim(p_title) where id = p_conversation;
  perform private.portal_system_message(p_conversation, private.portal_name(auth.uid()) || ' mengganti nama grup menjadi "' || btrim(p_title) || '"');
end;
$$;

create or replace function public.portal_add_group_members(p_conversation uuid, p_members uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  added uuid[];
begin
  if not private.is_staff() or not exists (
    select 1 from public.portal_conversation_members m join public.portal_conversations c on c.id = m.conversation_id
    where m.conversation_id = p_conversation and m.user_id = auth.uid() and m.role = 'admin' and c.kind = 'group'
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  with ins as (
    insert into public.portal_conversation_members (conversation_id, user_id)
      select p_conversation, x from unnest(private.portal_people(p_members, auth.uid())) x
      on conflict do nothing
      returning user_id
  )
  select array_agg(user_id) into added from ins;
  if added is not null then
    perform private.portal_system_message(p_conversation,
      private.portal_name(auth.uid()) || ' menambahkan ' ||
      (select string_agg(private.portal_name(x), ', ') from unnest(added) x));
  end if;
end;
$$;

-- Admin removes someone, or anyone leaves (p_user = self). The last admin leaving promotes the longest member.
create or replace function public.portal_remove_group_member(p_conversation uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  is_admin boolean;
begin
  select m.role = 'admin' into is_admin
  from public.portal_conversation_members m join public.portal_conversations c on c.id = m.conversation_id
  where m.conversation_id = p_conversation and m.user_id = me and c.kind = 'group';
  if is_admin is null or (p_user <> me and not is_admin) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  delete from public.portal_conversation_members where conversation_id = p_conversation and user_id = p_user;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not exists (select 1 from public.portal_conversation_members where conversation_id = p_conversation) then
    delete from public.portal_conversations where id = p_conversation;
    return;
  end if;
  if not exists (select 1 from public.portal_conversation_members where conversation_id = p_conversation and role = 'admin') then
    update public.portal_conversation_members set role = 'admin'
      where conversation_id = p_conversation
        and user_id = (select user_id from public.portal_conversation_members where conversation_id = p_conversation
                       order by joined_at limit 1);
  end if;
  perform private.portal_system_message(p_conversation, case
    when p_user = me then private.portal_name(me) || ' keluar dari grup'
    else private.portal_name(me) || ' mengeluarkan ' || private.portal_name(p_user)
  end);
end;
$$;

create or replace function public.portal_set_group_admin(p_conversation uuid, p_user uuid, p_admin boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_staff() or not exists (
    select 1 from public.portal_conversation_members m join public.portal_conversations c on c.id = m.conversation_id
    where m.conversation_id = p_conversation and m.user_id = auth.uid() and m.role = 'admin' and c.kind = 'group'
  ) or p_user = auth.uid() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.portal_conversation_members set role = case when p_admin then 'admin' else 'member' end
    where conversation_id = p_conversation and user_id = p_user;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
end;
$$;

create or replace function public.portal_mark_read(p_conversation uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.portal_conversation_members set last_read_at = now()
  where conversation_id = p_conversation and user_id = (select auth.uid()) and (select private.is_staff());
$$;

-- Chat list with the last message and unread count (RLS applies).
create or replace function public.portal_conversation_list()
returns table (
  id uuid,
  kind text,
  title text,
  last_message_at timestamptz,
  other_user_id uuid,
  member_count integer,
  unread_count integer,
  last_body text,
  last_kind text,
  last_sender_id uuid,
  last_attachment_kind text,
  last_deleted boolean
)
language sql
stable
set search_path = ''
as $$
  select c.id, c.kind, c.title, c.last_message_at,
    case when c.kind = 'direct' then (
      select m2.user_id from public.portal_conversation_members m2
      where m2.conversation_id = c.id and m2.user_id <> (select auth.uid()) limit 1
    ) end,
    (select count(*)::integer from public.portal_conversation_members m3 where m3.conversation_id = c.id),
    (select count(*)::integer from public.portal_messages x
     where x.conversation_id = c.id and x.created_at > me.last_read_at and x.kind = 'text'
       and x.sender_id is distinct from (select auth.uid()) and x.deleted_at is null),
    lm.body, lm.kind, lm.sender_id, lm.attachments -> 0 ->> 'kind', lm.deleted_at is not null
  from public.portal_conversations c
  join public.portal_conversation_members me on me.conversation_id = c.id and me.user_id = (select auth.uid())
  left join lateral (
    select x.body, x.kind, x.sender_id, x.attachments, x.deleted_at from public.portal_messages x
    where x.conversation_id = c.id order by x.created_at desc limit 1
  ) lm on true
  order by c.last_message_at desc;
$$;

