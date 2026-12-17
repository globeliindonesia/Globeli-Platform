"use client";

import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/portal/avatar";
import { ICheck, IPlus, ITrash } from "@/components/portal/icons";
import { usePortal } from "@/components/portal/portal-context";
import { useTimeZone } from "@/components/portal/time";
import { meetError } from "@/lib/portal/meet";
import { channelTopic, formatDate, formatDateTime } from "@/lib/portal/shared";
import type { PortalMeetingItem } from "@/types/database";

const KINDS = {
  decision: { label: "Keputusan", empty: "Belum ada keputusan.", tone: "bg-emerald-50 text-emerald-700" },
  action: { label: "Tindak lanjut", empty: "Belum ada tindak lanjut.", tone: "bg-brand-50 text-brand-700" },
  note: { label: "Catatan", empty: "Belum ada catatan.", tone: "bg-sky-50 text-sky-700" },
} as const;
type Kind = keyof typeof KINDS;

/**
 * Minutes of a meeting: a summary plus decisions, action items (assignee, due date, done) and notes. Hosts, co-hosts
 * and pimpinan edit; an assignee can tick their own action item. Live for everyone viewing the meeting.
 */
export function Minutes({
  meetingId,
  summary,
  summaryUpdatedAt,
  summaryBy,
  members,
  canManage,
  dark = false,
}: {
  meetingId: string;
  summary: string;
  summaryUpdatedAt: string | null;
  summaryBy: string | null;
  members: string[];
  canManage: boolean;
  dark?: boolean;
}) {
  const { supabase, me, person } = usePortal();
  const tz = useTimeZone();
  const [items, setItems] = useState<PortalMeetingItem[]>([]);
  const [text, setText] = useState(summary);
  const [savedText, setSavedText] = useState(summary);
  // Last saved summary, read in the realtime callback: a live update replaces the text only if there is no draft.
  const savedTextRef = useRef(summary);
  const [savedAt, setSavedAt] = useState(summaryUpdatedAt);
  const [savedBy, setSavedBy] = useState(summaryBy);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [kind, setKind] = useState<Kind>("decision");
  const [body, setBody] = useState("");
  const [assignee, setAssignee] = useState("");
  const [due, setDue] = useState("");

  useEffect(() => {
    let active = true;
    const load = () =>
      supabase
        .from("portal_meeting_items")
        .select("*")
        .eq("meeting_id", meetingId)
        .order("created_at")
        .then(({ data }) => {
          if (active) setItems(data ?? []);
        });
    void load();
    const channel = supabase
      .channel(channelTopic(`meet-items-${meetingId}`))
      .on("postgres_changes", { event: "*", schema: "public", table: "portal_meeting_items", filter: `meeting_id=eq.${meetingId}` }, () => void load())
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "portal_meetings", filter: `id=eq.${meetingId}` }, (payload) => {
        const row = payload.new as { summary?: string; summary_updated_at?: string | null; summary_updated_by?: string | null };
        if (typeof row.summary === "string") {
          setSavedText(row.summary);
          setSavedAt(row.summary_updated_at ?? null);
          setSavedBy(row.summary_updated_by ?? null);
          setText((cur) => (cur === savedTextRef.current ? row.summary! : cur));
          savedTextRef.current = row.summary;
        }
      })
      .subscribe();
    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [supabase, meetingId]);

  const saveSummary = async () => {
    setSaving(true);
    setError(null);
    const { error: err } = await supabase.rpc("portal_meet_save_summary", { p_meeting: meetingId, p_summary: text });
    setSaving(false);
    if (err) return setError(meetError(err));
    savedTextRef.current = text;
    setSavedText(text);
    setSavedAt(new Date().toISOString());
    setSavedBy(me.id);
  };

  const add = async () => {
    if (!body.trim()) return;
    setError(null);
    const { error: err } = await supabase.from("portal_meeting_items").insert({
      meeting_id: meetingId,
      kind,
      body: body.trim(),
      assignee_id: kind === "action" && assignee ? assignee : null,
      due_date: kind === "action" && due ? due : null,
      created_by: me.id,
    });
    if (err) return setError(meetError(err));
    setBody("");
    setAssignee("");
    setDue("");
  };

  const toggle = async (item: PortalMeetingItem) => {
    setItems((list) => list.map((x) => (x.id === item.id ? { ...x, done: !x.done } : x)));
    const { error: err } = await supabase.from("portal_meeting_items").update({ done: !item.done }).eq("id", item.id);
    if (err) setError(meetError(err));
  };

  const remove = async (item: PortalMeetingItem) => {
    if (!confirm("Hapus poin ini?")) return;
    setItems((list) => list.filter((x) => x.id !== item.id));
    await supabase.from("portal_meeting_items").delete().eq("id", item.id);
  };

  const ink = dark ? "text-white" : "text-ink-900";
  const sub = dark ? "text-white/60" : "text-silver-600";
  const ring = dark ? "bg-white/5 ring-white/10" : "bg-white ring-silver-200";

  return (
    <div className="space-y-5">
      <div>
        <h3 className={`mb-2 text-sm font-semibold ${ink}`}>Ringkasan / notulen</h3>
        {canManage ? (
          <>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={6}
              maxLength={20000}
              placeholder="Tulis ringkasan pembahasan, hasil rapat, dan hal penting lainnya…"
              className={`input min-h-32 ${dark ? "!bg-white/10 !text-white !ring-white/15 placeholder:!text-white/40" : ""}`}
            />
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <button type="button" onClick={() => void saveSummary()} disabled={saving || text === savedText} className="btn-primary !py-2 text-sm">
                {saving ? "Menyimpan…" : "Simpan ringkasan"}
              </button>
              {savedAt && (
                <span className={`text-xs ${sub}`}>
                  Terakhir disimpan {formatDateTime(savedAt, tz)}
                  {savedBy ? ` oleh ${person(savedBy)?.name ?? "-"}` : ""}
                </span>
              )}
            </div>
          </>
        ) : savedText ? (
          <p className={`rounded-2xl p-4 text-sm leading-relaxed whitespace-pre-wrap ring-1 ${ring} ${dark ? "text-white/90" : "text-ink-800"}`}>{savedText}</p>
        ) : (
          <p className={`text-sm ${sub}`}>Belum ada ringkasan.</p>
        )}
      </div>

      {(Object.keys(KINDS) as Kind[]).map((k) => {
        const list = items.filter((x) => x.kind === k);
        return (
          <div key={k}>
            <h3 className={`mb-2 flex items-center gap-2 text-sm font-semibold ${ink}`}>
              <span className={`rounded-full px-2 py-0.5 text-[11px] ${KINDS[k].tone}`}>{list.length}</span>
              {KINDS[k].label}
            </h3>
            {list.length === 0 ? (
              <p className={`text-sm ${sub}`}>{KINDS[k].empty}</p>
            ) : (
              <ul className="space-y-2">
                {list.map((item) => {
                  const who = person(item.assignee_id);
                  const canTick = canManage || item.assignee_id === me.id;
                  return (
                    <li key={item.id} className={`group flex items-start gap-3 rounded-2xl px-3.5 py-3 ring-1 ${ring}`}>
                      {k === "action" ? (
                        <button
                          type="button"
                          onClick={() => canTick && void toggle(item)}
                          disabled={!canTick}
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md ring-1 transition ${
                            item.done ? "bg-emerald-500 text-white ring-emerald-500" : dark ? "ring-white/30" : "ring-silver-300"
                          }`}
                          aria-label={item.done ? "Tandai belum selesai" : "Tandai selesai"}
                        >
                          {item.done && <ICheck className="h-3.5 w-3.5" />}
                        </button>
                      ) : (
                        <span className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${k === "decision" ? "bg-emerald-500" : "bg-sky-500"}`} />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className={`text-sm leading-relaxed break-words ${item.done ? "line-through opacity-60" : ""} ${dark ? "text-white/90" : "text-ink-800"}`}>
                          {item.body}
                        </p>
                        {k === "action" && (who || item.due_date) && (
                          <p className={`mt-1 flex flex-wrap items-center gap-2 text-xs ${sub}`}>
                            {who && (
                              <span className="inline-flex items-center gap-1.5">
                                <Avatar person={who} size="xs" />
                                {who.name}
                              </span>
                            )}
                            {item.due_date && <span>Tenggat {formatDate(item.due_date, { day: "numeric", month: "short", year: "numeric" })}</span>}
                          </p>
                        )}
                      </div>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => void remove(item)}
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full opacity-0 transition group-hover:opacity-100 focus:opacity-100 ${
                            dark ? "text-white/60 hover:bg-white/10" : "text-silver-500 hover:bg-silver-100"
                          }`}
                          aria-label="Hapus"
                        >
                          <ITrash className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}

      {canManage && (
        <div className={`space-y-2 rounded-2xl p-3 ring-1 ${ring}`}>
          <div className="flex flex-wrap gap-1">
            {(Object.keys(KINDS) as Kind[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setKind(k)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  kind === k ? (dark ? "bg-white text-ink-900" : "bg-ink-900 text-white") : dark ? "text-white/70 hover:bg-white/10" : "text-silver-600 hover:bg-silver-100"
                }`}
              >
                {KINDS[k].label}
              </button>
            ))}
          </div>
          <input
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void add();
              }
            }}
            maxLength={1000}
            placeholder={kind === "decision" ? "Keputusan yang disepakati…" : kind === "action" ? "Tugas yang harus dikerjakan…" : "Catatan…"}
            className={`input ${dark ? "!bg-white/10 !text-white !ring-white/15 placeholder:!text-white/40" : ""}`}
          />
          {kind === "action" && (
            <div className="grid gap-2 sm:grid-cols-2">
              <select value={assignee} onChange={(e) => setAssignee(e.target.value)} className={`input ${dark ? "!bg-white/10 !text-white !ring-white/15" : ""}`}>
                <option value="">Penanggung jawab (opsional)</option>
                {members.map((id) => (
                  <option key={id} value={id}>
                    {person(id)?.name ?? "-"}
                  </option>
                ))}
              </select>
              <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className={`input ${dark ? "!bg-white/10 !text-white !ring-white/15" : ""}`} />
            </div>
          )}
          <button type="button" onClick={() => void add()} disabled={!body.trim()} className="btn-secondary !py-2 text-sm">
            <IPlus className="h-4 w-4" />
            Tambah
          </button>
        </div>
      )}
      {error && <p className="text-sm font-medium text-red-500">{error}</p>}
    </div>
  );
}
