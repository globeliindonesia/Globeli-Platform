"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import type { FeedPost } from "@/lib/portal/feed-shared";
import { KUDOS_BADGES, kudosOf, POST_BACKGROUNDS } from "@/lib/portal/social";
import { Avatar, PersonName } from "../avatar";
import { isEmojiOnly } from "../emoji";
import { IAward, IBookmark, IChat, ICopy, ICrown, IMore, IPen, IPin, IPoll, ITag, ITrash } from "../icons";
import { AttachmentGallery, parseAttachments, removeMedia } from "../media";
import { extractMentions, MentionInput, RichBody } from "../mention-input";
import { Modal } from "../modal";
import { Popover } from "../popover";
import { usePortal } from "../portal-context";
import { ReactButton, ReactionSummary } from "../reactions";
import { TimeAgo } from "../time";
import { Comments } from "./comments";
import { queueSeen } from "./feed-live";
import { AnnouncementRibbon, KudosBanner, PollBlock, SeenBy } from "./post-parts";

/** A reaction someone else just added, floating up over the post. */
export type Floater = { id: string; emoji: string };

function TaggedLine({ ids }: { ids: string[] }) {
  const { person } = usePortal();
  const [open, setOpen] = useState(false);
  const people = ids.map((id) => person(id)).filter(Boolean);
  if (people.length === 0) return null;
  const first = people[0]!;
  return (
    <>
      <span className="text-silver-600"> bersama </span>
      <Link href={`/admin/people/${first.id}`} className="font-semibold text-ink-900 hover:underline">
        {first.name}
      </Link>
      {people.length > 1 && (
        <>
          <span className="text-silver-600"> dan </span>
          <button type="button" onClick={() => setOpen(true)} className="font-semibold text-ink-900 hover:underline">
            {people.length - 1} lainnya
          </button>
        </>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="Ditandai" size="sm">
        <ul className="divide-y divide-silver-100 px-4">
          {people.map((p) => (
            <li key={p!.id} className="py-3">
              <PersonName person={p} size="sm" />
            </li>
          ))}
        </ul>
      </Modal>
    </>
  );
}

function PostMenu({
  post,
  onEdit,
  onDelete,
  onPin,
  onSave,
}: {
  post: FeedPost;
  onEdit: () => void;
  onDelete: () => void;
  onPin: () => void;
  onSave: () => void;
}) {
  const { me } = usePortal();
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const mine = post.author_id === me.id;
  const item = "flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-ink-800 hover:bg-silver-100";
  return (
    <>
      <button
        ref={ref}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Menu postingan"
        className="flex h-9 w-9 items-center justify-center rounded-full text-silver-500 transition hover:bg-silver-100 hover:text-ink-900"
      >
        <IMore className="h-5 w-5" />
      </button>
      <Popover anchor={ref} open={open} onClose={() => setOpen(false)} align="end" prefer="bottom" className="w-56 p-1.5">
        {me.isOwner && (
          <button
            type="button"
            className={item}
            onClick={() => {
              setOpen(false);
              onPin();
            }}
          >
            <IPin className="h-4 w-4" />
            {post.pinned_at ? "Lepas sematan" : "Sematkan di atas"}
          </button>
        )}
        <button
          type="button"
          className={item}
          onClick={() => {
            setOpen(false);
            onSave();
          }}
        >
          <IBookmark className={`h-4 w-4 ${post.saved ? "fill-current text-brand-600" : ""}`} />
          {post.saved ? "Hapus dari Disimpan" : "Simpan postingan"}
        </button>
        {mine && (
          <button
            type="button"
            className={item}
            onClick={() => {
              setOpen(false);
              onEdit();
            }}
          >
            <IPen className="h-4 w-4" />
            Edit teks
          </button>
        )}
        <button
          type="button"
          className={item}
          onClick={async () => {
            await navigator.clipboard?.writeText(`${window.location.origin}/admin/posts/${post.id}`).catch(() => {});
            setCopied(true);
            setTimeout(() => {
              setCopied(false);
              setOpen(false);
            }, 900);
          }}
        >
          <ICopy className="h-4 w-4" />
          {copied ? "Tautan tersalin" : "Salin tautan"}
        </button>
        {(mine || me.isOwner) && (
          <button
            type="button"
            className={`${item} text-red-600 hover:bg-red-50`}
            onClick={() => {
              setOpen(false);
              onDelete();
            }}
          >
            <ITrash className="h-4 w-4" />
            Hapus postingan
          </button>
        )}
      </Popover>
    </>
  );
}

/** One feed post: author, text (or coloured background), poll / kudos / announcement, media, reactions, comments. */
export function PostCard({
  post,
  onChange,
  onRemove,
  commentsOpen = false,
  floaters = [],
  onFloaterDone,
}: {
  post: FeedPost;
  onChange: (p: FeedPost) => void;
  onRemove: (id: string) => void;
  commentsOpen?: boolean;
  floaters?: Floater[];
  onFloaterDone?: (id: string) => void;
}) {
  const { me, person, supabase, people } = usePortal();
  const author = person(post.author_id);
  const [showComments, setShowComments] = useState(commentsOpen);
  const [focusComment, setFocusComment] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(post.body);
  const [error, setError] = useState<string | null>(null);
  const [bursts, setBursts] = useState<number[]>([]);
  const article = useRef<HTMLElement>(null);
  const attachments = parseAttachments(post.attachments);
  const mine = post.reactions.find((r) => r.user_id === me.id)?.emoji ?? null;
  const bigEmoji = attachments.length === 0 && !post.background && isEmojiOnly(post.body);
  const background = post.background ? POST_BACKGROUNDS[post.background] : null;
  const kudos = post.kind === "kudos" ? kudosOf(post.extra) : null;
  const seenByMe = post.author_id === me.id || post.views.some((v) => v.user_id === me.id);

  // "Dilihat": counted once the post has been at least half on screen for a moment.
  useEffect(() => {
    const el = article.current;
    if (!el || seenByMe) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          timer = setTimeout(() => {
            queueSeen(supabase, post.id);
            io.disconnect();
          }, 900);
        } else if (timer) {
          clearTimeout(timer);
          timer = null;
        }
      },
      { threshold: 0.5 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      if (timer) clearTimeout(timer);
    };
  }, [supabase, post.id, seenByMe]);

  const setCount = useCallback(
    (n: number) => {
      if (n !== post.commentCount) onChange({ ...post, commentCount: n });
    },
    [post, onChange],
  );

  const react = async (emoji: string | null) => {
    const others = post.reactions.filter((r) => r.user_id !== me.id);
    onChange({ ...post, reactions: emoji ? [...others, { user_id: me.id, emoji }] : others });
    const { error: err } = emoji
      ? await supabase.from("portal_post_reactions").upsert({ post_id: post.id, user_id: me.id, emoji }, { onConflict: "post_id,user_id" })
      : await supabase.from("portal_post_reactions").delete().eq("post_id", post.id).eq("user_id", me.id);
    if (err) onChange(post);
  };

  // Double-tap a photo or a coloured post: ❤️ with a burst.
  const love = () => {
    setBursts((b) => [...b, new Date().getTime()]);
    if (mine !== "❤️") void react("❤️");
  };

  const toggleSave = async () => {
    const saved = !post.saved;
    onChange({ ...post, saved });
    const { error: err } = saved
      ? await supabase.from("portal_post_saves").insert({ user_id: me.id, post_id: post.id })
      : await supabase.from("portal_post_saves").delete().eq("user_id", me.id).eq("post_id", post.id);
    if (err && err.code !== "23505") onChange({ ...post, saved: !saved });
  };

  const save = async () => {
    const body = draft.trim();
    if (!body && attachments.length === 0) return;
    const { error: err } = await supabase.from("portal_posts").update({ body, mentions: extractMentions(body, people) }).eq("id", post.id);
    if (err) return setError("Gagal menyimpan.");
    onChange({ ...post, body, edited_at: new Date().toISOString() });
    setEditing(false);
  };

  const remove = async () => {
    if (!confirm("Hapus postingan ini beserta komentarnya?")) return;
    const { error: err } = await supabase.from("portal_posts").delete().eq("id", post.id);
    if (err) return setError("Gagal menghapus.");
    void removeMedia(supabase, attachments);
    onRemove(post.id);
  };

  const pin = async () => {
    const pinned = !post.pinned_at;
    const { error: err } = await supabase.rpc("portal_pin_post", { p_post: post.id, p_pinned: pinned });
    if (err) return setError("Gagal menyematkan.");
    onChange({ ...post, pinned_at: pinned ? new Date().toISOString() : null });
  };

  const burstLayer = bursts.map((id) => (
    <span
      key={id}
      className="heart-burst z-10 text-[96px] leading-none"
      onAnimationEnd={() => setBursts((b) => b.filter((x) => x !== id))}
      aria-hidden
    >
      ❤️
    </span>
  ));

  return (
    <article
      ref={article}
      id={`post-${post.id}`}
      className={`card-float relative overflow-hidden rounded-[24px] ${post.kind === "announcement" ? "ring-2 ring-brand-200" : ""}`}
    >
      {post.kind === "announcement" && <AnnouncementRibbon />}
      {post.pinned_at && (
        <p className="flex items-center gap-1.5 border-b border-brand-100 bg-brand-50/60 px-5 py-2 text-xs font-semibold text-brand-700">
          <IPin className="h-3.5 w-3.5" />
          Disematkan oleh pimpinan
        </p>
      )}
      <header className="flex items-start gap-3 px-4 pt-4 sm:px-5">
        <Link href={`/admin/people/${post.author_id}`} className="shrink-0">
          <Avatar person={author} size="md" showOnline />
        </Link>
        <div className="min-w-0 flex-1 text-sm leading-snug">
          <p>
            <Link href={`/admin/people/${post.author_id}`} className="font-semibold text-ink-900 hover:underline">
              {author?.name ?? "Akun dihapus"}
            </Link>
            {author && author.rank !== "staff" && <ICrown className="ml-1 inline h-3.5 w-3.5 align-[-2px] text-brand-600" />}
            {kudos ? (
              <span className="text-silver-600"> memberi apresiasi {KUDOS_BADGES[kudos].emoji}</span>
            ) : (
              post.tagged.length > 0 && <TaggedLine ids={post.tagged} />
            )}
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-silver-500">
            <span>{author?.position ?? "Pegawai"}</span>
            <span>·</span>
            <Link href={`/admin/posts/${post.id}`} className="hover:underline">
              <TimeAgo value={post.created_at} />
            </Link>
            {post.edited_at && (
              <>
                <span>·</span>
                <span>diedit</span>
              </>
            )}
            {post.kind === "poll" && (
              <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 font-semibold text-sky-700">
                <IPoll className="h-3 w-3" />
                Polling
              </span>
            )}
            {kudos && (
              <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-fuchsia-50 px-2 py-0.5 font-semibold text-fuchsia-700">
                <IAward className="h-3 w-3" />
                Apresiasi
              </span>
            )}
          </p>
        </div>
        <PostMenu post={post} onEdit={() => setEditing(true)} onDelete={remove} onPin={pin} onSave={() => void toggleSave()} />
      </header>

      <div className="px-4 pt-3 sm:px-5">
        {editing ? (
          <div className="rounded-2xl p-3 ring-2 ring-brand-200">
            <MentionInput value={draft} onChange={setDraft} minRows={3} maxLength={5000} autoFocus />
            <div className="mt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditing(false);
                  setDraft(post.body);
                }}
                className="rounded-full px-4 py-1.5 text-sm font-semibold text-silver-600 hover:bg-silver-100"
              >
                Batal
              </button>
              <button type="button" onClick={save} className="btn-primary py-1.5">
                Simpan
              </button>
            </div>
          </div>
        ) : background ? (
          <div
            onDoubleClick={love}
            className={`relative flex min-h-[220px] touch-manipulation items-center justify-center overflow-hidden rounded-[22px] px-6 py-10 text-center select-none ${background}`}
          >
            <RichBody text={post.body} tags dark={!background.includes("text-ink-900")} className="font-display text-2xl leading-snug font-bold sm:text-[28px]" />
            {burstLayer}
          </div>
        ) : (
          post.body && (
            <RichBody
              text={post.body}
              tags
              clamp={600}
              className={
                bigEmoji
                  ? "text-5xl leading-tight"
                  : post.kind === "poll"
                    ? "text-[17px] leading-snug font-semibold text-ink-900"
                    : "text-[15px] leading-relaxed text-ink-800"
              }
            />
          )
        )}
        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
        {post.kind === "poll" && <PollBlock post={post} onChange={onChange} />}
        {kudos && (
          <div onDoubleClick={love} className="relative touch-manipulation select-none">
            <KudosBanner post={post} />
            {burstLayer}
          </div>
        )}
      </div>

      {attachments.length > 0 && (
        <div onDoubleClick={love} className="relative touch-manipulation px-4 pt-3 sm:px-5">
          <AttachmentGallery items={attachments} />
          {!background && !kudos && burstLayer}
        </div>
      )}

      {post.kind === "announcement" && <SeenBy post={post} />}

      {(post.reactions.length > 0 || post.commentCount > 0 || (post.kind !== "announcement" && post.views.length > 0)) && (
        <div className="flex items-center gap-3 px-5 pt-3 text-sm text-silver-600">
          <ReactionSummary reactions={post.reactions} />
          <span className="ml-auto flex items-center gap-3">
            {post.commentCount > 0 && (
              <button type="button" onClick={() => setShowComments((s) => !s)} className="hover:text-ink-900 hover:underline">
                {post.commentCount} komentar
              </button>
            )}
            {post.kind !== "announcement" && <SeenBy post={post} />}
          </span>
        </div>
      )}

      <div className="relative mx-4 mt-3 flex items-center gap-1 border-t border-silver-100 py-1 sm:mx-5">
        {floaters.map((f, i) => (
          <span
            key={f.id}
            className="float-up absolute bottom-8 left-6 z-10 text-3xl"
            style={{ "--drift": `${((i % 5) - 2) * 18}px` } as CSSProperties}
            onAnimationEnd={() => onFloaterDone?.(f.id)}
            aria-hidden
          >
            {f.emoji}
          </span>
        ))}
        <ReactButton mine={mine} onReact={react} />
        <button
          type="button"
          onClick={() => {
            setShowComments(true);
            setFocusComment(true);
          }}
          className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl text-sm font-semibold text-silver-600 transition hover:bg-silver-100"
        >
          <IChat className="h-5 w-5" />
          Komentar
        </button>
        <button
          type="button"
          onClick={() => void toggleSave()}
          aria-pressed={post.saved}
          className={`inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition hover:bg-silver-100 ${
            post.saved ? "text-brand-700" : "text-silver-600"
          }`}
        >
          <IBookmark className={`h-5 w-5 ${post.saved ? "fill-current" : ""}`} />
          {post.saved ? "Disimpan" : "Simpan"}
        </button>
        {post.tagged.includes(me.id) && !kudos && (
          <span className="hidden items-center gap-1 px-3 text-xs font-semibold text-brand-700 lg:inline-flex">
            <ITag className="h-4 w-4" />
            Anda ditandai
          </span>
        )}
      </div>

      {showComments && (
        <div className="border-t border-silver-100 bg-silver-50/40 px-4 py-4 sm:px-5">
          <Comments post={post} onCount={setCount} autoFocus={focusComment} />
        </div>
      )}
    </article>
  );
}
