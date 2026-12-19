"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { IPlus, ITrash } from "@/components/portal/icons";
import { Modal } from "@/components/portal/modal";
import { usePortal } from "@/components/portal/portal-context";
import { COLOR, LABEL_COLORS, PROJECT_COLORS, workError, type LabelColor, type ProjectColor, type ProjectLabel } from "@/lib/portal/work";

export type ProjectDraft = {
  id: string | null;
  name: string;
  key: string;
  description: string;
  color: ProjectColor;
  lead_id: string | null;
  due_date: string | null;
  labels: ProjectLabel[];
};

const DEFAULT_LABELS: ProjectLabel[] = [
  { id: "bug", name: "Perbaikan", color: "red" },
  { id: "ide", name: "Ide", color: "violet" },
  { id: "desain", name: "Desain", color: "pink" },
];

function suggestKey(name: string): string {
  const words = name.toUpperCase().replace(/[^A-Z0-9 ]/g, "").split(/\s+/).filter(Boolean);
  if (words.length === 0) return "";
  const key = words.length === 1 ? words[0].slice(0, 4) : words.map((w) => w[0]).join("").slice(0, 5);
  return /^[A-Z]/.test(key) ? key.padEnd(2, "X") : `P${key}`.slice(0, 5);
}

/** "Proyek baru" button for leaders (opens the project form). */
export function NewProjectButton({ departmentId, memberIds }: { departmentId: string; memberIds: string[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="btn-accent">
        <IPlus className="h-4 w-4" />
        Proyek baru
      </button>
      {open && (
        <ProjectForm
          departmentId={departmentId}
          memberIds={memberIds}
          initial={{ id: null, name: "", key: "", description: "", color: "orange", lead_id: null, due_date: null, labels: DEFAULT_LABELS }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

/** Create or edit a project: name, key (for task codes), colour, lead, target date, labels. */
export function ProjectForm({
  departmentId,
  memberIds,
  initial,
  onClose,
  onSaved,
}: {
  departmentId: string;
  memberIds: string[];
  initial: ProjectDraft;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const { supabase, person } = usePortal();
  const router = useRouter();
  const [draft, setDraft] = useState<ProjectDraft>(initial);
  const [keyTouched, setKeyTouched] = useState(Boolean(initial.id));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<ProjectDraft>) => setDraft((d) => ({ ...d, ...patch }));

  const save = async () => {
    setBusy(true);
    setError(null);
    const { data, error: err } = await supabase.rpc("portal_project_save", {
      p_id: draft.id,
      p_department: departmentId,
      p_name: draft.name.trim(),
      p_key: draft.key.trim().toUpperCase(),
      p_description: draft.description.trim(),
      p_color: draft.color,
      p_lead: draft.lead_id,
      p_due_date: draft.due_date || null,
      p_labels: draft.labels.filter((l) => l.name.trim()).map((l) => ({ ...l, name: l.name.trim() })),
    });
    setBusy(false);
    if (err || !data) return setError(workError(err));
    onSaved?.();
    onClose();
    if (!draft.id) router.push(`/admin/workspace/${departmentId}/tasks/${data}`);
    else router.refresh();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={draft.id ? "Ubah proyek" : "Proyek baru"}
      size="lg"
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          {error && <span className="mr-auto text-sm font-medium text-red-600">{error}</span>}
          <button type="button" onClick={onClose} className="btn-secondary">
            Batal
          </button>
          <button type="button" disabled={busy || draft.name.trim().length < 2} onClick={() => void save()} className="btn-primary">
            {busy ? "Menyimpan…" : draft.id ? "Simpan" : "Buat proyek"}
          </button>
        </div>
      }
    >
      <div className="space-y-4 p-5">
        <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
          <label className="block">
            <span className="label">Nama proyek</span>
            <input
              className="input"
              value={draft.name}
              maxLength={80}
              autoFocus
              placeholder="mis. Kampanye Lebaran"
              onChange={(e) => set({ name: e.target.value, ...(keyTouched ? {} : { key: suggestKey(e.target.value) }) })}
            />
          </label>
          <label className="block">
            <span className="label">Kode</span>
            <input
              className="input font-mono uppercase"
              value={draft.key}
              maxLength={6}
              placeholder="KMP"
              onChange={(e) => {
                setKeyTouched(true);
                set({ key: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "") });
              }}
            />
            <span className="hint block">Untuk nomor tugas, mis. {draft.key || "KMP"}-12</span>
          </label>
        </div>
        <label className="block">
          <span className="label">
            Deskripsi <span className="ml-1 text-xs font-medium text-silver-500">opsional</span>
          </span>
          <textarea className="input min-h-20" value={draft.description} maxLength={2000} onChange={(e) => set({ description: e.target.value })} />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="label">Lead proyek</span>
            <select className="input" value={draft.lead_id ?? ""} onChange={(e) => set({ lead_id: e.target.value || null })}>
              <option value="">Tanpa lead</option>
              {memberIds.map((uid) => (
                <option key={uid} value={uid}>
                  {person(uid)?.name ?? "?"}
                </option>
              ))}
            </select>
            <span className="hint block">Lead ikut mengelola proyek: kolom, tugas dan review hasil.</span>
          </label>
          <label className="block">
            <span className="label">
              Target selesai <span className="ml-1 text-xs font-medium text-silver-500">opsional</span>
            </span>
            <input type="date" className="input" value={draft.due_date ?? ""} onChange={(e) => set({ due_date: e.target.value || null })} />
          </label>
        </div>
        <div>
          <span className="label">Warna</span>
          <div className="flex flex-wrap gap-2">
            {PROJECT_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => set({ color: c })}
                className={`h-8 w-8 rounded-full ${COLOR[c].solid} ring-offset-2 transition ${draft.color === c ? "ring-2 ring-ink-900" : "hover:scale-110"}`}
                aria-label={COLOR[c].name}
                title={COLOR[c].name}
              />
            ))}
          </div>
        </div>
        <div>
          <span className="label">Label</span>
          <div className="space-y-2">
            {draft.labels.map((l, i) => (
              <div key={l.id} className="flex items-center gap-2">
                <select
                  value={l.color}
                  onChange={(e) => set({ labels: draft.labels.map((x, j) => (j === i ? { ...x, color: e.target.value as LabelColor } : x)) })}
                  className="input !w-32"
                >
                  {LABEL_COLORS.map((c) => (
                    <option key={c} value={c}>
                      {COLOR[c].name}
                    </option>
                  ))}
                </select>
                <span className={`h-3 w-3 shrink-0 rounded-full ${COLOR[l.color].solid}`} />
                <input
                  className="input"
                  value={l.name}
                  maxLength={30}
                  onChange={(e) => set({ labels: draft.labels.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })}
                />
                <button
                  type="button"
                  onClick={() => set({ labels: draft.labels.filter((_, j) => j !== i) })}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-silver-500 hover:bg-silver-100 hover:text-red-600"
                  aria-label="Hapus label"
                >
                  <ITrash className="h-4 w-4" />
                </button>
              </div>
            ))}
            {draft.labels.length < 20 && (
              <button
                type="button"
                onClick={() => set({ labels: [...draft.labels, { id: Math.random().toString(36).slice(2, 10), name: "", color: "blue" }] })}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:text-brand-800"
              >
                <IPlus className="h-4 w-4" />
                Tambah label
              </button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
