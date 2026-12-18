"use client";

/* eslint-disable @next/next/no-img-element -- story previews come from signed Storage URLs */
import Link from "next/link";
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { Avatar } from "@/components/portal/avatar";
import { EmojiButton, QUICK_REACTIONS, ReactionPicker, isEmojiOnly } from "@/components/portal/emoji";
import { GifButton } from "@/components/portal/gif-picker";
import {
  IArrowLeft,
  ICheck,
  ICheckDouble,
  IChevronRight,
  IClip,
  IClock,
  ICopy,
  IMore,
  IPen,
  IPlay,
  IReply,
  ISend,
  ISmile,
  ITrash,
  IUndo,
  IUsers,
  IX,
} from "@/components/portal/icons";
import { AttachmentGallery, PendingTile, parseAttachments, removeMedia, useMediaUrl } from "@/components/portal/media";
import { MentionInput, RichBody, extractMentions, type MentionInputHandle } from "@/components/portal/mention-input";
import { Modal } from "@/components/portal/modal";
import { Popover } from "@/components/portal/popover";
import { usePortal } from "@/components/portal/portal-context";
import { useIsOnline } from "@/components/portal/presence";
import { ReactionChips, type Reaction } from "@/components/portal/reactions";

import { ColleagueTime, useNow, useTimeZone } from "@/components/portal/time";
import { useUploads } from "@/components/portal/use-uploads";
import { channelTopic, dayKey, formatTime, portalError, timeAgo, type PortalPerson } from "@/lib/portal/shared";
import { STORY_BACKGROUNDS, STORY_SELECT, type Story } from "@/lib/portal/stories-shared";
import type { PortalConversation, PortalConversationMember, PortalMessage, PortalUnsentMessage } from "@/types/database";
import { GroupAvatar } from "./group-avatar";
import { ChatInfo } from "./info";

/** `unsent_at` is set only on the founder's copies of messages someone else unsent (portal_unsent_messages). */
type Msg = PortalMessage & { status?: "sending" | "failed"; unsent_at?: string };
export type ChatMember = Pick<PortalConversationMember, "user_id" | "role" | "last_read_at" | "joined_at">;
export type ChatConversation = Pick<PortalConversation, "id" | "kind" | "title" | "created_by" | "created_at">;

const PAGE = 50;
const RUN_GAP = 5 * 60 * 1000;

/** "Hari ini", "Kemarin" or the full date, in the reader's time zone. */
function dayLabel(iso: string, tz: string, now: number) {
  const key = dayKey(iso, tz);
  if (key === dayKey(now, tz)) return "Hari ini";
  if (key === dayKey(now - 86_400_000, tz)) return "Kemarin";
  return new Date(iso).toLocaleDateString("id-ID", {
    timeZone: tz,
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(key.slice(0, 4) === dayKey(now, tz).slice(0, 4) ? {} : { year: "numeric" }),
  });
}

/** One-line summary of a message (reply quotes, copy). */
function excerpt(m: Pick<Msg, "body" | "attachments" | "deleted_at">): string {
  if (m.deleted_at) return "Pesan dihapus";
  if (m.body) return m.body;
  const a = parseAttachments(m.attachments);
  if (!a.length) return "";
  const label = { image: "📷 Foto", video: "🎬 Video", gif: "GIF", file: `📎 ${a[0].name ?? "Dokumen"}` }[a[0].kind];
  return a.length > 1 ? `${label} +${a.length - 1}` : label;
}

/** Shapes the founder's copy of an unsent message like a normal message row. */
function unsentToMsg(u: PortalUnsentMessage): Msg {
  return { ...u, kind: "text", mentions: [], deleted_at: null };
}

function firstName(p: PortalPerson | null) {
  return p?.name.split(" ")[0] ?? "Akun dihapus";
}

// Story reply preview ----------------------------------------------------------------------------------------------

function StoryRef({ story, label, mine }: { story: Story | null | undefined; label: string; mine: boolean }) {
  const url = useMediaUrl(story?.media_path ? { path: story.media_path } : null);
  return (
    <div className={`mb-1 flex items-center gap-2.5 ${mine ? "flex-row-reverse text-right" : ""}`}>
      <span className="relative h-16 w-11 shrink-0 overflow-hidden rounded-xl bg-silver-200 ring-1 ring-black/5">
        {story === undefined ? null : story === null ? (
          <span className="flex h-full w-full items-center justify-center bg-silver-100 text-[9px] text-silver-500">—</span>
        ) : story.media_path ? (
          story.media_kind === "video" ? (
            <span className="flex h-full w-full items-center justify-center bg-ink-900 text-white">
              <IPlay className="h-4 w-4" />
            </span>
          ) : (
            url && <img src={url} alt="" className="h-full w-full object-cover" />
          )
        ) : (
          <span
            className={`flex h-full w-full items-center justify-center p-1 text-center text-[6px] leading-tight font-bold ${STORY_BACKGROUNDS[story.background] ?? STORY_BACKGROUNDS[0]}`}
          >
            {story.caption?.slice(0, 40)}
          </span>
        )}
      </span>
      <span className="text-[11px] leading-tight text-silver-500">
        {label}
        {story === null && <span className="block">Story sudah tidak tersedia</span>}
      </span>
    </div>
  );
}

// Message row ------------------------------------------------------------------------------------------------------

function ReceiptIcon({ state }: { state: "sending" | "failed" | "sent" | "partial" | "read" }) {
  if (state === "sending") return <IClock className="h-3.5 w-3.5" />;
  if (state === "failed") return <span className="text-[10px] font-bold text-red-300">!</span>;
  if (state === "sent") return <ICheck className="h-3.5 w-3.5" />;
  return <ICheckDouble className={`h-3.5 w-3.5 ${state === "read" ? "text-brand-300" : ""}`} />;
}

type RowProps = {
  m: Msg;
  mine: boolean;
  isGroup: boolean;
  first: boolean;
  last: boolean;
  sender: PortalPerson | null;
  reply: Msg | null | undefined;
  replySender: PortalPerson | null;
  story: Story | null | undefined;
  storyLabel: string;
  reactions: Reaction[];
  receipt: "sending" | "failed" | "sent" | "partial" | "read";
  highlight: boolean;
  onReact: (emoji: string) => void;
  onReply: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onRetry: () => void;
  onJump: (id: string) => void;
  onInfo: () => void;
};

function MessageRow(props: RowProps) {
  const tz = useTimeZone();
  const { m, mine, isGroup, first, last, sender, reply, replySender, story, reactions, receipt, highlight } = props;
  const { me } = usePortal();
  const reactBtn = useRef<HTMLButtonElement>(null);
  const moreBtn = useRef<HTMLButtonElement>(null);
  const [picker, setPicker] = useState(false);
  const [menu, setMenu] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [copied, setCopied] = useState(false);
  const press = useRef<ReturnType<typeof setTimeout> | null>(null);
  const attachments = parseAttachments(m.attachments);
  const deleted = Boolean(m.deleted_at);
  const unsent = Boolean(m.unsent_at);
  const bigEmoji = !deleted && attachments.length === 0 && !m.reply_to_id && !m.story_id && isEmojiOnly(m.body);
  const myReaction = reactions.find((r) => r.user_id === me.id)?.emoji ?? null;
  const canEdit = mine && !deleted && !m.status && Boolean(m.body);
  const pending = Boolean(m.status);
  const locked = pending || deleted || unsent;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(m.body);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked */
    }
  };

  const startPress = () => {
    if (locked) return;
    press.current = setTimeout(() => setSheet(true), 450);
  };
  const endPress = () => {
    if (press.current) clearTimeout(press.current);
  };

  const bubbleTone = mine ? "bg-ink-900 text-white" : "bg-white text-ink-900 ring-1 ring-silver-200/80";
  const corner = mine
    ? `${first ? "rounded-tr-[20px]" : "rounded-tr-md"} ${last ? "rounded-br-md" : "rounded-br-md"}`
    : `${first ? "rounded-tl-[20px]" : "rounded-tl-md"} ${last ? "rounded-bl-md" : "rounded-bl-md"}`;

  const meta = (
    <span className={`inline-flex items-center gap-1 text-[10.5px] ${mine ? "text-white/55" : "text-silver-500"}`}>
      {m.edited_at && !deleted && <span>diedit</span>}
      <span>{formatTime(m.created_at, tz)}</span>
      {mine && !deleted && <ReceiptIcon state={receipt} />}
    </span>
  );

  return (
    <div
      id={`msg-${m.id}`}
      className={`group/msg flex items-end gap-2 ${mine ? "flex-row-reverse" : ""} ${first ? "mt-3" : "mt-0.5"} rounded-2xl transition-colors duration-700 ${
        highlight ? "bg-brand-50" : ""
      }`}
    >
      {!mine && (
        <span className="w-8 shrink-0">
          {last && (
            <Link href={sender ? `/admin/people/${sender.id}` : "#"} aria-label={sender?.name ?? "Akun dihapus"}>
              <Avatar person={sender} size="sm" />
            </Link>
          )}
        </span>
      )}

      <div className={`flex max-w-[78%] min-w-0 flex-col sm:max-w-[70%] ${mine ? "items-end" : "items-start"}`}>
        {isGroup && !mine && first && (
          <Link href={sender ? `/admin/people/${sender.id}` : "#"} className="mb-1 ml-3 text-[11px] font-semibold text-silver-600 hover:text-ink-900">
            {sender?.name ?? "Akun dihapus"}
            {sender?.position && <span className="font-normal text-silver-400"> · {sender.position}</span>}
          </Link>
        )}

        {m.story_id && <StoryRef story={story} label={props.storyLabel} mine={mine} />}

        <div className={`relative flex items-center gap-1.5 ${mine ? "flex-row-reverse" : ""}`}>
          <div
            onTouchStart={startPress}
            onTouchEnd={endPress}
            onTouchMove={endPress}
            onContextMenu={(e) => {
              if (locked) return;
              e.preventDefault();
              setSheet(true);
            }}
            className={
              bigEmoji
                ? "px-1 select-none"
                : `min-w-0 overflow-hidden rounded-[20px] ${corner} ${
                    deleted
                      ? "bg-transparent text-silver-500 ring-1 ring-silver-200 ring-dashed"
                      : unsent
                        ? "bg-amber-50/80 text-ink-800 opacity-80 ring-1 ring-amber-300 ring-dashed"
                        : bubbleTone
                  } ${
                    pending ? "opacity-70" : ""
                  } shadow-[0_1px_1px_rgba(15,17,20,0.04)]`
            }
          >
            {reply !== undefined && m.reply_to_id && !deleted && (
              <button
                type="button"
                onClick={() => props.onJump(m.reply_to_id!)}
                className={`mx-1.5 mt-1.5 flex max-w-full min-w-[9rem] flex-col rounded-[14px] border-l-[3px] border-brand-500 px-2.5 py-1.5 text-left text-xs ${
                  mine ? "bg-white/10 hover:bg-white/15" : "bg-silver-100 hover:bg-silver-200/70"
                }`}
              >
                <span className={`font-semibold ${mine ? "text-brand-300" : "text-brand-700"}`}>
                  {reply ? (replySender?.id === me.id ? "Anda" : (replySender?.name ?? "Akun dihapus")) : "Pesan"}
                </span>
                <span className={`line-clamp-2 ${mine ? "text-white/75" : "text-silver-600"}`}>{reply ? excerpt(reply) : "Pesan asli tidak dimuat"}</span>
              </button>
            )}

            {deleted ? (
              <p className="flex items-center gap-1.5 px-3.5 py-2 text-[13px] italic">
                <ITrash className="h-3.5 w-3.5" />
                {mine ? "Anda menghapus pesan ini" : "Pesan dihapus"}
                <span className="ml-1 text-[10.5px] not-italic text-silver-400">{formatTime(m.created_at, tz)}</span>
              </p>
            ) : bigEmoji ? (
              <div className="flex flex-col items-end">
                <span className="text-[44px] leading-tight">{m.body}</span>
                <span className="rounded-full bg-white/80 px-1.5 text-[10.5px] text-silver-500 shadow-sm">
                  {formatTime(m.created_at, tz)}
                  {mine && (
                    <span className="ml-1 inline-flex align-[-2px] text-silver-500">
                      <ReceiptIcon state={receipt} />
                    </span>
                  )}
                </span>
              </div>
            ) : (
              <>
                {attachments.length > 0 && (
                  <div className={`${m.body ? "p-1 pb-0" : "p-1"} ${attachments.every((a) => a.kind === "file") ? "w-72 max-w-full" : "w-72 max-w-full sm:w-80"}`}>
                    <AttachmentGallery items={attachments} compact dark={mine} />
                  </div>
                )}
                {m.body ? (
                  <div className="px-3.5 pt-2 pb-1.5 text-[14px] leading-relaxed">
                    <RichBody text={m.body} dark={mine} clamp={1200} />
                    <div className="-mt-0.5 flex justify-end">{meta}</div>
                  </div>
                ) : (
                  <div className="flex justify-end px-2.5 pb-1.5">{meta}</div>
                )}
              </>
            )}
          </div>

          {/* Hover actions (desktop) */}
          {!locked && (
            <div
              className={`hidden shrink-0 items-center gap-0.5 rounded-full bg-white p-0.5 opacity-0 shadow-md ring-1 ring-silver-200 transition group-hover/msg:opacity-100 focus-within:opacity-100 sm:flex ${
                picker || menu ? "opacity-100" : ""
              }`}
            >
              <button
                ref={reactBtn}
                type="button"
                onClick={() => setPicker((o) => !o)}
                className="flex h-7 w-7 items-center justify-center rounded-full text-silver-600 hover:bg-silver-100 hover:text-ink-900"
                aria-label="Beri reaksi"
                title="Beri reaksi"
              >
                <ISmile className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={props.onReply}
                className="flex h-7 w-7 items-center justify-center rounded-full text-silver-600 hover:bg-silver-100 hover:text-ink-900"
                aria-label="Balas"
                title="Balas"
              >
                <IReply className="h-4 w-4" />
              </button>
              <button
                ref={moreBtn}
                type="button"
                onClick={() => setMenu((o) => !o)}
                className="flex h-7 w-7 items-center justify-center rounded-full text-silver-600 hover:bg-silver-100 hover:text-ink-900"
                aria-label="Lainnya"
                title="Lainnya"
              >
                <IMore className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        {unsent && (
          <p className="mt-1 ml-2 flex items-center gap-1 text-[10.5px] font-medium text-amber-700" title={`Dibatalkan pukul ${formatTime(m.unsent_at!, tz)}`}>
            <IUndo className="h-3 w-3" />
            Dibatalkan pengirim · hanya terlihat oleh Anda
          </p>
        )}

        {m.status === "failed" && (
          <p className="mt-1 flex items-center gap-2 text-[11px] text-red-600">
            Gagal terkirim.
            <button type="button" onClick={props.onRetry} className="font-semibold underline">
              Kirim ulang
            </button>
            <button type="button" onClick={props.onDelete} className="font-semibold underline">
              Buang
            </button>
          </p>
        )}

        {reactions.length > 0 && (
          <div className={`relative z-[1] -mt-1.5 ${mine ? "mr-2" : "ml-2"}`}>
            <ReactionChips reactions={reactions} me={me.id} onToggle={props.onReact} />
          </div>
        )}
      </div>

      <Popover anchor={reactBtn} open={picker} onClose={() => setPicker(false)} align={mine ? "end" : "start"}>
        <ReactionPicker
          current={myReaction}
          onPick={(e) => {
            props.onReact(e);
            setPicker(false);
          }}
        />
      </Popover>
      <Popover anchor={moreBtn} open={menu} onClose={() => setMenu(false)} align={mine ? "end" : "start"} className="w-48 p-1.5">
        <MenuItems
          m={m}
          canEdit={canEdit}
          mine={mine}
          isGroup={isGroup}
          copied={copied}
          close={() => setMenu(false)}
          onCopy={copy}
          onReply={props.onReply}
          onEdit={props.onEdit}
          onDelete={props.onDelete}
          onInfo={props.onInfo}
        />
      </Popover>

      <Modal open={sheet} onClose={() => setSheet(false)} size="sm">
        <div className="p-3">
          <div className="flex justify-between gap-1 rounded-full bg-silver-100 p-1.5">
            {QUICK_REACTIONS.map((e) => (
              <button
                key={e}
                type="button"
                onClick={() => {
                  props.onReact(e);
                  setSheet(false);
                }}
                className={`flex h-10 w-10 items-center justify-center rounded-full text-2xl transition active:scale-90 ${
                  myReaction === e ? "bg-white shadow" : ""
                }`}
              >
                {e}
              </button>
            ))}
          </div>
          <div className="mt-3 rounded-2xl bg-silver-50 p-1.5">
            <MenuItems
              m={m}
              canEdit={canEdit}
              mine={mine}
              isGroup={isGroup}
              copied={copied}
              close={() => setSheet(false)}
              onCopy={copy}
              withReply
              onReply={props.onReply}
              onEdit={props.onEdit}
              onDelete={props.onDelete}
              onInfo={props.onInfo}
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}

function MenuItems({
  m,
  canEdit,
  mine,
  isGroup,
  copied,
  close,
  onCopy,
  withReply = false,
  onReply,
  onEdit,
  onDelete,
  onInfo,
}: Pick<RowProps, "m" | "mine" | "isGroup" | "onReply" | "onEdit" | "onDelete" | "onInfo"> & {
  canEdit: boolean;
  copied: boolean;
  close: () => void;
  onCopy: () => void;
  withReply?: boolean;
}) {
  const item = "flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium text-ink-800 hover:bg-silver-100";
  return (
    <div>
      {withReply && (
        <button type="button" className={item} onClick={() => (close(), onReply())}>
          <IReply className="h-4 w-4 text-silver-500" /> Balas
        </button>
      )}
      {m.body && (
        <button type="button" className={item} onClick={() => (onCopy(), setTimeout(close, 400))}>
          <ICopy className="h-4 w-4 text-silver-500" /> {copied ? "Tersalin" : "Salin teks"}
        </button>
      )}
      {mine && isGroup && (
        <button type="button" className={item} onClick={() => (close(), onInfo())}>
          <ICheckDouble className="h-4 w-4 text-silver-500" /> Info dibaca
        </button>
      )}
      {canEdit && (
        <button type="button" className={item} onClick={() => (close(), onEdit())}>
          <IPen className="h-4 w-4 text-silver-500" /> Edit
        </button>
      )}
      {mine && (
        <button type="button" className={`${item} text-red-600 hover:bg-red-50`} onClick={() => (close(), onDelete())}>
          <IUndo className="h-4 w-4" /> Batal kirim
        </button>
      )}
    </div>
  );
}

// Thread -----------------------------------------------------------------------------------------------------------

export function ChatThread({ conversationId, onActivity }: { conversationId: string; onActivity: () => void }) {
  const { supabase, me, person } = usePortal();
  const tz = useTimeZone();
  const now = useNow(60_000);
  const online = useIsOnline();
  const [conv, setConv] = useState<ChatConversation | null | undefined>(undefined);
  const [members, setMembers] = useState<ChatMember[]>([]);
  const [messages, setMessages] = useState<Msg[]>([]);
  /** Founder only: copies of messages that others unsent in this chat. */
  const [unsent, setUnsent] = useState<Msg[]>([]);
  const [reactions, setReactions] = useState<Record<string, Reaction[]>>({});
  const [refs, setRefs] = useState<Record<string, Msg | null>>({});
  const [stories, setStories] = useState<Record<string, Story | null>>({});
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [removed, setRemoved] = useState(false);
  const [typing, setTyping] = useState<string[]>([]);
  const [newCount, setNewCount] = useState(0);
  const [highlight, setHighlight] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<Msg | null>(null);
  const [editing, setEditing] = useState<Msg | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Msg | null>(null);
  const [readInfo, setReadInfo] = useState<Msg | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const topSentinel = useRef<HTMLDivElement>(null);
  const input = useRef<MentionInputHandle>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const atBottom = useRef(true);
  const prepend = useRef<{ height: number; top: number } | null>(null);
  const known = useRef(new Set<string>());
  const readTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const typingChannel = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const lastTypingSent = useRef(0);
  const onActivityRef = useRef(onActivity);
  const uploads = useUploads(`chat/${conversationId}/${me.id}/`, 10);

  useEffect(() => {
    onActivityRef.current = onActivity;
  }, [onActivity]);
  useEffect(() => {
    known.current = new Set(messages.map((m) => m.id));
  }, [messages]);

  const isGroup = conv?.kind === "group";
  const other = conv?.kind === "direct" ? person(members.find((m) => m.user_id !== me.id)?.user_id ?? null) : null;
  const title = isGroup ? (conv?.title ?? "Grup") : (other?.name ?? "Akun dihapus");
  const memberPeople = useMemo(
    () => members.map((m) => person(m.user_id)).filter((p): p is PortalPerson => Boolean(p)),
    [members, person],
  );
  const myRole = members.find((m) => m.user_id === me.id)?.role;
  const isFounder = me.rank === "founder";
  // The founder also sees, in place, the messages others unsent (only those inside the loaded range).
  const textMessages = useMemo(() => {
    if (!unsent.length) return messages;
    const from = hasMore ? (messages[0]?.created_at ?? "") : "";
    const extra = unsent.filter((u) => u.created_at >= from && !messages.some((x) => x.id === u.id));
    if (!extra.length) return messages;
    return [...messages, ...extra].sort((a, b) => a.created_at.localeCompare(b.created_at));
  }, [messages, unsent, hasMore]);

  // Loading ------------------------------------------------------------------------------------------------------

  const loadExtras = useCallback(
    async (list: Msg[], knownIds: Set<string>) => {
      const ids = list.map((m) => m.id);
      const replyIds = [...new Set(list.map((m) => m.reply_to_id).filter((x): x is string => Boolean(x) && !knownIds.has(x!)))];
      const storyIds = [...new Set(list.map((m) => m.story_id).filter((x): x is string => Boolean(x)))];
      const [r, rp, st] = await Promise.all([
        ids.length
          ? supabase.from("portal_message_reactions").select("message_id, user_id, emoji").in("message_id", ids)
          : Promise.resolve({ data: [] as { message_id: string; user_id: string; emoji: string }[] }),
        replyIds.length ? supabase.from("portal_messages").select("*").in("id", replyIds) : Promise.resolve({ data: [] as Msg[] }),
        storyIds.length ? supabase.from("portal_stories").select(STORY_SELECT).in("id", storyIds) : Promise.resolve({ data: [] as Story[] }),
      ]);
      setReactions((prev) => {
        const next = { ...prev };
        for (const id of ids) next[id] = [];
        for (const x of r.data ?? []) next[x.message_id] = [...(next[x.message_id] ?? []), { user_id: x.user_id, emoji: x.emoji }];
        return next;
      });
      if (replyIds.length) {
        setRefs((prev) => {
          const next = { ...prev };
          for (const id of replyIds) next[id] = (rp.data ?? []).find((x) => x.id === id) ?? null;
          return next;
        });
      }
      if (storyIds.length) {
        setStories((prev) => {
          const next = { ...prev };
          for (const id of storyIds) next[id] = ((st.data ?? []) as Story[]).find((x) => x.id === id) ?? null;
          return next;
        });
      }
    },
    [supabase],
  );

  const markRead = useCallback(() => {
    if (document.visibilityState !== "visible" || readTimer.current) return;
    readTimer.current = setTimeout(async () => {
      readTimer.current = null;
      await supabase.rpc("portal_mark_read", { p_conversation: conversationId });
      onActivityRef.current();
    }, 500);
  }, [supabase, conversationId]);

  const loadMeta = useCallback(async () => {
    const [c, mem] = await Promise.all([
      supabase.from("portal_conversations").select("id, kind, title, created_by, created_at").eq("id", conversationId).maybeSingle(),
      supabase.from("portal_conversation_members").select("user_id, role, last_read_at, joined_at").eq("conversation_id", conversationId),
    ]);
    setConv(c.data ?? null);
    setMembers(mem.data ?? []);
    if (c.data && mem.data && !mem.data.some((m) => m.user_id === me.id)) setRemoved(true);
  }, [supabase, conversationId, me.id]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await loadMeta();
      const { data } = await supabase
        .from("portal_messages")
        .select("*")
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: false })
        .limit(PAGE);
      if (cancelled) return;
      const list = (data ?? []).reverse();
      setMessages(list);
      if (isFounder) {
        const { data: kept } = await supabase
          .from("portal_unsent_messages")
          .select("*")
          .eq("conversation_id", conversationId)
          .order("created_at", { ascending: true })
          .limit(500);
        if (!cancelled) setUnsent((kept ?? []).map(unsentToMsg));
      } else {
        setUnsent([]);
      }
      setHasMore((data ?? []).length === PAGE);
      atBottom.current = true;
      void loadExtras(list, new Set(list.map((m) => m.id)));
      markRead();
    })();
    return () => {
      cancelled = true;
    };
  }, [supabase, conversationId, loadMeta, loadExtras, markRead, isFounder]);

  const loadOlder = useCallback(async () => {
    const oldest = messages[0];
    if (!oldest || loadingOlder || !hasMore) return;
    setLoadingOlder(true);
    const { data } = await supabase
      .from("portal_messages")
      .select("*")
      .eq("conversation_id", conversationId)
      .lt("created_at", oldest.created_at)
      .order("created_at", { ascending: false })
      .limit(PAGE);
    const list = (data ?? []).reverse();
    const el = scroller.current;
    if (el) prepend.current = { height: el.scrollHeight, top: el.scrollTop };
    setMessages((prev) => [...list, ...prev]);
    setHasMore(list.length === PAGE);
    setLoadingOlder(false);
    void loadExtras(list, new Set([...list.map((m) => m.id), ...known.current]));
  }, [messages, loadingOlder, hasMore, supabase, conversationId, loadExtras]);

  // Keep the view where it was after older messages are prepended.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || !prepend.current) return;
    el.scrollTop = el.scrollHeight - prepend.current.height + prepend.current.top;
    prepend.current = null;
  }, [messages]);

  // Stick to the bottom while the user is there (new messages, images that finish loading).
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && atBottom.current && !prepend.current) el.scrollTop = el.scrollHeight;
  }, [messages, typing.length, reactions]);
  useEffect(() => {
    const el = scroller.current;
    const inner = content.current;
    if (!el || !inner) return;
    const ro = new ResizeObserver(() => {
      if (atBottom.current) el.scrollTop = el.scrollHeight;
    });
    ro.observe(inner);
    return () => ro.disconnect();
  }, [conv]);

  useEffect(() => {
    const el = topSentinel.current;
    const root = scroller.current;
    if (!el || !root || !hasMore) return;
    const io = new IntersectionObserver((entries) => entries[0]?.isIntersecting && void loadOlder(), { root, rootMargin: "200px 0px 0px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, loadOlder]);

  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
    if (atBottom.current && newCount) setNewCount(0);
  };
  const toBottom = (smooth = true) => {
    const el = scroller.current;
    if (!el) return;
    atBottom.current = true;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
    setNewCount(0);
  };

  /** Removes a message without a trace: the row, its reactions, reply quotes and a pending reply / edit. */
  const dropMessage = useCallback((id: string) => {
    known.current.delete(id);
    setMessages((list) => list.filter((x) => x.id !== id).map((x) => (x.reply_to_id === id ? { ...x, reply_to_id: null } : x)));
    setReactions((r) => {
      if (!(id in r)) return r;
      const next = { ...r };
      delete next[id];
      return next;
    });
    setRefs((r) => {
      if (!(id in r)) return r;
      const next = { ...r };
      delete next[id];
      return next;
    });
    setReplyTo((x) => (x?.id === id ? null : x));
    setEditing((x) => (x?.id === id ? null : x));
    setReadInfo((x) => (x?.id === id ? null : x));
  }, []);

  // Realtime -----------------------------------------------------------------------------------------------------

  useEffect(() => {
    const filter = `conversation_id=eq.${conversationId}`;
    const channel = supabase
      .channel(channelTopic(`chat-${conversationId}`))
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "portal_messages", filter }, ({ new: row }) => {
        const m = row as Msg;
        if (known.current.has(m.id)) {
          setMessages((list) => list.map((x) => (x.id === m.id ? m : x)));
          return;
        }
        known.current.add(m.id);
        setMessages((list) => [...list, m]);
        setReactions((r) => ({ ...r, [m.id]: [] }));
        if (m.reply_to_id || m.story_id) void loadExtras([m], known.current);
        if (m.kind === "system") void loadMeta();
        if (m.sender_id !== me.id) {
          const t = m.sender_id ? typingTimers.current.get(m.sender_id) : undefined;
          if (t) clearTimeout(t);
          setTyping((list) => list.filter((id) => id !== m.sender_id));
          if (!atBottom.current) setNewCount((n) => n + 1);
          markRead();
        }
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "portal_messages", filter }, ({ new: row }) => {
        const m = row as Msg;
        setMessages((list) => list.map((x) => (x.id === m.id ? m : x)));
        setRefs((r) => (m.id in r ? { ...r, [m.id]: m } : r));
      })
      // Unsent messages are deleted rows; DELETE payloads carry only the id and cannot be filtered by chat.
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "portal_messages" }, ({ old }) => {
        const id = (old as { id?: string }).id;
        if (!id || !known.current.has(id)) return;
        dropMessage(id);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "portal_message_reactions" }, (payload) => {
        const row = (payload.eventType === "DELETE" ? payload.old : payload.new) as Partial<Reaction & { message_id: string }>;
        if (!row.message_id || !known.current.has(row.message_id)) return;
        const id = row.message_id;
        setReactions((r) => {
          const rest = (r[id] ?? []).filter((x) => x.user_id !== row.user_id);
          return { ...r, [id]: payload.eventType === "DELETE" ? rest : [...rest, { user_id: row.user_id!, emoji: row.emoji! }] };
        });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "portal_conversation_members", filter }, (payload) => {
        if (payload.eventType === "DELETE") {
          const old = payload.old as Partial<ChatMember>;
          if (old.user_id === me.id) setRemoved(true);
          setMembers((list) => list.filter((x) => x.user_id !== old.user_id));
          return;
        }
        const row = payload.new as ChatMember;
        if (row.user_id === me.id) setRemoved(false);
        setMembers((list) =>
          list.some((x) => x.user_id === row.user_id) ? list.map((x) => (x.user_id === row.user_id ? { ...x, ...row } : x)) : [...list, row],
        );
      })
      .subscribe();

    const keptChannel = isFounder
      ? supabase
          .channel(channelTopic(`chat-unsent-${conversationId}`))
          .on("postgres_changes", { event: "INSERT", schema: "public", table: "portal_unsent_messages", filter }, ({ new: row }) => {
            const m = unsentToMsg(row as PortalUnsentMessage);
            setUnsent((list) => (list.some((x) => x.id === m.id) ? list : [...list, m]));
          })
          .subscribe()
      : null;

    const timers = typingTimers.current;
    const typingCh = supabase
      .channel(`portal:chat:${conversationId}`, { config: { private: true } })
      .on("broadcast", { event: "typing" }, ({ payload }) => {
        const id = (payload as { user?: string }).user;
        if (!id || id === me.id) return;
        setTyping((list) => (list.includes(id) ? list : [...list, id]));
        const old = timers.get(id);
        if (old) clearTimeout(old);
        timers.set(
          id,
          setTimeout(() => setTyping((list) => list.filter((x) => x !== id)), 4000),
        );
      })
      .subscribe();
    typingChannel.current = typingCh;

    const onVisible = () => {
      if (document.visibilityState === "visible") markRead();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
      void supabase.removeChannel(channel);
      if (keptChannel) void supabase.removeChannel(keptChannel);
      void supabase.removeChannel(typingCh);
      typingChannel.current = null;
      for (const t of timers.values()) clearTimeout(t);
      timers.clear();
    };
  }, [supabase, conversationId, me.id, markRead, loadExtras, loadMeta, dropMessage, isFounder]);

  useEffect(
    () => () => {
      if (readTimer.current) clearTimeout(readTimer.current);
    },
    [],
  );

  const announceTyping = () => {
    const now = Date.now();
    if (now - lastTypingSent.current < 2500) return;
    lastTypingSent.current = now;
    void typingChannel.current?.send({ type: "broadcast", event: "typing", payload: { user: me.id } });
  };

  // Actions ------------------------------------------------------------------------------------------------------

  const react = async (m: Msg, emoji: string) => {
    const list = reactions[m.id] ?? [];
    const mine = list.find((r) => r.user_id === me.id);
    const rest = list.filter((r) => r.user_id !== me.id);
    const removing = mine?.emoji === emoji;
    setReactions((r) => ({ ...r, [m.id]: removing ? rest : [...rest, { user_id: me.id, emoji }] }));
    const { error: err } = removing
      ? await supabase.from("portal_message_reactions").delete().eq("message_id", m.id).eq("user_id", me.id)
      : await supabase.from("portal_message_reactions").upsert({ message_id: m.id, user_id: me.id, emoji });
    if (err) setReactions((r) => ({ ...r, [m.id]: list }));
  };

  const insert = async (draft: Msg) => {
    const { data, error: err } = await supabase
      .from("portal_messages")
      .insert({
        id: draft.id,
        conversation_id: conversationId,
        sender_id: me.id,
        body: draft.body,
        attachments: draft.attachments,
        mentions: draft.mentions,
        reply_to_id: draft.reply_to_id,
      })
      .select("*")
      .single();
    if (err || !data) {
      setMessages((list) => list.map((x) => (x.id === draft.id ? { ...x, status: "failed" } : x)));
      setError(portalError(err, "Pesan gagal dikirim."));
      return;
    }
    setMessages((list) => list.map((x) => (x.id === draft.id ? data : x)));
  };

  const send = async () => {
    const text = body.trim();
    if (editing) {
      if (!text && parseAttachments(editing.attachments).length === 0) {
        setError("Pesan tidak boleh kosong. Hapus pesannya jika tidak diperlukan.");
        return;
      }
      if (text === editing.body) {
        setEditing(null);
        setBody("");
        return;
      }
      const target = editing;
      setEditing(null);
      setBody("");
      setMessages((list) => list.map((x) => (x.id === target.id ? { ...x, body: text, edited_at: new Date().toISOString() } : x)));
      const { error: err } = await supabase.from("portal_messages").update({ body: text }).eq("id", target.id);
      if (err) {
        setError(portalError(err, "Pesan gagal diedit."));
        setMessages((list) => list.map((x) => (x.id === target.id ? target : x)));
      }
      return;
    }
    if ((!text && uploads.attachments.length === 0) || uploads.uploading || removed) return;
    setError(null);
    const draft: Msg = {
      id: crypto.randomUUID(),
      conversation_id: conversationId,
      sender_id: me.id,
      kind: "text",
      body: text,
      attachments: uploads.attachments,
      mentions: extractMentions(text, memberPeople),
      reply_to_id: replyTo?.id ?? null,
      story_id: null,
      created_at: new Date().toISOString(),
      edited_at: null,
      deleted_at: null,
      status: "sending",
    };
    if (replyTo) setRefs((r) => ({ ...r, [replyTo.id]: replyTo }));
    known.current.add(draft.id);
    setMessages((list) => [...list, draft]);
    setReactions((r) => ({ ...r, [draft.id]: [] }));
    setBody("");
    setReplyTo(null);
    uploads.reset();
    atBottom.current = true;
    await insert(draft);
  };

  const retry = (m: Msg) => {
    setMessages((list) => list.map((x) => (x.id === m.id ? { ...x, status: "sending" } : x)));
    void insert({ ...m, status: "sending" });
  };

  const remove = async (m: Msg) => {
    setConfirmDelete(null);
    if (m.status === "failed") {
      setMessages((list) => list.filter((x) => x.id !== m.id));
      void removeMedia(supabase, parseAttachments(m.attachments));
      return;
    }
    const before = messages;
    if (editing?.id === m.id) setBody("");
    dropMessage(m.id);
    const { data: kept, error: err } = await supabase.rpc("portal_unsend_message", { p_message: m.id });
    if (err) {
      setError(portalError(err, "Pesan gagal dibatalkan."));
      known.current.add(m.id);
      setMessages(before);
      void loadExtras([m], known.current);
      return;
    }
    // A copy kept for the founder keeps its files; otherwise nothing of the message is left.
    if (!kept) void removeMedia(supabase, parseAttachments(m.attachments));
  };

  const jump = async (id: string) => {
    const flash = () => {
      document.getElementById(`msg-${id}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
      setHighlight(id);
      setTimeout(() => setHighlight((h) => (h === id ? null : h)), 1600);
    };
    if (known.current.has(id)) return flash();
    const target = refs[id];
    const oldest = messages[0];
    if (!target || !oldest) return;
    const { data } = await supabase
      .from("portal_messages")
      .select("*")
      .eq("conversation_id", conversationId)
      .gte("created_at", target.created_at)
      .lt("created_at", oldest.created_at)
      .order("created_at", { ascending: true })
      .limit(500);
    const list = data ?? [];
    setMessages((prev) => [...list, ...prev]);
    void loadExtras(list, new Set([...list.map((m) => m.id), ...known.current]));
    setTimeout(flash, 80);
  };

  const startReply = (m: Msg) => {
    setEditing(null);
    setReplyTo(m);
    input.current?.focus();
  };
  const startEdit = (m: Msg) => {
    setReplyTo(null);
    setEditing(m);
    setBody(m.body);
    input.current?.focus();
  };
  const cancelCompose = () => {
    if (editing) setBody("");
    setEditing(null);
    setReplyTo(null);
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files.length && !removed) uploads.add(e.dataTransfer.files);
  };

  // Read receipts ------------------------------------------------------------------------------------------------

  const othersOf = (m: Msg) => members.filter((x) => x.user_id !== m.sender_id);
  const readersOf = (m: Msg) => othersOf(m).filter((x) => new Date(x.last_read_at).getTime() >= new Date(m.created_at).getTime());
  const receiptOf = (m: Msg): RowProps["receipt"] => {
    if (m.status) return m.status;
    const others = othersOf(m);
    const readers = readersOf(m);
    if (others.length && readers.length === others.length) return "read";
    if (readers.length) return "partial";
    return "sent";
  };
  const lastMine = [...messages].reverse().find((m) => m.sender_id === me.id && m.kind === "text" && !m.deleted_at && !m.status);
  const lastMineReaders = lastMine ? readersOf(lastMine) : [];
  const lastMineIsLatest = lastMine && messages.filter((m) => m.kind === "text").at(-1)?.id === lastMine.id;

  // Render -------------------------------------------------------------------------------------------------------

  if (conv === null) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-10 text-center">
        <p className="text-lg font-bold text-ink-900">Chat tidak ditemukan</p>
        <p className="mt-1 text-sm text-silver-600">Chat ini sudah tidak ada atau Anda bukan anggotanya.</p>
        <Link href="/admin/chat" className="btn-secondary mt-5">
          Kembali ke daftar chat
        </Link>
      </div>
    );
  }

  const typingNames = typing.map((id) => firstName(person(id)));
  const subtitle = typingNames.length ? (
    <span className="font-semibold text-brand-700">
      {isGroup ? `${typingNames.slice(0, 2).join(", ")}${typingNames.length > 2 ? " dkk." : ""} sedang mengetik…` : "sedang mengetik…"}
    </span>
  ) : isGroup ? (
    `${members.length} anggota · ${memberPeople
      .filter((p) => p.id !== me.id)
      .slice(0, 3)
      .map((p) => firstName(p))
      .join(", ")}${members.length > 4 ? ", …" : ""}`
  ) : other ? (
    <span className="inline-flex flex-wrap items-center gap-x-1.5">
      {online(other.id, other.lastSeen) ? (
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          Online
        </span>
      ) : (
        `${other.position ?? "Pegawai"}${other.lastSeen ? ` · aktif ${timeAgo(other.lastSeen, now, tz)}` : ""}`
      )}
      {other.timeZone && other.timeZone !== tz && (
        <>
          <span aria-hidden>·</span>
          <ColleagueTime tz={other.timeZone} compact />
        </>
      )}
    </span>
  ) : (
    ""
  );

  const canSend = (body.trim() || uploads.attachments.length > 0) && !uploads.uploading && !removed;

  return (
    <div
      className="relative flex min-h-0 flex-1 flex-col"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          setDragging(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragging(false);
      }}
      onDrop={onDrop}
    >
      {/* Header */}
      <header className="flex items-center gap-3 border-b border-silver-100 bg-white/80 px-3 py-2.5 backdrop-blur sm:px-4">
        <Link href="/admin/chat" className="-ml-1 flex h-9 w-9 items-center justify-center rounded-full text-ink-800 hover:bg-silver-100 md:hidden" aria-label="Kembali">
          <IArrowLeft className="h-5 w-5" />
        </Link>
        <button type="button" onClick={() => setInfoOpen(true)} className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl py-0.5 pr-2 text-left">
          {conv === undefined ? (
            <span className="h-11 w-11 animate-pulse rounded-full bg-silver-200" />
          ) : isGroup ? (
            <GroupAvatar title={title} size="md" />
          ) : (
            <Avatar person={other} size="md" showOnline className="h-11! w-11!" />
          )}
          <span className="min-w-0 leading-tight">
            <span className="block truncate font-bold text-ink-900">{conv === undefined ? "Memuat…" : title}</span>
            <span className="block truncate text-xs text-silver-500">{subtitle}</span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => setInfoOpen(true)}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-silver-600 hover:bg-silver-100 hover:text-ink-900"
          aria-label="Info chat"
          title="Info chat"
        >
          {isGroup ? <IUsers className="h-5 w-5" /> : <IChevronRight className="h-5 w-5" />}
        </button>
      </header>

      {/* Messages */}
      <div ref={scroller} onScroll={onScroll} className="dot-grid relative min-h-0 flex-1 overflow-y-auto bg-silver-50/60" data-lenis-prevent>
        <div ref={content} className="px-3 py-4 sm:px-5">
          <div ref={topSentinel} />
          {loadingOlder && <p className="py-2 text-center text-xs text-silver-500">Memuat pesan sebelumnya…</p>}

          {conv && !hasMore && (
            <div className="mx-auto mb-6 flex max-w-sm flex-col items-center pt-4 text-center">
              {isGroup ? <GroupAvatar title={title} size="xl" /> : <Avatar person={other} size="xl" />}
              <p className="mt-3 text-lg font-bold text-ink-900">{title}</p>
              <p className="text-sm text-silver-600">
                {isGroup
                  ? `Grup dibuat ${conv.created_by ? `oleh ${conv.created_by === me.id ? "Anda" : firstName(person(conv.created_by))} ` : ""}· ${members.length} anggota`
                  : (other?.position ?? "")}
              </p>
              {!isGroup && other && (
                <Link href={`/admin/people/${other.id}`} className="mt-3 rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-ink-800 shadow-sm ring-1 ring-silver-200 hover:bg-silver-50">
                  Lihat profil
                </Link>
              )}
              <p className="mt-4 rounded-full bg-white/80 px-3 py-1 text-[11px] text-silver-500 ring-1 ring-silver-200">
                Chat internal b&apos;OrderLink · hanya anggota yang bisa membaca
              </p>
            </div>
          )}

          {conv === undefined &&
            Array.from({ length: 5 }, (_, i) => (
              <div key={i} className={`mt-3 flex ${i % 2 ? "justify-end" : ""}`}>
                <span className={`h-10 animate-pulse rounded-[20px] bg-silver-200 ${i % 3 ? "w-48" : "w-64"}`} />
              </div>
            ))}

          {textMessages.map((m, i) => {
            const prev = textMessages[i - 1];
            const next = textMessages[i + 1];
            const newDay = !prev || dayKey(prev.created_at, tz) !== dayKey(m.created_at, tz);
            const sameRun = (a?: Msg, b?: Msg) =>
              Boolean(a && b) &&
              a!.kind === "text" &&
              b!.kind === "text" &&
              a!.sender_id === b!.sender_id &&
              dayKey(a!.created_at, tz) === dayKey(b!.created_at, tz) &&
              Math.abs(new Date(b!.created_at).getTime() - new Date(a!.created_at).getTime()) < RUN_GAP &&
              !b!.story_id;
            const first = !sameRun(prev, m);
            const last = !sameRun(m, next);
            const mine = m.sender_id === me.id;
            const replyMsg = m.reply_to_id ? (messages.find((x) => x.id === m.reply_to_id) ?? refs[m.reply_to_id]) : null;
            const story = m.story_id ? stories[m.story_id] : null;
            const storyAuthor = story ? person(story.author_id) : null;
            const storyLabel = mine
              ? `Anda membalas story ${story?.author_id === me.id ? "Anda" : firstName(storyAuthor)}`
              : story?.author_id === me.id
                ? "Membalas story Anda"
                : "Membalas story";
            return (
              <Fragment key={m.id}>
                {newDay && (
                  <div className="sticky top-1 z-[2] my-4 flex justify-center">
                    <span className="rounded-full bg-white/90 px-3 py-1 text-[11px] font-semibold text-silver-600 shadow-sm ring-1 ring-silver-200 backdrop-blur">
                      {dayLabel(m.created_at, tz, now)}
                    </span>
                  </div>
                )}
                {m.kind === "system" ? (
                  <p className="mx-auto my-3 w-fit max-w-[85%] rounded-full bg-silver-200/60 px-3 py-1 text-center text-[11.5px] text-silver-600">
                    {m.body}
                  </p>
                ) : (
                  <MessageRow
                    m={m}
                    mine={mine}
                    isGroup={isGroup}
                    first={first}
                    last={last}
                    sender={person(m.sender_id)}
                    reply={m.reply_to_id ? replyMsg : undefined}
                    replySender={replyMsg ? person(replyMsg.sender_id) : null}
                    story={m.story_id ? (m.story_id in stories ? story : undefined) : null}
                    storyLabel={storyLabel}
                    reactions={reactions[m.id] ?? []}
                    receipt={receiptOf(m)}
                    highlight={highlight === m.id}
                    onReact={(e) => void react(m, e)}
                    onReply={() => startReply(m)}
                    onEdit={() => startEdit(m)}
                    onDelete={() => (m.status === "failed" ? void remove(m) : setConfirmDelete(m))}
                    onRetry={() => retry(m)}
                    onJump={(id) => void jump(id)}
                    onInfo={() => setReadInfo(m)}
                  />
                )}
                {lastMine?.id === m.id && lastMineIsLatest && (
                  <div className="mt-1 flex justify-end pr-1">
                    {isGroup ? (
                      lastMineReaders.length > 0 && (
                        <button type="button" onClick={() => setReadInfo(m)} className="flex items-center gap-1.5 rounded-full px-1.5 py-0.5 hover:bg-white">
                          <span className="flex -space-x-1.5">
                            {lastMineReaders.slice(0, 5).map((r) => (
                              <Avatar key={r.user_id} person={person(r.user_id)} size="xs" className="ring-2 ring-white rounded-full h-4! w-4! text-[7px]!" />
                            ))}
                          </span>
                          <span className="text-[10.5px] text-silver-500">
                            Dibaca {lastMineReaders.length === othersOf(m).length ? "semua" : `${lastMineReaders.length}/${othersOf(m).length}`}
                          </span>
                        </button>
                      )
                    ) : (
                      lastMineReaders.length > 0 && <span className="text-[10.5px] font-medium text-silver-500">Dibaca</span>
                    )}
                  </div>
                )}
              </Fragment>
            );
          })}

          {typing.length > 0 && (
            <div className="mt-3 flex items-end gap-2">
              <Avatar person={person(typing[0])} size="sm" />
              <span className="flex h-9 items-center gap-1 rounded-[20px] rounded-bl-md bg-white px-4 ring-1 ring-silver-200/80">
                {[0, 1, 2].map((d) => (
                  <span key={d} className="h-1.5 w-1.5 animate-bounce rounded-full bg-silver-400" style={{ animationDelay: `${d * 140}ms` }} />
                ))}
              </span>
            </div>
          )}
        </div>
      </div>

      {newCount > 0 && (
        <button
          type="button"
          onClick={() => toBottom()}
          className="bg-brand-gradient absolute bottom-24 left-1/2 z-10 -translate-x-1/2 rounded-full px-4 py-2 text-xs font-bold text-white shadow-lg"
        >
          ↓ {newCount} pesan baru
        </button>
      )}

      {/* Composer */}
      <footer className="border-t border-silver-100 bg-white px-3 pt-2 pb-3 sm:px-4">
        {removed ? (
          <p className="rounded-2xl bg-silver-100 px-4 py-3 text-center text-sm text-silver-600">
            Anda bukan lagi anggota grup ini, jadi tidak bisa mengirim pesan.
          </p>
        ) : (
          <>
            {(replyTo || editing) && (
              <div className="mb-2 flex items-center gap-3 rounded-2xl border-l-[3px] border-brand-500 bg-silver-50 px-3 py-2">
                {editing ? <IPen className="h-4 w-4 shrink-0 text-brand-600" /> : <IReply className="h-4 w-4 shrink-0 text-brand-600" />}
                <span className="min-w-0 flex-1 text-xs">
                  <span className="block font-semibold text-ink-900">
                    {editing ? "Edit pesan" : `Membalas ${replyTo!.sender_id === me.id ? "diri sendiri" : (person(replyTo!.sender_id)?.name ?? "Akun dihapus")}`}
                  </span>
                  <span className="block truncate text-silver-600">{excerpt((editing ?? replyTo)!)}</span>
                </span>
                <button type="button" onClick={cancelCompose} className="rounded-full p-1 text-silver-500 hover:bg-silver-200 hover:text-ink-900" aria-label="Batal">
                  <IX className="h-4 w-4" />
                </button>
              </div>
            )}
            {uploads.items.length > 0 && !editing && (
              <div className="mb-2 flex gap-2 overflow-x-auto pb-1">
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
            <div className="flex items-end gap-1.5">
              {!editing && (
                <div className="flex items-center pb-1">
                  <button
                    type="button"
                    onClick={() => fileInput.current?.click()}
                    className="flex h-9 w-9 items-center justify-center rounded-full text-silver-600 transition hover:bg-silver-100 hover:text-ink-900"
                    aria-label="Lampirkan foto, video, atau dokumen"
                    title="Lampirkan foto, video, atau dokumen"
                  >
                    <IClip className="h-5 w-5" />
                  </button>
                  <GifButton
                    onPick={uploads.addReady}
                    onUpload={(f) => uploads.add([f], "gif")}
                    className="flex h-9 w-9 items-center justify-center rounded-full text-silver-600 transition hover:bg-silver-100 hover:text-ink-900"
                  />
                </div>
              )}
              <div className="flex min-w-0 flex-1 items-end rounded-[22px] bg-silver-100 pr-1 pl-4 transition focus-within:bg-white focus-within:ring-2 focus-within:ring-brand-200">
                <MentionInput
                  ref={input}
                  value={body}
                  onChange={(v) => {
                    setBody(v);
                    if (v) announceTyping();
                  }}
                  candidates={memberPeople}
                  placeholder={editing ? "Edit pesan…" : isGroup ? "Tulis pesan · @ untuk menyebut" : "Tulis pesan…"}
                  maxLength={4000}
                  maxHeight={180}
                  onEnter={() => void send()}
                  onPasteFiles={(f) => !editing && uploads.add(f)}
                  menuPlacement="top"
                  className="py-2.5 text-[15px]"
                />
                <EmojiButton
                  onPick={(e) => input.current?.insert(e)}
                  className="mb-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-silver-600 hover:bg-silver-200 hover:text-ink-900"
                />
              </div>
              <button
                type="button"
                onClick={() => void send()}
                disabled={!canSend && !editing}
                className="bg-brand-gradient mb-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white shadow-md transition hover:-translate-y-0.5 disabled:translate-y-0 disabled:bg-none disabled:bg-silver-200 disabled:text-silver-400 disabled:shadow-none"
                aria-label={editing ? "Simpan" : "Kirim"}
              >
                {editing ? <ICheck className="h-5 w-5" /> : <ISend className="h-5 w-5" />}
              </button>
            </div>
            {(error || uploads.notice) && (
              <p className="mt-1.5 px-2 text-xs text-red-600">
                {error ?? uploads.notice}
                {error && (
                  <button type="button" onClick={() => setError(null)} className="ml-2 font-semibold underline">
                    Tutup
                  </button>
                )}
              </p>
            )}
            <input
              ref={fileInput}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) uploads.add(e.target.files);
                e.target.value = "";
              }}
            />
          </>
        )}
      </footer>

      {dragging && !removed && (
        <div className="pointer-events-none absolute inset-2 z-20 flex items-center justify-center rounded-[24px] border-2 border-dashed border-brand-400 bg-white/85 backdrop-blur-sm">
          <p className="text-sm font-semibold text-ink-900">Lepaskan untuk melampirkan file</p>
        </div>
      )}

      <Modal
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        title="Batal kirim pesan?"
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setConfirmDelete(null)} className="btn-secondary">
              Batal
            </button>
            <button type="button" onClick={() => confirmDelete && void remove(confirmDelete)} className="btn-primary bg-red-600 hover:bg-red-700">
              Batal kirim
            </button>
          </div>
        }
      >
        <p className="p-5 text-sm text-silver-600">Pesan dan lampirannya hilang dari chat ini tanpa jejak. Ini tidak bisa diurungkan.</p>
      </Modal>

      <Modal open={Boolean(readInfo)} onClose={() => setReadInfo(null)} title="Info dibaca" size="sm">
        {readInfo && (
          <div className="space-y-4 p-4">
            {(
              [
                ["Dibaca", readersOf(readInfo)],
                ["Belum dibaca", othersOf(readInfo).filter((x) => !readersOf(readInfo).includes(x))],
              ] as const
            ).map(([label, list]) => (
              <div key={label}>
                <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-silver-500">
                  {label === "Dibaca" ? <ICheckDouble className="h-4 w-4 text-brand-600" /> : <ICheck className="h-4 w-4" />}
                  {label} · {list.length}
                </p>
                <ul className="space-y-1">
                  {list.map((x) => {
                    const p = person(x.user_id);
                    return (
                      <li key={x.user_id} className="flex items-center gap-3 rounded-2xl px-2 py-1.5">
                        <Avatar person={p} size="sm" />
                        <span className="min-w-0 flex-1 leading-tight">
                          <span className="block truncate text-sm font-semibold text-ink-900">{p?.name ?? "Akun dihapus"}</span>
                          <span className="block truncate text-xs text-silver-500">{p?.position ?? ""}</span>
                        </span>
                      </li>
                    );
                  })}
                  {list.length === 0 && <li className="px-2 text-sm text-silver-500">Belum ada.</li>}
                </ul>
              </div>
            ))}
          </div>
        )}
      </Modal>

      {conv && (
        <ChatInfo
          open={infoOpen}
          onClose={() => setInfoOpen(false)}
          conversation={conv}
          members={members}
          other={other}
          myRole={myRole}
          onChanged={() => {
            void loadMeta();
            onActivityRef.current();
          }}
        />
      )}
    </div>
  );
}
