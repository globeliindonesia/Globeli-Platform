"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Avatar } from "@/components/portal/avatar";
import { ICheck, ICheckSquare, IClip, IHistory, ILink, IPlus, ISend, ITrash, IX } from "@/components/portal/icons";
import { AttachmentGallery, PendingTile, parseAttachments, removeMedia, uploadMedia, type Attachment } from "@/components/portal/media";
import { usePortal } from "@/components/portal/portal-context";
import { useMounted } from "@/components/portal/use-mounted";
import { useTimeZone } from "@/components/portal/time";
import { useUploads } from "@/components/portal/use-uploads";
import { PORTAL_MEDIA_BUCKET, channelTopic, formatDateTime } from "@/lib/portal/shared";
import { CATEGORY, COLOR, PRIORITIES, PRIORITY, SUBMISSION, durationLabel, taskCode, workError, type SubmissionStatus } from "@/lib/portal/work";
import type { PortalTask, PortalTaskActivity, PortalTaskChecklistItem, PortalTaskComment, PortalTaskSubmission } from "@/types/database";
import { Chip } from "../../../workspace-ui";
import type { BoardContext } from "./board";
import { MemberChecklist, fromLocalInput, toLocalInput } from "./new-task";

type Detail = {
  task: PortalTask & { assignees: string[] };
  checklist: PortalTaskChecklistItem[];
  comments: PortalTaskComment[];
  submissions: PortalTaskSubmission[];
  activity: PortalTaskActivity[];
};

const FIELD_LABELS: Record<string, string> = {
  title: "judul",
  description: "deskripsi",
  priority: "prioritas",
  labels: "label",
  start_date: "tanggal mulai",
  due_at: "tenggat",
  estimate_minutes: "estimasi",
  attachments: "lampiran",
};

/** Full task view: details, people, checklist, files, results with review, discussion and history. */
export function TaskDialog({ taskId, ctx, onClose }: { taskId: string; ctx: BoardContext; onClose: () => void }) {
  const { supabase, me, person } = usePortal();
  const mounted = useMounted();
  const tz = useTimeZone();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const project = ctx.data.project;

  const load = useCallback(async () => {
    const [{ data: task }, { data: checklist }, { data: comments }, { data: submissions }, { data: activity }] = await Promise.all([
      supabase.from("portal_tasks").select("*, assignees:portal_task_assignees(user_id)").eq("id", taskId).maybeSingle(),
      supabase.from("portal_task_checklist").select("*").eq("task_id", taskId).order("sort_order").order("created_at"),
      supabase.from("portal_task_comments").select("*").eq("task_id", taskId).order("created_at").limit(500),
      supabase.from("portal_task_submissions").select("*").eq("task_id", taskId).order("created_at", { ascending: false }),
      supabase.from("portal_task_activity").select("*").eq("task_id", taskId).order("created_at", { ascending: false }).limit(100),
    ]);
    if (!task) {
      setMissing(true);
      return;
    }
    const { assignees, ...rest } = task;
    setDetail({
      task: { ...rest, assignees: (assignees ?? []).map((a) => a.user_id) },
      checklist: checklist ?? [],
      comments: comments ?? [],
      submissions: submissions ?? [],
      activity: activity ?? [],
    });
  }, [supabase, taskId]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const later = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void load(), 250);
    };
    const first = setTimeout(() => void load(), 0);
    const filter = `task_id=eq.${taskId}`;
    const channel = supabase
      .channel(channelTopic(`task-${taskId}`))
      .on("postgres_changes", { event: "*", schema: "public", table: "portal_tasks", filter: `id=eq.${taskId}` }, later)
      .on("postgres_changes", { event: "*", schema: "public", table: "portal_task_checklist", filter }, later)
      .on("postgres_changes", { event: "*", schema: "public", table: "portal_task_comments", filter }, later)
      .on("postgres_changes", { event: "*", schema: "public", table: "portal_task_submissions", filter }, later)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "portal_task_activity", filter }, later)
      .on("postgres_changes", { event: "*", schema: "public", table: "portal_task_assignees", filter }, later)
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "portal_task_checklist" }, later)
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "portal_task_comments" }, later)
      .subscribe();
    return () => {
      clearTimeout(first);
      if (timer) clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [supabase, taskId, load]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  /** Runs an RPC, shows its error, reloads the task and the board. */
  const act = async (fn: () => PromiseLike<{ error: { message?: string } | null }>): Promise<boolean> => {
    setError(null);
    const { error: err } = await fn();
    if (err) {
      setError(workError(err));
      return false;
    }
    await Promise.all([load(), ctx.reload()]);
    return true;
  };

  if (!mounted) return null;
  const t = detail?.task;
  const canManage = t ? ctx.canManage(t) : false;
  const canEdit = t ? ctx.canEdit(t) : false;
  const assigned = t ? t.assignees.includes(me.id) : false;
  const column = t ? ctx.data.columns.find((c) => c.id === t.column_id) : undefined;
  const update = (patch: Record<string, unknown>) => act(() => supabase.rpc("portal_task_update", { p_id: taskId, p_patch: patch as never }));

  const body = (
    <div className="fixed inset-0 z-[90] flex items-stretch justify-end bg-ink-900/40 backdrop-blur-[2px]" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-5xl flex-col overflow-hidden bg-silver-50 shadow-2xl sm:rounded-l-[28px]"
      >
        <div className="flex items-center justify-between gap-3 border-b border-silver-200 bg-white px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-2 text-sm">
            <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${COLOR[project.color].solid}`} />
            <span className="truncate font-semibold text-silver-600">{project.name}</span>
            {t && <span className="rounded-full bg-silver-100 px-2 py-0.5 font-mono text-xs font-bold text-ink-800">{taskCode(project.key, t.number)}</span>}
            {column && <Chip className={CATEGORY[column.category].className}>{column.name}</Chip>}
          </div>
          <button type="button" onClick={onClose} className="flex h-9 w-9 items-center justify-center rounded-full text-silver-600 hover:bg-silver-100" aria-label="Tutup">
            <IX className="h-5 w-5" />
          </button>
        </div>

        {missing ? (
          <div className="flex flex-1 items-center justify-center p-8 text-center text-sm text-silver-600">Tugas ini sudah dihapus atau tidak bisa Anda buka.</div>
        ) : !t || !detail ? (
          <div className="flex flex-1 items-center justify-center">
            <span className="h-8 w-8 animate-spin rounded-full border-2 border-silver-300 border-t-brand-600" />
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto" data-lenis-prevent>
            <div className="grid gap-5 p-5 lg:grid-cols-[minmax(0,1fr)_300px]">
              <div className="min-w-0 space-y-5">
                <TitleEditor value={t.title} editable={canEdit} onSave={(title) => update({ title })} />
                {error && (
                  <p role="alert" className="rounded-2xl bg-red-50 px-4 py-2.5 text-sm font-medium text-red-700 ring-1 ring-red-200">
                    {error}
                  </p>
                )}
                <DescriptionEditor value={t.description} editable={canEdit} onSave={(description) => update({ description })} />
                <Files
                  departmentId={ctx.departmentId}
                  items={parseAttachments(t.attachments)}
                  editable={canEdit}
                  onChange={(attachments) => update({ attachments })}
                />
                <Checklist items={detail.checklist} editable={canEdit} taskId={taskId} act={act} />
                <Results
                  task={t}
                  submissions={detail.submissions}
                  assigned={assigned}
                  canReview={canManage}
                  departmentId={ctx.departmentId}
                  act={act}
                />
                <Comments taskId={taskId} comments={detail.comments} departmentId={ctx.departmentId} canModerate={ctx.manageProject} act={act} />
                <Activity items={detail.activity} ctx={ctx} />
              </div>

              <aside className="space-y-4">
                <Side title="Status">
                  <select
                    className="input"
                    value={t.column_id}
                    disabled={!canEdit}
                    onChange={(e) => {
                      const to = e.target.value;
                      const top = ctx.data.tasks.filter((x) => x.column_id === to).reduce((m, x) => Math.min(m, x.sort_order), Infinity);
                      void act(() => supabase.rpc("portal_task_move", { p_id: taskId, p_column: to, p_sort: Number.isFinite(top) ? top - 1024 : 0 }));
                    }}
                  >
                    {ctx.data.columns.map((c) => (
                      <option key={c.id} value={c.id} disabled={(c.category === "done") !== (column?.category === "done") && !canManage}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  {!canManage && column?.category !== "done" && <p className="hint">Untuk menyelesaikan tugas, kirim hasil kerja agar direview.</p>}
                </Side>

                <Side title="Penanggung jawab">
                  {canManage ? (
                    <MemberChecklist
                      ids={ctx.memberIds}
                      selected={t.assignees}
                      onChange={(ids) => void act(() => supabase.rpc("portal_task_assign", { p_id: taskId, p_users: ids }))}
                    />
                  ) : (
                    <div className="space-y-2">
                      {t.assignees.length === 0 ? (
                        <p className="text-sm text-silver-500">Belum ada.</p>
                      ) : (
                        t.assignees.map((id) => (
                          <span key={id} className="flex items-center gap-2 text-sm font-medium text-ink-900">
                            <Avatar person={person(id)} size="xs" />
                            {person(id)?.name ?? "?"}
                          </span>
                        ))
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          void act(() =>
                            supabase.rpc("portal_task_assign", {
                              p_id: taskId,
                              p_users: assigned ? t.assignees.filter((x) => x !== me.id) : [...t.assignees, me.id],
                            }),
                          )
                        }
                        className="btn-secondary w-full justify-center"
                      >
                        {assigned ? "Lepas tugas ini" : "Ambil tugas ini"}
                      </button>
                    </div>
                  )}
                </Side>

                <Side title="Prioritas">
                  <select className="input" value={t.priority} disabled={!canEdit} onChange={(e) => void update({ priority: e.target.value })}>
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {PRIORITY[p].label}
                      </option>
                    ))}
                  </select>
                </Side>

                {project.labels.length > 0 && (
                  <Side title="Label">
                    <div className="flex flex-wrap gap-1.5">
                      {project.labels.map((l) => {
                        const on = t.labels.includes(l.id);
                        return (
                          <button
                            key={l.id}
                            type="button"
                            disabled={!canEdit}
                            onClick={() => void update({ labels: on ? t.labels.filter((x) => x !== l.id) : [...t.labels, l.id].slice(0, 10) })}
                            className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 transition disabled:cursor-default ${on ? COLOR[l.color].soft : "bg-white text-silver-500 ring-silver-200"}`}
                          >
                            {l.name}
                          </button>
                        );
                      })}
                    </div>
                  </Side>
                )}

                <Side title="Waktu">
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold text-silver-600">Mulai</span>
                    <input type="date" className="input" disabled={!canEdit} defaultValue={t.start_date ?? ""} onBlur={(e) => e.target.value !== (t.start_date ?? "") && void update({ start_date: e.target.value || null })} />
                  </label>
                  <label className="mt-3 block">
                    <span className="mb-1 block text-xs font-semibold text-silver-600">Tenggat</span>
                    <input
                      type="datetime-local"
                      className="input"
                      disabled={!canEdit}
                      defaultValue={toLocalInput(t.due_at)}
                      onBlur={(e) => {
                        const next = fromLocalInput(e.target.value);
                        if ((next ?? "") !== (t.due_at ? new Date(t.due_at).toISOString() : "")) void update({ due_at: next });
                      }}
                    />
                    {t.due_at && <span className="hint block">{formatDateTime(t.due_at, tz)}</span>}
                  </label>
                  <label className="mt-3 block">
                    <span className="mb-1 block text-xs font-semibold text-silver-600">Estimasi (jam)</span>
                    <input
                      className="input"
                      inputMode="decimal"
                      disabled={!canEdit}
                      defaultValue={t.estimate_minutes ? String(Math.round((t.estimate_minutes / 60) * 100) / 100).replace(".", ",") : ""}
                      onBlur={(e) => {
                        const v = e.target.value.trim();
                        const minutes = v ? Math.round(Number.parseFloat(v.replace(",", ".")) * 60) : null;
                        if (minutes !== t.estimate_minutes && (minutes === null || (minutes > 0 && minutes <= 100000))) void update({ estimate_minutes: minutes });
                      }}
                    />
                    {t.estimate_minutes && <span className="hint block">{durationLabel(t.estimate_minutes * 60)}</span>}
                  </label>
                </Side>

                <Side title="Info">
                  <dl className="space-y-1.5 text-xs text-silver-600">
                    <div className="flex justify-between gap-2">
                      <dt>Dibuat oleh</dt>
                      <dd className="text-right font-semibold text-ink-800">{t.created_by ? (person(t.created_by)?.name ?? "-") : "-"}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt>Dibuat</dt>
                      <dd className="text-right">{formatDateTime(t.created_at, tz)}</dd>
                    </div>
                    {t.completed_at && (
                      <div className="flex justify-between gap-2">
                        <dt>Selesai</dt>
                        <dd className="text-right font-semibold text-emerald-700">{formatDateTime(t.completed_at, tz)}</dd>
                      </div>
                    )}
                  </dl>
                  {canManage && (
                    <button
                      type="button"
                      onClick={async () => {
                        if (!confirm("Hapus tugas ini beserta checklist, komentar dan hasil kerjanya?")) return;
                        const { data: paths, error: err } = await supabase.rpc("portal_task_delete", { p_id: taskId });
                        if (err) return setError(workError(err));
                        const own = (paths ?? []).filter((p) => p.startsWith(`work/${ctx.departmentId}/${me.id}/`));
                        if (own.length) await supabase.storage.from(PORTAL_MEDIA_BUCKET).remove(own);
                        await ctx.reload();
                        onClose();
                      }}
                      className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-red-600 hover:text-red-700"
                    >
                      <ITrash className="h-4 w-4" />
                      Hapus tugas
                    </button>
                  )}
                </Side>
              </aside>
            </div>
          </div>
        )}
      </div>
    </div>
  );
  return createPortal(body, document.body);
}

function Side({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-[20px] bg-white p-4 ring-1 ring-silver-200">
      <h3 className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-silver-500">{title}</h3>
      {children}
    </section>
  );
}

function Section({ title, icon, children, actions }: { title: string; icon?: ReactNode; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="rounded-[22px] bg-white p-4 ring-1 ring-silver-200 sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-sm font-bold text-ink-900">
          {icon}
          {title}
        </h3>
        {actions}
      </div>
      {children}
    </section>
  );
}

function TitleEditor({ value, editable, onSave }: { value: string; editable: boolean; onSave: (v: string) => Promise<boolean> }) {
  const [draft, setDraft] = useState(value);
  const [prev, setPrev] = useState(value);
  if (prev !== value) {
    setPrev(value);
    setDraft(value);
  }
  if (!editable) return <h2 className="text-2xl font-bold text-ink-900">{value}</h2>;
  const commit = () => {
    const v = draft.trim();
    if (v && v !== value) void onSave(v);
    else setDraft(value);
  };
  return (
    <textarea
      value={draft}
      rows={1}
      maxLength={200}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          (e.target as HTMLTextAreaElement).blur();
        }
      }}
      className="w-full resize-none rounded-xl bg-transparent px-1 py-0.5 text-2xl font-bold text-ink-900 outline-none [field-sizing:content] hover:bg-white focus:bg-white focus:ring-2 focus:ring-brand-200"
    />
  );
}

function DescriptionEditor({ value, editable, onSave }: { value: string; editable: boolean; onSave: (v: string) => Promise<boolean> }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [busy, setBusy] = useState(false);
  return (
    <Section
      title="Deskripsi"
      actions={
        editable && !editing ? (
          <button
            type="button"
            onClick={() => {
              setDraft(value);
              setEditing(true);
            }}
            className="text-sm font-semibold text-brand-700 hover:text-brand-800"
          >
            {value ? "Ubah" : "Tambah"}
          </button>
        ) : null
      }
    >
      {editing ? (
        <div className="space-y-2">
          <textarea className="input min-h-36" value={draft} maxLength={10000} autoFocus onChange={(e) => setDraft(e.target.value)} />
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                const ok = await onSave(draft.trim());
                setBusy(false);
                if (ok) setEditing(false);
              }}
              className="btn-primary !py-2"
            >
              Simpan
            </button>
            <button type="button" onClick={() => setEditing(false)} className="btn-secondary !py-2">
              Batal
            </button>
          </div>
        </div>
      ) : value ? (
        <p className="text-sm leading-relaxed break-words whitespace-pre-wrap text-ink-800">{value}</p>
      ) : (
        <p className="text-sm text-silver-500">Belum ada deskripsi.</p>
      )}
    </Section>
  );
}

function Files({
  departmentId,
  items,
  editable,
  onChange,
}: {
  departmentId: string;
  items: Attachment[];
  editable: boolean;
  onChange: (items: Attachment[]) => Promise<boolean>;
}) {
  const { supabase, me } = usePortal();
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const add = async (files: FileList) => {
    setBusy(true);
    setError(null);
    const added: Attachment[] = [];
    for (const f of [...files].slice(0, Math.max(0, 20 - items.length))) {
      try {
        added.push(await uploadMedia(supabase, `work/${departmentId}/${me.id}/`, f));
      } catch (e) {
        setError((e as Error).message);
      }
    }
    if (added.length && !(await onChange([...items, ...added]))) await removeMedia(supabase, added);
    setBusy(false);
  };
  return (
    <Section
      title={`Lampiran${items.length ? ` · ${items.length}` : ""}`}
      icon={<IClip className="h-4 w-4 text-silver-500" />}
      actions={
        editable && items.length < 20 ? (
          <>
            <input
              ref={ref}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) void add(e.target.files);
                e.target.value = "";
              }}
            />
            <button type="button" disabled={busy} onClick={() => ref.current?.click()} className="text-sm font-semibold text-brand-700 hover:text-brand-800">
              {busy ? "Mengunggah…" : "Tambah file"}
            </button>
          </>
        ) : null
      }
    >
      {items.length === 0 ? (
        <p className="text-sm text-silver-500">Belum ada lampiran.</p>
      ) : (
        <div className="space-y-2">
          <AttachmentGallery items={items} compact />
          {editable && (
            <div className="flex flex-wrap gap-1.5">
              {items.map((a, i) => (
                <button
                  key={a.path ?? i}
                  type="button"
                  onClick={async () => {
                    if (!confirm(`Lepas lampiran "${a.name ?? "file"}" dari tugas ini?`)) return;
                    if ((await onChange(items.filter((_, j) => j !== i))) && a.path?.startsWith(`work/${departmentId}/${me.id}/`)) await removeMedia(supabase, [a]);
                  }}
                  className="inline-flex max-w-48 items-center gap-1 rounded-full bg-silver-100 px-2.5 py-1 text-xs font-medium text-silver-700 hover:bg-red-50 hover:text-red-700"
                >
                  <IX className="h-3 w-3 shrink-0" />
                  <span className="truncate">{a.name ?? "file"}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
    </Section>
  );
}

type Act = (fn: () => PromiseLike<{ error: { message?: string } | null }>) => Promise<boolean>;

function Checklist({ items, editable, taskId, act }: { items: PortalTaskChecklistItem[]; editable: boolean; taskId: string; act: Act }) {
  const { supabase, person } = usePortal();
  const [draft, setDraft] = useState("");
  const done = items.filter((i) => i.done).length;
  const pct = items.length ? Math.round((done / items.length) * 100) : 0;
  return (
    <Section title={`Checklist${items.length ? ` · ${done}/${items.length}` : ""}`} icon={<ICheckSquare className="h-4 w-4 text-silver-500" />}>
      {items.length > 0 && (
        <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-silver-100">
          <div className={`h-full rounded-full transition-all ${pct === 100 ? "bg-emerald-500" : "bg-brand-500"}`} style={{ width: `${pct}%` }} />
        </div>
      )}
      <ul className="space-y-1">
        {items.map((i) => (
          <li key={i.id} className="group flex items-start gap-2.5 rounded-xl px-1.5 py-1.5 hover:bg-silver-50">
            <button
              type="button"
              disabled={!editable}
              onClick={() => void act(() => supabase.rpc("portal_task_check_save", { p_id: i.id, p_task: null, p_body: null, p_done: !i.done }))}
              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md ring-1 transition ${i.done ? "bg-emerald-500 text-white ring-emerald-500" : "bg-white ring-silver-300 hover:ring-silver-500"}`}
              aria-label={i.done ? "Tandai belum" : "Tandai selesai"}
            >
              {i.done && <ICheck className="h-3.5 w-3.5" />}
            </button>
            <span className="min-w-0 flex-1">
              <span className={`block text-sm ${i.done ? "text-silver-500 line-through" : "text-ink-900"}`}>{i.body}</span>
              {i.done && i.done_by && <span className="block text-[11px] text-silver-400">oleh {person(i.done_by)?.name ?? "?"}</span>}
            </span>
            {editable && (
              <button
                type="button"
                onClick={() => void act(() => supabase.rpc("portal_task_check_delete", { p_id: i.id }))}
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-silver-400 opacity-0 transition group-hover:opacity-100 hover:bg-silver-100 hover:text-red-600"
                aria-label="Hapus butir"
              >
                <IX className="h-3.5 w-3.5" />
              </button>
            )}
          </li>
        ))}
      </ul>
      {editable && items.length < 50 && (
        <form
          className="mt-2 flex gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            const body = draft.trim();
            if (!body) return;
            if (await act(() => supabase.rpc("portal_task_check_save", { p_id: null, p_task: taskId, p_body: body, p_done: null }))) setDraft("");
          }}
        >
          <input className="input" value={draft} maxLength={300} placeholder="Tambah butir…" onChange={(e) => setDraft(e.target.value)} />
          <button type="submit" disabled={!draft.trim()} className="btn-secondary shrink-0">
            <IPlus className="h-4 w-4" />
          </button>
        </form>
      )}
    </Section>
  );
}

function Results({
  task,
  submissions,
  assigned,
  canReview,
  departmentId,
  act,
}: {
  task: Detail["task"];
  submissions: PortalTaskSubmission[];
  assigned: boolean;
  canReview: boolean;
  departmentId: string;
  act: Act;
}) {
  const { supabase, me, person } = usePortal();
  const tz = useTimeZone();
  const pending = submissions.some((s) => s.status === "pending");
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [links, setLinks] = useState("");
  const uploads = useUploads(`work/${departmentId}/${me.id}/`, 20);
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    const ok = await act(() =>
      supabase.rpc("portal_task_submit", {
        p_task: task.id,
        p_note: note.trim(),
        p_attachments: uploads.attachments,
        p_links: links
          .split(/\s+/)
          .map((l) => l.trim())
          .filter(Boolean)
          .slice(0, 10),
      }),
    );
    setBusy(false);
    if (ok) {
      uploads.reset();
      setNote("");
      setLinks("");
      setOpen(false);
    }
  };

  return (
    <Section
      title={`Hasil kerja${submissions.length ? ` · ${submissions.length}` : ""}`}
      icon={<ISend className="h-4 w-4 text-silver-500" />}
      actions={
        assigned && !pending && !open ? (
          <button type="button" onClick={() => setOpen(true)} className="btn-accent !px-3.5 !py-1.5 text-xs">
            Kirim hasil
          </button>
        ) : null
      }
    >
      {open && (
        <div className="mb-4 space-y-3 rounded-2xl bg-silver-50 p-3.5 ring-1 ring-silver-200">
          <textarea className="input min-h-24" value={note} maxLength={5000} autoFocus onChange={(e) => setNote(e.target.value)} placeholder="Ringkasan pekerjaan, catatan untuk reviewer…" />
          <label className="block">
            <span className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-silver-600">
              <ILink className="h-3.5 w-3.5" />
              Link (pisahkan dengan spasi / baris baru)
            </span>
            <textarea className="input min-h-14" value={links} onChange={(e) => setLinks(e.target.value)} placeholder="https://…" />
          </label>
          {uploads.items.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {uploads.items.map((u) => (
                <PendingTile key={u.id} file={u} preview={u.preview} busy={u.status === "uploading"} error={u.error} onRemove={() => uploads.remove(u.id)} />
              ))}
            </div>
          )}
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
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => fileRef.current?.click()} className="btn-secondary !py-2">
              <IClip className="h-4 w-4" />
              File hasil
            </button>
            <button
              type="button"
              disabled={busy || uploads.uploading || (!note.trim() && !links.trim() && uploads.attachments.length === 0)}
              onClick={() => void submit()}
              className="btn-primary !py-2"
            >
              {busy ? "Mengirim…" : "Kirim untuk review"}
            </button>
            <button
              type="button"
              onClick={() => {
                uploads.discard();
                setOpen(false);
              }}
              className="text-sm font-semibold text-silver-600 hover:text-ink-900"
            >
              Batal
            </button>
          </div>
          <p className="text-xs text-silver-500">Tugas pindah ke kolom Review dan pembuat tugas, lead proyek serta pimpinan diberi tahu.</p>
        </div>
      )}
      {submissions.length === 0 && !open ? (
        <p className="text-sm text-silver-500">{assigned ? "Kirim hasil kerja Anda di sini untuk direview." : "Belum ada hasil yang dikirim."}</p>
      ) : (
        <ul className="space-y-3">
          {submissions.map((s) => (
            <li key={s.id} className="rounded-2xl p-3.5 ring-1 ring-silver-200">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-sm">
                  <Avatar person={person(s.submitted_by)} size="xs" />
                  <span className="font-semibold text-ink-900">{person(s.submitted_by)?.name ?? "?"}</span>
                  <span className="text-xs text-silver-500">{formatDateTime(s.created_at, tz)}</span>
                </span>
                <Chip className={SUBMISSION[s.status as SubmissionStatus].className}>{SUBMISSION[s.status as SubmissionStatus].label}</Chip>
              </div>
              {s.note && <p className="mt-2 text-sm whitespace-pre-wrap text-ink-800">{s.note}</p>}
              {s.links.length > 0 && (
                <ul className="mt-2 space-y-1">
                  {s.links.map((l) => (
                    <li key={l}>
                      <a href={l} target="_blank" rel="noreferrer noopener" className="inline-flex max-w-full items-center gap-1.5 text-sm font-medium break-all text-brand-700 hover:underline">
                        <ILink className="h-3.5 w-3.5 shrink-0" />
                        {l}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
              {parseAttachments(s.attachments).length > 0 && (
                <div className="mt-2">
                  <AttachmentGallery items={parseAttachments(s.attachments)} compact />
                </div>
              )}
              {s.status !== "pending" && s.reviewed_by && (
                <p className={`mt-3 rounded-xl px-3 py-2 text-xs ${s.status === "approved" ? "bg-emerald-50 text-emerald-800" : "bg-orange-50 text-orange-800"}`}>
                  <span className="font-semibold">{person(s.reviewed_by)?.name ?? "?"}</span> · {formatDateTime(s.reviewed_at, tz)}
                  {s.review_note && <span className="mt-1 block whitespace-pre-wrap">{s.review_note}</span>}
                </p>
              )}
              {s.status === "pending" && canReview && (s.submitted_by !== me.id || me.isOwner) && <ReviewBox submissionId={s.id} act={act} />}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function ReviewBox({ submissionId, act }: { submissionId: string; act: Act }) {
  const { supabase } = usePortal();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const review = async (approve: boolean) => {
    setBusy(true);
    await act(() => supabase.rpc("portal_task_review", { p_submission: submissionId, p_approve: approve, p_note: note.trim() }));
    setBusy(false);
  };
  return (
    <div className="mt-3 space-y-2 rounded-xl bg-violet-50/60 p-3 ring-1 ring-violet-100">
      <textarea className="input min-h-16" value={note} maxLength={2000} onChange={(e) => setNote(e.target.value)} placeholder="Catatan review (wajib untuk revisi)" />
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => void review(true)} className="btn-primary !py-2">
          <ICheck className="h-4 w-4" />
          Terima & selesai
        </button>
        <button type="button" disabled={busy || !note.trim()} onClick={() => void review(false)} className="btn-secondary !py-2">
          Minta revisi
        </button>
      </div>
    </div>
  );
}

function Comments({ taskId, comments, departmentId, canModerate, act }: { taskId: string; comments: PortalTaskComment[]; departmentId: string; canModerate: boolean; act: Act }) {
  const { supabase, me, person } = usePortal();
  const tz = useTimeZone();
  const [body, setBody] = useState("");
  const uploads = useUploads(`work/${departmentId}/${me.id}/`, 10);
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if ((!body.trim() && uploads.attachments.length === 0) || uploads.uploading) return;
    setBusy(true);
    const ok = await act(() => supabase.rpc("portal_task_comment", { p_task: taskId, p_body: body.trim(), p_attachments: uploads.attachments }));
    setBusy(false);
    if (ok) {
      setBody("");
      uploads.reset();
    }
  };
  return (
    <Section title={`Diskusi${comments.length ? ` · ${comments.length}` : ""}`}>
      <ul className="space-y-3">
        {comments.map((c) => {
          const files = parseAttachments(c.attachments);
          return (
            <li key={c.id} className="group flex gap-2.5">
              <Avatar person={person(c.author_id)} size="sm" />
              <div className="min-w-0 flex-1 rounded-2xl bg-silver-50 px-3.5 py-2.5">
                <p className="flex items-baseline gap-2 text-xs">
                  <span className="font-semibold text-ink-900">{c.author_id === me.id ? "Anda" : (person(c.author_id)?.name ?? "?")}</span>
                  <span className="text-silver-500">{formatDateTime(c.created_at, tz)}</span>
                </p>
                {c.body && <p className="mt-0.5 text-sm break-words whitespace-pre-wrap text-ink-800">{c.body}</p>}
                {files.length > 0 && (
                  <div className="mt-1.5 max-w-sm">
                    <AttachmentGallery items={files} compact />
                  </div>
                )}
              </div>
              {(c.author_id === me.id || canModerate) && (
                <button
                  type="button"
                  onClick={async () => {
                    if (!confirm("Hapus komentar ini?")) return;
                    const { data, error } = await supabase.rpc("portal_task_comment_delete", { p_id: c.id });
                    if (!error && c.author_id === me.id) await removeMedia(supabase, parseAttachments(data));
                    await act(() => Promise.resolve({ error }));
                  }}
                  className="flex h-7 w-7 shrink-0 items-center justify-center self-center rounded-full text-silver-400 opacity-0 transition group-hover:opacity-100 hover:bg-silver-100 hover:text-red-600"
                  aria-label="Hapus komentar"
                >
                  <ITrash className="h-3.5 w-3.5" />
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <div className={comments.length ? "mt-4" : ""}>
        {uploads.items.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2">
            {uploads.items.map((u) => (
              <PendingTile key={u.id} file={u} preview={u.preview} busy={u.status === "uploading"} error={u.error} onRemove={() => uploads.remove(u.id)} />
            ))}
          </div>
        )}
        <div className="flex items-end gap-2 rounded-[22px] bg-silver-100 p-1.5">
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
          <button type="button" onClick={() => fileRef.current?.click()} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-silver-600 hover:bg-white" aria-label="Lampirkan file">
            <IClip className="h-5 w-5" />
          </button>
          <textarea
            value={body}
            rows={1}
            maxLength={5000}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void send();
              }
            }}
            placeholder="Tulis komentar…"
            className="max-h-32 min-h-9 flex-1 resize-none bg-transparent px-1 py-2 text-sm outline-none placeholder:text-silver-500"
          />
          <button
            type="button"
            onClick={() => void send()}
            disabled={busy || uploads.uploading || (!body.trim() && uploads.attachments.length === 0)}
            className="bg-brand-gradient flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white disabled:opacity-40"
            aria-label="Kirim"
          >
            <ISend className="h-4 w-4" />
          </button>
        </div>
      </div>
    </Section>
  );
}

function Activity({ items, ctx }: { items: PortalTaskActivity[]; ctx: BoardContext }) {
  const { person } = usePortal();
  const tz = useTimeZone();
  const [all, setAll] = useState(false);
  const col = (id: unknown) => ctx.data.columns.find((c) => c.id === id)?.name ?? "kolom lama";
  const names = (ids: unknown) => (Array.isArray(ids) ? ids.map((id) => person(String(id))?.name ?? "?").join(", ") : "");
  const text = (a: PortalTaskActivity): string => {
    const d = (a.data ?? {}) as Record<string, unknown>;
    switch (a.kind) {
      case "created":
        return "membuat tugas ini";
      case "updated":
        return `mengubah ${(Array.isArray(d.fields) ? d.fields : []).map((f) => FIELD_LABELS[String(f)] ?? String(f)).join(", ")}`;
      case "moved":
        return `memindahkan dari ${col(d.from)} ke ${col(d.to)}`;
      case "assigned": {
        const parts = [];
        if (Array.isArray(d.added) && d.added.length) parts.push(`menugaskan ${names(d.added)}`);
        if (Array.isArray(d.removed) && d.removed.length) parts.push(`melepas ${names(d.removed)}`);
        return parts.join(" dan ") || "mengubah penanggung jawab";
      }
      case "checked":
        return `mencentang “${String(d.item ?? "")}”`;
      case "submitted":
        return "mengirim hasil kerja";
      case "approved":
        return "menerima hasil kerja";
      case "revision":
        return "meminta revisi";
      default:
        return a.kind;
    }
  };
  const shown = all ? items : items.slice(0, 6);
  return (
    <Section title="Riwayat" icon={<IHistory className="h-4 w-4 text-silver-500" />}>
      {items.length === 0 ? (
        <p className="text-sm text-silver-500">Belum ada riwayat.</p>
      ) : (
        <ul className="space-y-2">
          {shown.map((a) => (
            <li key={a.id} className="flex items-start gap-2 text-xs text-silver-600">
              <Avatar person={a.actor_id ? person(a.actor_id) : null} size="xs" />
              <span className="min-w-0 flex-1">
                <span className="font-semibold text-ink-800">{a.actor_id ? (person(a.actor_id)?.name ?? "?") : "Sistem"}</span> {text(a)}
                <span className="block text-[11px] text-silver-400">{formatDateTime(a.created_at, tz)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {items.length > 6 && (
        <button type="button" onClick={() => setAll(!all)} className="mt-2 text-xs font-semibold text-brand-700">
          {all ? "Lebih sedikit" : `Lihat semua (${items.length})`}
        </button>
      )}
    </Section>
  );
}
