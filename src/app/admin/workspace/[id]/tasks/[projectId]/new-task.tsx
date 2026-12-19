"use client";

import { useRef, useState } from "react";
import { Avatar } from "@/components/portal/avatar";
import { ICheck, IClip } from "@/components/portal/icons";
import { PendingTile } from "@/components/portal/media";
import { Modal } from "@/components/portal/modal";
import { usePortal } from "@/components/portal/portal-context";
import { useUploads } from "@/components/portal/use-uploads";
import { COLOR, PRIORITIES, PRIORITY, workError, type TaskPriority } from "@/lib/portal/work";
import type { BoardContext } from "./board";

/** "yyyy-mm-ddThh:mm" (input value, browser time) → ISO, or null. */
export function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const t = new Date(value).getTime();
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

/** ISO → "yyyy-mm-ddThh:mm" in the browser's time for a datetime-local input. */
export function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Selectable list of the department's members (assignees). */
export function MemberChecklist({ ids, selected, onChange, disabled = false }: { ids: string[]; selected: string[]; onChange: (ids: string[]) => void; disabled?: boolean }) {
  const { person, me } = usePortal();
  return (
    <div className="max-h-56 space-y-1 overflow-y-auto" data-lenis-prevent>
      {ids.map((id) => {
        const p = person(id);
        const on = selected.includes(id);
        return (
          <button
            key={id}
            type="button"
            disabled={disabled}
            onClick={() => onChange(on ? selected.filter((x) => x !== id) : [...selected, id].slice(0, 10))}
            className={`flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition disabled:opacity-60 ${on ? "bg-brand-50" : "hover:bg-silver-50"}`}
          >
            <Avatar person={p} size="xs" />
            <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink-900">
              {p?.name ?? "?"}
              {id === me.id && <span className="ml-1 text-xs text-silver-500">(Anda)</span>}
            </span>
            <span className={`flex h-5 w-5 items-center justify-center rounded-md ring-1 ${on ? "bg-brand-500 text-white ring-brand-500" : "ring-silver-300"}`}>
              {on && <ICheck className="h-3.5 w-3.5" />}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Full "new task" form: description, column, priority, people, labels, dates, estimate, checklist, files. */
export function NewTaskForm({ ctx, columnId, onClose, onCreated }: { ctx: BoardContext; columnId: string; onClose: () => void; onCreated: (id: string) => void }) {
  const { supabase, me } = usePortal();
  const { data } = ctx;
  const columns = data.columns.filter((c) => c.category !== "done" || ctx.manageProject);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [column, setColumn] = useState(columns.some((c) => c.id === columnId) ? columnId : (columns[0]?.id ?? ""));
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [assignees, setAssignees] = useState<string[]>([]);
  const [labels, setLabels] = useState<string[]>([]);
  const [start, setStart] = useState("");
  const [due, setDue] = useState("");
  const [hours, setHours] = useState("");
  const [checklist, setChecklist] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const uploads = useUploads(`work/${ctx.departmentId}/${me.id}/`, 20);
  const fileRef = useRef<HTMLInputElement>(null);

  const close = () => {
    uploads.discard();
    onClose();
  };

  const save = async () => {
    if (!title.trim() || uploads.uploading) return;
    setBusy(true);
    setError(null);
    const minutes = hours.trim() ? Math.round(Number.parseFloat(hours.replace(",", ".")) * 60) : null;
    const { data: id, error: err } = await supabase.rpc("portal_task_create", {
      p_project: data.project.id,
      p_column: column || null,
      p_title: title.trim(),
      p_description: description.trim(),
      p_priority: priority,
      p_labels: labels,
      p_start_date: start || null,
      p_due_at: fromLocalInput(due),
      p_estimate_minutes: minutes && minutes > 0 ? Math.min(minutes, 100000) : null,
      p_assignees: assignees,
      p_attachments: uploads.attachments,
      p_checklist: checklist
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean)
        .slice(0, 50),
    });
    setBusy(false);
    if (err || !id) return setError(workError(err));
    uploads.reset();
    await ctx.reload();
    onClose();
    onCreated(id);
  };

  return (
    <Modal
      open
      onClose={close}
      title="Tugas baru"
      size="lg"
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          {error && <span className="mr-auto text-sm font-medium text-red-600">{error}</span>}
          <button type="button" onClick={close} className="btn-secondary">
            Batal
          </button>
          <button type="button" disabled={busy || !title.trim() || uploads.uploading} onClick={() => void save()} className="btn-primary">
            {busy ? "Menyimpan…" : "Buat tugas"}
          </button>
        </div>
      }
    >
      <div className="space-y-4 p-5">
        <label className="block">
          <span className="label">Judul</span>
          <input className="input" value={title} maxLength={200} autoFocus onChange={(e) => setTitle(e.target.value)} placeholder="Apa yang harus dikerjakan?" />
        </label>
        <label className="block">
          <span className="label">
            Deskripsi <span className="ml-1 text-xs font-medium text-silver-500">opsional</span>
          </span>
          <textarea
            className="input min-h-28"
            value={description}
            maxLength={10000}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Detail, tujuan, kriteria selesai…"
          />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="label">Kolom</span>
            <select className="input" value={column} onChange={(e) => setColumn(e.target.value)}>
              {columns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="label">Prioritas</span>
            <select className="input" value={priority} onChange={(e) => setPriority(e.target.value as TaskPriority)}>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {PRIORITY[p].label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="label">
              Mulai <span className="ml-1 text-xs font-medium text-silver-500">opsional</span>
            </span>
            <input type="date" className="input" value={start} onChange={(e) => setStart(e.target.value)} />
          </label>
          <label className="block">
            <span className="label">
              Tenggat <span className="ml-1 text-xs font-medium text-silver-500">opsional</span>
            </span>
            <input type="datetime-local" className="input" value={due} onChange={(e) => setDue(e.target.value)} />
          </label>
          <label className="block">
            <span className="label">
              Estimasi (jam) <span className="ml-1 text-xs font-medium text-silver-500">opsional</span>
            </span>
            <input className="input" inputMode="decimal" value={hours} placeholder="mis. 2,5" onChange={(e) => setHours(e.target.value.replace(/[^0-9.,]/g, "").slice(0, 6))} />
          </label>
        </div>
        <div>
          <span className="label">Penanggung jawab</span>
          <div className="rounded-2xl p-1.5 ring-1 ring-silver-200">
            <MemberChecklist ids={ctx.memberIds} selected={assignees} onChange={setAssignees} />
          </div>
        </div>
        {data.project.labels.length > 0 && (
          <div>
            <span className="label">Label</span>
            <div className="flex flex-wrap gap-1.5">
              {data.project.labels.map((l) => {
                const on = labels.includes(l.id);
                return (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => setLabels(on ? labels.filter((x) => x !== l.id) : [...labels, l.id].slice(0, 10))}
                    className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 transition ${on ? COLOR[l.color].soft : "bg-white text-silver-600 ring-silver-200"}`}
                  >
                    {l.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <label className="block">
          <span className="label">
            Checklist <span className="ml-1 text-xs font-medium text-silver-500">satu butir per baris</span>
          </span>
          <textarea className="input min-h-20" value={checklist} onChange={(e) => setChecklist(e.target.value)} placeholder={"Riset\nDraft\nKirim untuk review"} />
        </label>
        <div>
          <span className="label">Lampiran</span>
          {uploads.items.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-2">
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
          <button type="button" onClick={() => fileRef.current?.click()} className="btn-secondary">
            <IClip className="h-4 w-4" />
            Pilih file
          </button>
          {uploads.notice && <p className="mt-1 text-xs text-red-600">{uploads.notice}</p>}
        </div>
      </div>
    </Modal>
  );
}
