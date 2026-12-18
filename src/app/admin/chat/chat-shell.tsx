"use client";

import Link from "next/link";
import { useRouter, useSelectedLayoutSegment } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Avatar } from "@/components/portal/avatar";
import { IChat, IPlus, ISearch, IUsers } from "@/components/portal/icons";
import { Modal } from "@/components/portal/modal";
import { PeoplePicker } from "@/components/portal/people-picker";
import { usePortal } from "@/components/portal/portal-context";
import { useIsOnline } from "@/components/portal/presence";
import { useNow, useTimeZone } from "@/components/portal/time";
import { channelTopic, dayKey, formatTime, portalError, timeAgo, type PortalPerson } from "@/lib/portal/shared";
import { GroupAvatar } from "./group-avatar";
import { ChatThread } from "./thread";

export type ConversationRow = {
  id: string;
  kind: string;
  title: string | null;
  last_message_at: string;
  other_user_id: string | null;
  member_count: number;
  unread_count: number;
  last_body: string | null;
  last_kind: string | null;
  last_sender_id: string | null;
  last_attachment_kind: string | null;
  last_deleted: boolean | null;
};

function preview(c: ConversationRow, me: string, person: (id: string | null) => PortalPerson | null) {
  if (!c.last_kind) return c.kind === "group" ? "Grup dibuat" : "Mulai percakapan";
  if (c.last_kind === "system") return c.last_body ?? "";
  const who = c.last_sender_id === me ? "Anda: " : c.kind === "group" ? `${person(c.last_sender_id)?.name.split(" ")[0] ?? "Seseorang"}: ` : "";
  if (c.last_deleted) return `${who}Pesan dihapus`;
  if (c.last_body) return who + c.last_body;
  const label = { image: "📷 Foto", video: "🎬 Video", gif: "GIF", file: "📎 Dokumen" }[c.last_attachment_kind ?? ""] ?? "Lampiran";
  return who + label;
}

function NewChat({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { people, me, supabase } = usePortal();
  const router = useRouter();
  const [tab, setTab] = useState<"direct" | "group">("direct");
  const [query, setQuery] = useState("");
  const [title, setTitle] = useState("");
  const [members, setMembers] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const q = query.trim().toLowerCase();
  const list = people.filter(
    (p) => p.id !== me.id && (!q || [p.name, p.code, p.position, p.email].some((v) => v?.toLowerCase().includes(q))),
  );

  const direct = async (id: string) => {
    setBusy(true);
    const { data, error: err } = await supabase.rpc("portal_open_direct", { p_other: id });
    setBusy(false);
    if (err || !data) return setError(portalError(err, "Gagal membuka chat."));
    onClose();
    router.push(`/admin/chat/${data}`);
  };
  const group = async () => {
    setBusy(true);
    setError(null);
    const { data, error: err } = await supabase.rpc("portal_create_group", { p_title: title.trim(), p_members: members });
    setBusy(false);
    if (err || !data) return setError(portalError(err, "Gagal membuat grup."));
    setTitle("");
    setMembers([]);
    onClose();
    router.push(`/admin/chat/${data}`);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Pesan baru"
      footer={
        tab === "group" ? (
          <button
            type="button"
            onClick={group}
            disabled={busy || !title.trim() || members.length === 0}
            className="btn-accent w-full"
          >
            {busy ? "Membuat…" : `Buat grup${members.length ? ` (${members.length + 1} orang)` : ""}`}
          </button>
        ) : undefined
      }
    >
      <div className="space-y-4 p-4">
        <div className="grid grid-cols-2 gap-1 rounded-full bg-silver-100 p-1">
          {(
            [
              ["direct", "Pesan langsung", IChat],
              ["group", "Grup baru", IUsers],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`inline-flex items-center justify-center gap-2 rounded-full py-2 text-sm font-semibold transition ${
                tab === key ? "bg-white text-ink-900 shadow-sm" : "text-silver-600"
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        {tab === "direct" ? (
          <>
            <div className="relative">
              <ISearch className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-silver-500" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="input rounded-full pl-10"
                placeholder="Cari nama atau jabatan"
                autoFocus
              />
            </div>
            <ul className="max-h-[50vh] space-y-0.5 overflow-y-auto" data-lenis-prevent>
              {list.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => direct(p.id)}
                    className="flex w-full items-center gap-3 rounded-2xl px-2.5 py-2 text-left hover:bg-silver-50"
                  >
                    <Avatar person={p} size="md" showOnline />
                    <span className="min-w-0 leading-tight">
                      <span className="block truncate text-sm font-semibold text-ink-900">{p.name}</span>
                      <span className="block truncate text-xs text-silver-500">{p.position ?? "Pegawai"}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <label className="block">
              <span className="label">Nama grup</span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} className="input" placeholder="mis. Tim Operasional" />
            </label>
            <PeoplePicker selected={members} onChange={setMembers} height="h-64" />
          </>
        )}
      </div>
    </Modal>
  );
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Two panes: chat list + open conversation (one pane at a time on phones). Rendered by the chat layout so the list
 * stays mounted while switching chats; the open chat comes from the URL segment.
 */
export function ChatShell() {
  const tz = useTimeZone();
  const now = useNow(60_000);
  const online = useIsOnline();
  const segment = useSelectedLayoutSegment();
  const activeId = segment && UUID.test(segment) ? segment : null;
  const { supabase, me, person } = usePortal();
  const [list, setList] = useState<ConversationRow[] | null>(null);
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.rpc("portal_conversation_list");
    setList((data ?? []) as ConversationRow[]);
  }, [supabase]);
  const reload = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void load(), 250);
  }, [load]);

  useEffect(() => {
    let cancelled = false;
    void supabase.rpc("portal_conversation_list").then(({ data }) => {
      if (!cancelled) setList((data ?? []) as ConversationRow[]);
    });
    const channel = supabase
      .channel(channelTopic("chat-list"))
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "portal_messages" }, reload)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "portal_messages" }, reload)
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "portal_messages" }, reload)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "portal_conversation_members", filter: `user_id=eq.${me.id}` },
        reload,
      )
      .subscribe();
    const onFocus = () => reload();
    window.addEventListener("focus", onFocus);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", onFocus);
      void supabase.removeChannel(channel);
    };
  }, [supabase, me.id, reload]);

  const titled = useMemo(
    () =>
      (list ?? [])
        .filter((c) => c.kind === "group" || c.last_kind || c.id === activeId)
        .map((c) => {
          const other = c.kind === "direct" ? person(c.other_user_id) : null;
          return { ...c, other, name: c.kind === "group" ? (c.title ?? "Grup") : (other?.name ?? "Akun dihapus") };
        }),
    [list, person, activeId],
  );
  const q = query.trim().toLowerCase();
  const shown = q ? titled.filter((c) => c.name.toLowerCase().includes(q)) : titled;
  const today = dayKey(now, tz);

  return (
    <div className="card-float mx-auto flex h-[calc(100dvh-7.5rem)] min-h-[520px] max-w-6xl overflow-hidden rounded-[28px] sm:h-[calc(100dvh-8.5rem)]">
      <aside className={`flex w-full shrink-0 flex-col border-r border-silver-100 md:w-[340px] ${activeId ? "hidden md:flex" : "flex"}`}>
        <div className="space-y-3 border-b border-silver-100 p-4">
          <div className="flex items-center justify-between">
            <h1 className="text-xl font-bold text-ink-900">Chat</h1>
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="bg-brand-gradient flex h-10 w-10 items-center justify-center rounded-full text-white shadow-md transition hover:-translate-y-0.5"
              aria-label="Pesan baru"
              title="Pesan baru"
            >
              <IPlus className="h-5 w-5" />
            </button>
          </div>
          <div className="relative">
            <ISearch className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-silver-500" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-10 w-full rounded-full bg-silver-100 pr-4 pl-10 text-sm text-ink-800 outline-none placeholder:text-silver-500 focus:bg-white focus:ring-2 focus:ring-brand-200"
              placeholder="Cari chat"
            />
          </div>
        </div>
        <ul className="min-h-0 flex-1 overflow-y-auto p-2" data-lenis-prevent>
          {list === null &&
            Array.from({ length: 6 }, (_, i) => (
              <li key={i} className="flex items-center gap-3 px-3 py-3">
                <span className="h-11 w-11 animate-pulse rounded-full bg-silver-200" />
                <span className="flex-1 space-y-2">
                  <span className="block h-3 w-1/2 animate-pulse rounded bg-silver-200" />
                  <span className="block h-3 w-3/4 animate-pulse rounded bg-silver-100" />
                </span>
              </li>
            ))}
          {list !== null && shown.length === 0 && (
            <li className="px-6 py-12 text-center">
              <p className="font-semibold text-ink-900">{q ? "Tidak ditemukan" : "Belum ada chat"}</p>
              <p className="mt-1 text-sm text-silver-600">Mulai obrolan dengan rekan atau buat grup tim.</p>
              <button type="button" onClick={() => setCreating(true)} className="btn-primary mt-4">
                <IPlus className="h-4 w-4" />
                Pesan baru
              </button>
            </li>
          )}
          {shown.map((c) => {
            const active = c.id === activeId;
            const unread = c.unread_count > 0 && !active;
            return (
              <li key={c.id}>
                <Link
                  href={`/admin/chat/${c.id}`}
                  className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 transition ${active ? "bg-silver-100" : "hover:bg-silver-50"}`}
                >
                  {c.kind === "group" ? <GroupAvatar title={c.name} size="lg" /> : <Avatar person={c.other} size="lg" showOnline />}
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-2">
                      <span className={`truncate text-sm ${unread ? "font-bold text-ink-900" : "font-semibold text-ink-900"}`}>{c.name}</span>
                      <span className={`ml-auto shrink-0 text-[11px] ${unread ? "font-semibold text-brand-700" : "text-silver-500"}`}>
                        {c.last_kind ? (dayKey(c.last_message_at, tz) === today ? formatTime(c.last_message_at, tz) : timeAgo(c.last_message_at, now, tz)) : ""}
                      </span>
                    </span>
                    <span className="mt-0.5 flex items-center gap-2">
                      <span className={`truncate text-[13px] ${unread ? "font-semibold text-ink-800" : "text-silver-500"}`}>
                        {preview(c, me.id, person)}
                      </span>
                      {unread && (
                        <span className="bg-brand-gradient ml-auto flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] font-bold text-white">
                          {c.unread_count > 99 ? "99+" : c.unread_count}
                        </span>
                      )}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </aside>

      <section className={`min-w-0 flex-1 flex-col ${activeId ? "flex" : "hidden md:flex"}`}>
        {activeId ? (
          <ChatThread key={activeId} conversationId={activeId} onActivity={reload} />
        ) : (
          <div className="dot-grid flex flex-1 flex-col items-center justify-center p-10 text-center">
            <span className="bg-brand-gradient flex h-16 w-16 items-center justify-center rounded-3xl text-white shadow-lg">
              <IChat className="h-8 w-8" />
            </span>
            <p className="mt-5 text-lg font-bold text-ink-900">Chat kantor b&apos;OrderLink</p>
            <p className="mt-1 max-w-sm text-sm text-silver-600">
              Pilih percakapan atau mulai yang baru. Kirim foto, video, dokumen, GIF, balas pesan tertentu, dan sebut rekan dengan @.
            </p>
            <button type="button" onClick={() => setCreating(true)} className="btn-primary mt-5">
              <IPlus className="h-4 w-4" />
              Pesan baru
            </button>
            <p className="mt-6 text-xs text-silver-500">
              {(list ?? []).filter((c) => c.kind === "direct" && online(c.other_user_id, person(c.other_user_id)?.lastSeen)).length} rekan dari chat Anda sedang online
            </p>
          </div>
        )}
      </section>
      <NewChat open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}
