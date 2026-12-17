"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { COMMENT_SELECT, type FeedComment, type FeedPost, type Reaction } from "@/lib/portal/feed-shared";
import { channelTopic } from "@/lib/portal/shared";
import { TimeAgo } from "../time";
import { Avatar } from "../avatar";
import { EmojiButton, isEmojiOnly } from "../emoji";
import { GifButton } from "../gif-picker";
import { IClip, ISend, IX } from "../icons";
import { AttachmentGallery, PendingTile, parseAttachments, removeMedia } from "../media";
import { extractMentions, mentionHandle, MentionInput, RichBody, type MentionInputHandle } from "../mention-input";
import { usePortal } from "../portal-context";
import { ReactButton, ReactionsDialog, groupReactions } from "../reactions";
import { useUploads } from "../use-uploads";
import { useCommentTyping } from "./feed-live";

type ReplyTarget = { parentId: string; name: string; handle: string | null };

function CommentComposer({
  postId,
  replyTo,
  onCancelReply,
  onSent,
  autoFocus,
  inputRef,
  onTyping,
  onStopTyping,
}: {
  postId: string;
  replyTo: ReplyTarget | null;
  onCancelReply: () => void;
  onSent: (c: FeedComment) => void;
  autoFocus?: boolean;
  inputRef: RefObject<MentionInputHandle | null>;
  onTyping: () => void;
  onStopTyping: () => void;
}) {
  const { me, supabase, people } = usePortal();
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const uploads = useUploads(`feed/${me.id}/`, 4);
  const file = useRef<HTMLInputElement>(null);
  const canSend = (body.trim() || uploads.attachments.length) && !uploads.uploading && !sending;

  const send = async () => {
    if (!canSend) return;
    setSending(true);
    setError(null);
    onStopTyping();
    const { data, error: err } = await supabase
      .from("portal_post_comments")
      .insert({
        post_id: postId,
        parent_id: replyTo?.parentId ?? null,
        author_id: me.id,
        body: body.trim(),
        attachments: uploads.attachments,
        mentions: extractMentions(body, people),
      })
      .select(COMMENT_SELECT)
      .single();
    setSending(false);
    if (err || !data) {
      setError("Komentar gagal dikirim.");
      return;
    }
    uploads.reset();
    setBody("");
    onCancelReply();
    onSent({ ...(data as FeedComment), reactions: [] });
  };

  return (
    <div className="flex items-start gap-2.5">
      <Avatar person={me} size="sm" className="mt-1" />
      <div className="min-w-0 flex-1">
        {replyTo && (
          <p className="mb-1 flex items-center gap-1.5 px-2 text-xs text-silver-600">
            Membalas <strong className="text-ink-900">{replyTo.name}</strong>
            <button type="button" onClick={onCancelReply} className="rounded-full p-0.5 hover:bg-silver-100" aria-label="Batal membalas">
              <IX className="h-3.5 w-3.5" />
            </button>
          </p>
        )}
        <div className="rounded-[20px] bg-silver-100 px-3 py-1.5 transition focus-within:bg-white focus-within:ring-2 focus-within:ring-brand-200">
          {uploads.items.length > 0 && (
            <div className="flex gap-2 overflow-x-auto py-1.5">
              {uploads.items.map((u) => (
                <PendingTile
                  key={u.id}
                  file={u}
                  preview={u.preview}
                  busy={u.status === "uploading"}
                  error={u.error}
                  onRemove={() => uploads.remove(u.id)}
                />
              ))}
            </div>
          )}
          <div className="flex items-end gap-1">
            <MentionInput
              ref={inputRef}
              value={body}
              onChange={(v) => {
                setBody(v);
                if (v.trim()) onTyping();
                else onStopTyping();
              }}
              placeholder={replyTo ? "Tulis balasan…" : "Tulis komentar…"}
              maxLength={2000}
              maxHeight={160}
              onEnter={send}
              onPasteFiles={(f) => uploads.add(f)}
              autoFocus={autoFocus}
              className="py-1.5 text-sm"
            />
            <EmojiButton onPick={(e) => inputRef.current?.insert(e)} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-silver-600 hover:bg-silver-200 hover:text-ink-900" />
            <GifButton
              onPick={uploads.addReady}
              onUpload={(f) => uploads.add([f], "gif")}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-silver-600 hover:bg-silver-200 hover:text-ink-900"
            />
            <button
              type="button"
              onClick={() => file.current?.click()}
              aria-label="Lampirkan foto atau dokumen"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-silver-600 hover:bg-silver-200 hover:text-ink-900"
            >
              <IClip className="h-[18px] w-[18px]" />
            </button>
            <button
              type="button"
              onClick={send}
              disabled={!canSend}
              aria-label="Kirim"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-brand-600 transition hover:bg-brand-50 disabled:text-silver-400"
            >
              <ISend className="h-[18px] w-[18px]" />
            </button>
          </div>
        </div>
        {(error || uploads.notice) && <p className="mt-1 px-2 text-xs text-red-600">{error ?? uploads.notice}</p>}
        <input
          ref={file}
          type="file"
          multiple
          accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip"
          className="hidden"
          onChange={(e) => {
            if (e.target.files) uploads.add(e.target.files);
            e.target.value = "";
          }}
        />
      </div>
    </div>
  );
}

function CommentItem({
  comment,
  canDelete,
  onReply,
  onChange,
  onDelete,
  small = false,
}: {
  comment: FeedComment;
  canDelete: boolean;
  onReply: () => void;
  onChange: (c: FeedComment) => void;
  onDelete: () => void;
  small?: boolean;
}) {
  const { me, person, supabase, people } = usePortal();
  const author = person(comment.author_id);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(comment.body);
  const [showReactions, setShowReactions] = useState(false);
  const mine = comment.reactions.find((r) => r.user_id === me.id)?.emoji ?? null;
  const groups = groupReactions(comment.reactions);
  const attachments = parseAttachments(comment.attachments);
  const bigEmoji = attachments.length === 0 && isEmojiOnly(comment.body);

  const react = async (emoji: string | null) => {
    const others = comment.reactions.filter((r) => r.user_id !== me.id);
    onChange({ ...comment, reactions: emoji ? [...others, { user_id: me.id, emoji }] : others });
    if (emoji) {
      await supabase
        .from("portal_comment_reactions")
        .upsert({ comment_id: comment.id, user_id: me.id, emoji }, { onConflict: "comment_id,user_id" });
    } else {
      await supabase.from("portal_comment_reactions").delete().eq("comment_id", comment.id).eq("user_id", me.id);
    }
  };

  const save = async () => {
    const body = draft.trim();
    if (!body && attachments.length === 0) return;
    const { error } = await supabase
      .from("portal_post_comments")
      .update({ body, mentions: extractMentions(body, people) })
      .eq("id", comment.id);
    if (!error) {
      onChange({ ...comment, body, edited_at: new Date().toISOString() });
      setEditing(false);
    }
  };

  return (
    <div className="group flex items-start gap-2.5">
      <Link href={`/admin/people/${comment.author_id}`} className="mt-0.5 shrink-0">
        <Avatar person={author} size={small ? "xs" : "sm"} className={small ? "mt-1" : ""} />
      </Link>
      <div className="min-w-0 flex-1">
        {editing ? (
          <div className="rounded-[18px] bg-white p-2 ring-2 ring-brand-200">
            <MentionInput value={draft} onChange={setDraft} maxLength={2000} onEnter={save} autoFocus className="px-1 text-sm" />
            <div className="mt-1 flex justify-end gap-2 text-xs">
              <button type="button" onClick={() => setEditing(false)} className="rounded-full px-3 py-1 font-semibold text-silver-600 hover:bg-silver-100">
                Batal
              </button>
              <button type="button" onClick={save} className="rounded-full bg-ink-900 px-3 py-1 font-semibold text-white">
                Simpan
              </button>
            </div>
          </div>
        ) : (
          <div className="relative inline-block max-w-full">
            {(comment.body || !bigEmoji) && (
              <div className={bigEmoji ? "px-1" : "rounded-[18px] bg-silver-100 px-3.5 py-2"}>
                <Link href={`/admin/people/${comment.author_id}`} className="text-[13px] font-semibold text-ink-900 hover:underline">
                  {author?.name ?? "Akun dihapus"}
                </Link>
                {author?.position && <span className="ml-1.5 text-[11px] text-silver-500">{author.position}</span>}
                {comment.body && <RichBody text={comment.body} tags className={bigEmoji ? "text-4xl leading-tight" : "text-sm text-ink-800"} clamp={500} />}
              </div>
            )}
            {groups.length > 0 && (
              <button
                type="button"
                onClick={() => setShowReactions(true)}
                className="absolute -right-2 -bottom-2.5 inline-flex items-center gap-0.5 rounded-full bg-white px-1.5 py-0.5 text-xs text-silver-600 shadow ring-1 ring-silver-200"
              >
                {groups.slice(0, 3).map(([e]) => (
                  <span key={e}>{e}</span>
                ))}
                {comment.reactions.length > 1 && <span className="ml-0.5">{comment.reactions.length}</span>}
              </button>
            )}
          </div>
        )}
        {attachments.length > 0 && (
          <div className="mt-1.5 max-w-sm">
            <AttachmentGallery items={attachments} compact />
          </div>
        )}
        {!editing && (
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 px-2 text-xs text-silver-500">
            <TimeAgo value={comment.created_at} />
            <ReactButton mine={mine} onReact={react} compact />
            <button type="button" onClick={onReply} className="font-semibold text-silver-600 hover:text-ink-900">
              Balas
            </button>
            {comment.edited_at && <span>Diedit</span>}
            {comment.author_id === me.id && (
              <button
                type="button"
                onClick={() => {
                  setDraft(comment.body);
                  setEditing(true);
                }}
                className="font-semibold opacity-0 transition group-hover:opacity-100 hover:text-ink-900 focus:opacity-100"
              >
                Edit
              </button>
            )}
            {canDelete && (
              <button
                type="button"
                onClick={onDelete}
                className="font-semibold text-red-500 opacity-0 transition group-hover:opacity-100 hover:text-red-700 focus:opacity-100"
              >
                Hapus
              </button>
            )}
          </div>
        )}
      </div>
      <ReactionsDialog open={showReactions} onClose={() => setShowReactions(false)} reactions={comment.reactions} />
    </div>
  );
}

function TypingLine({ ids }: { ids: string[] }) {
  const { person } = usePortal();
  const names = ids.map((id) => person(id)?.name.split(" ")[0] ?? "Seseorang");
  const label = names.length > 2 ? `${names.slice(0, 2).join(", ")} dan ${names.length - 2} lainnya` : names.join(" dan ");
  return (
    <p className="flex items-center gap-2 pl-1 text-xs text-silver-600" aria-live="polite">
      <span className="flex -space-x-1.5">
        {ids.slice(0, 3).map((id) => (
          <Avatar key={id} person={person(id)} size="xs" className="ring-2 ring-white" />
        ))}
      </span>
      <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 shadow-sm ring-1 ring-silver-200">
        <span className="typing-dot h-1.5 w-1.5 rounded-full bg-brand-500" />
        <span className="typing-dot h-1.5 w-1.5 rounded-full bg-brand-500" />
        <span className="typing-dot h-1.5 w-1.5 rounded-full bg-brand-500" />
      </span>
      <span>
        <strong className="font-semibold text-ink-900">{label}</strong> sedang menulis komentar…
      </span>
    </p>
  );
}

/** Comment thread of a post: top-level comments with one level of replies, live for everyone. */
export function Comments({
  post,
  onCount,
  autoFocus = false,
}: {
  post: FeedPost;
  onCount: (n: number) => void;
  autoFocus?: boolean;
}) {
  const { me, supabase, person } = usePortal();
  const [comments, setComments] = useState<FeedComment[] | null>(null);
  const [replyTo, setReplyTo] = useState<ReplyTarget | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [showAll, setShowAll] = useState(false);
  const input = useRef<MentionInputHandle>(null);
  // The post re-renders on every reaction: keep the latest callback without reloading the comments.
  const countRef = useRef(onCount);
  useEffect(() => {
    countRef.current = onCount;
  });
  useEffect(() => {
    if (comments) countRef.current(comments.length);
  }, [comments]);
  const typing = useCommentTyping(post.id);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("portal_post_comments")
      .select(COMMENT_SELECT)
      .eq("post_id", post.id)
      .order("created_at", { ascending: true });
    const list = ((data ?? []) as FeedComment[]).map((c) => ({ ...c, reactions: c.reactions ?? [] }));
    setComments(list);
  }, [supabase, post.id]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (!cancelled) await load();
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  // Live: comments, edits, deletions and comment reactions from everyone.
  useEffect(() => {
    const patchComment = (id: string | undefined, fn: (c: FeedComment) => FeedComment) => {
      if (!id) return;
      setComments((list) => (list && list.some((c) => c.id === id) ? list.map((c) => (c.id === id ? fn(c) : c)) : list));
    };
    const channel = supabase
      .channel(channelTopic(`comments-${post.id}`))
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "portal_post_comments", filter: `post_id=eq.${post.id}` }, (payload) => {
        const row = payload.new as FeedComment;
        setComments((list) => (!list || list.some((c) => c.id === row.id) ? list : [...list, { ...row, reactions: [] }]));
        if (row.parent_id) setExpanded((s) => new Set(s).add(row.parent_id!));
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "portal_post_comments", filter: `post_id=eq.${post.id}` }, (payload) => {
        const row = payload.new as FeedComment;
        patchComment(row.id, (c) => ({ ...c, body: row.body, mentions: row.mentions, edited_at: row.edited_at }));
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "portal_post_comments" }, (payload) => {
        const id = (payload.old as { id?: string }).id;
        if (!id) return;
        setComments((list) => (list && list.some((c) => c.id === id) ? list.filter((c) => c.id !== id && c.parent_id !== id) : list));
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "portal_comment_reactions" }, (payload) => {
        if (payload.eventType === "DELETE") {
          const old = payload.old as { comment_id?: string; user_id?: string };
          patchComment(old.comment_id, (c) => ({ ...c, reactions: c.reactions.filter((r) => r.user_id !== old.user_id) }));
          return;
        }
        const row = payload.new as Reaction & { comment_id: string };
        patchComment(row.comment_id, (c) => ({
          ...c,
          reactions: [...c.reactions.filter((r) => r.user_id !== row.user_id), { user_id: row.user_id, emoji: row.emoji }],
        }));
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, post.id]);

  const { top, replies } = useMemo(() => {
    const top: FeedComment[] = [];
    const replies = new Map<string, FeedComment[]>();
    for (const c of comments ?? []) {
      if (c.parent_id) replies.set(c.parent_id, [...(replies.get(c.parent_id) ?? []), c]);
      else top.push(c);
    }
    return { top, replies };
  }, [comments]);

  const update = (c: FeedComment) => setComments((list) => (list ?? []).map((x) => (x.id === c.id ? c : x)));
  const remove = async (c: FeedComment) => {
    if (!confirm("Hapus komentar ini?")) return;
    const { error } = await supabase.from("portal_post_comments").delete().eq("id", c.id);
    if (error) return;
    void removeMedia(supabase, parseAttachments(c.attachments));
    setComments((list) => (list ?? []).filter((x) => x.id !== c.id && x.parent_id !== c.id));
  };
  const canDelete = (c: FeedComment) => c.author_id === me.id || post.author_id === me.id || me.isOwner;
  const reply = (c: FeedComment) => {
    const author = person(c.author_id);
    const handle = author && author.id !== me.id ? mentionHandle(author) : null;
    setReplyTo({ parentId: c.parent_id ?? c.id, name: author?.name ?? "komentar", handle });
    setExpanded((s) => new Set(s).add(c.parent_id ?? c.id));
    if (handle) input.current?.insert(`@${handle} `);
    else input.current?.focus();
  };

  if (comments === null) {
    return (
      <div className="space-y-3 py-2">
        {[0, 1].map((i) => (
          <div key={i} className="flex gap-2.5">
            <span className="h-8 w-8 animate-pulse rounded-full bg-silver-200" />
            <span className="h-12 flex-1 animate-pulse rounded-2xl bg-silver-100" />
          </div>
        ))}
      </div>
    );
  }

  const hidden = !showAll && top.length > 4 ? top.length - 3 : 0;
  const visible = hidden ? top.slice(-3) : top;

  return (
    <div className="space-y-4">
      {hidden > 0 && (
        <button type="button" onClick={() => setShowAll(true)} className="text-sm font-semibold text-silver-600 hover:text-ink-900">
          Lihat {hidden} komentar sebelumnya
        </button>
      )}
      {visible.map((c) => {
        const rs = replies.get(c.id) ?? [];
        const open = expanded.has(c.id) || rs.length <= 2;
        return (
          <div key={c.id} className="space-y-3">
            <CommentItem comment={c} canDelete={canDelete(c)} onReply={() => reply(c)} onChange={update} onDelete={() => remove(c)} />
            {rs.length > 0 && (
              <div className="ml-10 space-y-3 border-l-2 border-silver-100 pl-3">
                {open ? (
                  rs.map((r) => (
                    <CommentItem
                      key={r.id}
                      comment={r}
                      small
                      canDelete={canDelete(r)}
                      onReply={() => reply(r)}
                      onChange={update}
                      onDelete={() => remove(r)}
                    />
                  ))
                ) : (
                  <button
                    type="button"
                    onClick={() => setExpanded((s) => new Set(s).add(c.id))}
                    className="text-xs font-semibold text-silver-600 hover:text-ink-900"
                  >
                    ↳ Lihat {rs.length} balasan
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
      {typing.typers.length > 0 && <TypingLine ids={typing.typers} />}
      <CommentComposer
        postId={post.id}
        replyTo={replyTo}
        onCancelReply={() => setReplyTo(null)}
        inputRef={input}
        autoFocus={autoFocus}
        onTyping={typing.notify}
        onStopTyping={typing.stop}
        onSent={(c) => {
          setComments((list) => (list?.some((x) => x.id === c.id) ? list : [...(list ?? []), c]));
          if (c.parent_id) setExpanded((s) => new Set(s).add(c.parent_id!));
        }}
      />
    </div>
  );
}
