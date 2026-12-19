"use client";

import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/portal/avatar";
import { IClip, ISend, ITrash } from "@/components/portal/icons";
import { AttachmentGallery, PendingTile, parseAttachments, removeMedia } from "@/components/portal/media";
import { usePortal } from "@/components/portal/portal-context";
import { useTimeZone } from "@/components/portal/time";
import { useUploads } from "@/components/portal/use-uploads";
import { channelTopic, dayKey, formatDate, formatTime } from "@/lib/portal/shared";
import { workError } from "@/lib/portal/work";
import type { PortalWorkMessage } from "@/types/database";

/**
 * Department chat (members + Executive Lead), shown on the overview and beside the work room. Files go to
 * portal-media under work/<department>/<me>/. Authors and the department's leaders delete messages.
 */
export function DeptChat({
  departmentId,
  canModerate,
  dark = false,
  onNew,
  className = "",
}: {
  departmentId: string;
  canModerate: boolean;
  dark?: boolean;
  onNew?: () => void;
  className?: string;
}) {
  const { supabase, me, person } = usePortal();
  const tz = useTimeZone();
  const [messages, setMessages] = useState<PortalWorkMessage[] | null>(null);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const uploads = useUploads(`work/${departmentId}/${me.id}/`, 10);
  const fileRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const onNewRef = useRef(onNew);
  useEffect(() => {
    onNewRef.current = onNew;
  }, [onNew]);

  useEffect(() => {
    let active = true;
    void supabase
      .from("portal_work_messages")
      .select("*")
      .eq("department_id", departmentId)
      .order("created_at", { ascending: false })
      .limit(200)
      .then(({ data }) => {
        if (active) setMessages((data ?? []).reverse());
      });
    const channel = supabase
      .channel(channelTopic(`work-chat-${departmentId}`))
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "portal_work_messages", filter: `department_id=eq.${departmentId}` }, (payload) => {
        const row = payload.new as PortalWorkMessage;
        setMessages((list) => {
          const cur = list ?? [];
          if (cur.some((x) => x.id === row.id)) return cur;
          if (row.author_id !== me.id) onNewRef.current?.();
          return [...cur, row];
        });
      })
      // DELETE payloads carry only the id and can't be filtered: drop the id if it is ours.
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "portal_work_messages" }, (payload) => {
        const id = (payload.old as { id?: string }).id;
        if (id) setMessages((list) => list?.filter((x) => x.id !== id) ?? list);
      })
      .subscribe();
    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [supabase, departmentId, me.id]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages?.length]);

  const send = async () => {
    const text = body.trim();
    if ((!text && uploads.attachments.length === 0) || uploads.uploading || sending) return;
    setSending(true);
    setError(null);
    const { data, error: err } = await supabase
      .from("portal_work_messages")
      .insert({ department_id: departmentId, author_id: me.id, body: text, attachments: uploads.attachments })
      .select("*")
      .single();
    setSending(false);
    if (err) return setError(workError(err, "Pesan gagal terkirim."));
    setBody("");
    uploads.reset();
    if (data) setMessages((list) => (list?.some((x) => x.id === data.id) ? list : [...(list ?? []), data]));
  };

  const remove = async (m: PortalWorkMessage) => {
    if (!confirm("Hapus pesan ini untuk semua anggota?")) return;
    const { error: err } = await supabase.from("portal_work_messages").delete().eq("id", m.id);
    if (err) return setError(workError(err));
    setMessages((list) => list?.filter((x) => x.id !== m.id) ?? list);
    // Only the author owns the files in storage (portal-media: write = own folder).
    if (m.author_id === me.id) void removeMedia(supabase, parseAttachments(m.attachments));
  };

  const muted = dark ? "text-white/50" : "text-silver-500";
  return (
    <div className={`flex min-h-0 flex-col ${className}`}>
      <div ref={listRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3" data-lenis-prevent>
        {messages === null ? (
          <p className={`py-8 text-center text-sm ${muted}`}>Memuat…</p>
        ) : messages.length === 0 ? (
          <p className={`py-8 text-center text-sm ${muted}`}>Belum ada pesan. Diskusi di sini hanya untuk anggota departemen.</p>
        ) : (
          messages.map((m, i) => {
            const author = person(m.author_id);
            const mine = m.author_id === me.id;
            const prev = messages[i - 1];
            const newDay = !prev || dayKey(prev.created_at, tz) !== dayKey(m.created_at, tz);
            const grouped = !newDay && prev && prev.author_id === m.author_id && new Date(m.created_at).getTime() - new Date(prev.created_at).getTime() < 120000;
            const files = parseAttachments(m.attachments);
            return (
              <div key={m.id}>
                {newDay && (
                  <p className={`my-2 text-center text-[11px] font-semibold ${muted}`}>{formatDate(m.created_at, { weekday: "long" }, tz)}</p>
                )}
                <div className={`group flex gap-2.5 ${grouped ? "-mt-1.5" : ""}`}>
                  <span className="w-8 shrink-0">{!grouped && <Avatar person={author} size="sm" />}</span>
                  <div className="min-w-0 flex-1">
                    {!grouped && (
                      <p className="flex items-baseline gap-2 text-xs">
                        <span className={`font-semibold ${dark ? "text-white" : "text-ink-900"}`}>{mine ? "Anda" : (author?.name ?? "Akun dihapus")}</span>
                        <span className={muted}>{formatTime(m.created_at, tz)}</span>
                      </p>
                    )}
                    {m.body && <p className={`text-sm leading-relaxed break-words whitespace-pre-wrap ${dark ? "text-white/90" : "text-ink-800"}`}>{m.body}</p>}
                    {files.length > 0 && (
                      <div className="mt-1.5 max-w-sm">
                        <AttachmentGallery items={files} compact dark={dark} />
                      </div>
                    )}
                  </div>
                  {(mine || canModerate) && (
                    <button
                      type="button"
                      onClick={() => void remove(m)}
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full opacity-0 transition group-hover:opacity-100 focus:opacity-100 ${
                        dark ? "text-white/60 hover:bg-white/10" : "text-silver-500 hover:bg-silver-100"
                      }`}
                      aria-label="Hapus pesan"
                    >
                      <ITrash className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
      <div className={`border-t p-3 ${dark ? "border-white/10" : "border-silver-100"}`}>
        {uploads.items.length > 0 && (
          <div className="mb-2 flex gap-2 overflow-x-auto pb-1">
            {uploads.items.map((u) => (
              <PendingTile key={u.id} file={u} preview={u.preview} busy={u.status === "uploading"} error={u.error} onRemove={() => uploads.remove(u.id)} />
            ))}
          </div>
        )}
        {(uploads.notice || error) && <p className="mb-2 text-xs font-medium text-red-500">{error ?? uploads.notice}</p>}
        <div className={`flex items-end gap-2 rounded-[22px] p-1.5 ${dark ? "bg-white/10" : "bg-silver-100"}`}>
          <input
            ref={fileRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) uploads.add(e.target.files);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition ${dark ? "text-white/80 hover:bg-white/10" : "text-silver-600 hover:bg-white"}`}
            aria-label="Lampirkan file"
          >
            <IClip className="h-5 w-5" />
          </button>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void send();
              }
            }}
            rows={1}
            maxLength={4000}
            placeholder="Tulis ke departemen…"
            className={`max-h-32 min-h-9 flex-1 resize-none bg-transparent px-1 py-2 text-sm outline-none ${dark ? "text-white placeholder:text-white/40" : "text-ink-900 placeholder:text-silver-500"}`}
          />
          <button
            type="button"
            onClick={() => void send()}
            disabled={sending || uploads.uploading || (!body.trim() && uploads.attachments.length === 0)}
            className="bg-brand-gradient flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white transition disabled:opacity-40"
            aria-label="Kirim"
          >
            <ISend className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
