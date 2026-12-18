-- Chat "Batal kirim" (unsend).
--
-- Unsending deletes the message row for everyone: no placeholder, no list preview, no reactions, no mention
-- notifications (all cascade), replies lose their quote (reply_to_id set null). Realtime sends the DELETE (primary key
-- only) to every subscriber, so open chats and chat lists drop it at once.
--
-- One exception, by the owner's rule: when the founder is a member of the conversation and someone else unsends,
-- a copy is kept in portal_unsent_messages, readable by the founder only. The founder's own unsend is a normal one.
-- Attachments of a kept message stay in Storage (the founder can still open them); otherwise the client removes them.

create table public.portal_unsent_messages (
  id uuid primary key,
  conversation_id uuid not null references public.portal_conversations (id) on delete cascade,
  sender_id uuid references public.profiles (id) on delete set null,
  body text not null default '',
  attachments jsonb not null default '[]'::jsonb,
  reply_to_id uuid,
  story_id uuid,
  edited_at timestamptz,
  created_at timestamptz not null,
  unsent_at timestamptz not null default now()
);

comment on table public.portal_unsent_messages is
  'Chat messages unsent by their sender in a conversation the founder belongs to. Readable by the founder only; written only by portal_unsend_message().';

create index portal_unsent_messages_conversation_idx on public.portal_unsent_messages (conversation_id, created_at);
create index portal_unsent_messages_sender_idx on public.portal_unsent_messages (sender_id);

alter table public.portal_unsent_messages enable row level security;

create policy "Founder reads unsent messages" on public.portal_unsent_messages
  for select to authenticated
  using ((select private.is_founder()) and (select private.is_conversation_member(conversation_id)));

alter publication supabase_realtime add table public.portal_unsent_messages;

create or replace function public.portal_unsend_message(p_message uuid)
returns boolean
language plpgsql
security definer
set search_path to ''
as $$
declare
  m public.portal_messages;
  v_founder uuid;
  v_kept boolean := false;
begin
  select * into m from public.portal_messages where id = p_message;
  if m.id is null or m.sender_id is distinct from (select auth.uid()) or m.kind <> 'text'
     or not (select private.is_conversation_member(m.conversation_id)) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  select p.id into v_founder from public.profiles p where p.rank = 'founder' and p.is_active limit 1;
  if v_founder is not null and v_founder <> m.sender_id and exists (
    select 1 from public.portal_conversation_members cm where cm.conversation_id = m.conversation_id and cm.user_id = v_founder
  ) and m.deleted_at is null then
    insert into public.portal_unsent_messages (id, conversation_id, sender_id, body, attachments, reply_to_id, story_id, edited_at, created_at)
      values (m.id, m.conversation_id, m.sender_id, m.body, m.attachments, m.reply_to_id, m.story_id, m.edited_at, m.created_at)
      on conflict (id) do nothing;
    v_kept := true;
  end if;

  delete from public.portal_messages where id = m.id;

  -- The chat list is ordered by the latest message that is still there.
  update public.portal_conversations c set last_message_at = coalesce(
    (select max(x.created_at) from public.portal_messages x where x.conversation_id = c.id), c.created_at)
  where c.id = m.conversation_id;

  return v_kept;
end;
$$;

comment on function public.portal_unsend_message(uuid) is
  'Unsend own chat message: deleted for everyone; a copy is kept for the founder when they are in the chat and are not the sender. Returns true when the copy was kept (keep the files).';

revoke all on function public.portal_unsend_message(uuid) from public, anon;
grant execute on function public.portal_unsend_message(uuid) to authenticated;
