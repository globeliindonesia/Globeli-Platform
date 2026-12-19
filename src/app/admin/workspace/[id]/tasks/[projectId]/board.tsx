"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import {
  IArchive,
  IArrowLeft,
  IChat,
  ICheckSquare,
  IChevronLeft,
  IChevronRight,
  IClip,
  IClock,
  ILayoutGrid,
  IList,
  IMore,
  IPen,
  IPlus,
  ISearch,
  ITrash,
  IX,
} from "@/components/portal/icons";
import { Modal } from "@/components/portal/modal";
import { usePortal } from "@/components/portal/portal-context";
import { useNow, useTimeZone } from "@/components/portal/time";
import { fetchBoard, type BoardColumn, type BoardData, type BoardTask } from "@/lib/portal/board-data";
import { PORTAL_MEDIA_BUCKET, channelTopic, formatDate, formatDateTime } from "@/lib/portal/shared";
import {
  CATEGORIES,
  CATEGORY,
  COLOR,
  PRIORITIES,
  PRIORITY,
  dueState,
  sortBetween,
  taskCode,
  workError,
  type ColumnCategory,
  type TaskPriority,
} from "@/lib/portal/work";
import { AvatarStack, Chip } from "../../../workspace-ui";
import { ProjectForm } from "../project-form";
import { NewTaskForm } from "./new-task";
import { TaskDialog } from "./task-dialog";

export type BoardContext = {
  departmentId: string;
  data: BoardData;
  memberIds: string[];
  manageProject: boolean;
  canManage: (t: Pick<BoardTask, "created_by">) => boolean;
  canEdit: (t: Pick<BoardTask, "created_by" | "assignees">) => boolean;
  reload: () => Promise<void>;
};

const REVIEW_ONLY = "Hanya pengelola tugas (pembuat, lead proyek atau pimpinan) yang bisa memindahkan ke / dari kolom selesai. Kirim hasil kerja untuk direview.";

export function Board({
  initial,
  departmentId,
  runs,
  memberIds,
  openTaskId,
}: {
  initial: BoardData;
  departmentId: string;
  runs: boolean;
  memberIds: string[];
  openTaskId: string | null;
}) {
  const { supabase, me, person } = usePortal();
  const router = useRouter();
  const tz = useTimeZone();
  const now = useNow(60_000);
  const [data, setData] = useState(initial);
  const [view, setView] = useState<"board" | "list">("board");
  const [query, setQuery] = useState("");
  const [who, setWho] = useState("");
  const [prio, setPrio] = useState<"" | TaskPriority>("");
  const [label, setLabel] = useState("");
  const [openId, setOpenId] = useState<string | null>(openTaskId);
  const [creating, setCreating] = useState<string | null>(null);
  const [editProject, setEditProject] = useState(false);
  const [editColumn, setEditColumn] = useState<BoardColumn | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const [drop, setDrop] = useState<{ column: string; index: number } | null>(null);
  const project = data.project;
  const active = project.status === "active";

  const reload = useCallback(async () => {
    const fresh = await fetchBoard(supabase, project.id);
    if (fresh) setData(fresh);
  }, [supabase, project.id]);

  // Live board: any change to this project's cards, columns or their counters reloads it (debounced).
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const later = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void reload(), 350);
    };
    const channel = supabase
      .channel(channelTopic(`board-${project.id}`))
      .on("postgres_changes", { event: "*", schema: "public", table: "portal_tasks", filter: `project_id=eq.${project.id}` }, later)
      .on("postgres_changes", { event: "*", schema: "public", table: "portal_task_columns", filter: `project_id=eq.${project.id}` }, later)
      .on("postgres_changes", { event: "*", schema: "public", table: "portal_projects", filter: `id=eq.${project.id}` }, later)
      .on("postgres_changes", { event: "*", schema: "public", table: "portal_task_assignees" }, later)
      .on("postgres_changes", { event: "*", schema: "public", table: "portal_task_checklist" }, later)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "portal_task_comments" }, later)
      .on("postgres_changes", { event: "*", schema: "public", table: "portal_task_submissions" }, later)
      // Deleted cards (payload = id only, can't be filtered).
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "portal_tasks" }, later)
      .subscribe();
    return () => {
      if (timer) clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [supabase, project.id, reload]);

  const open = (taskId: string | null) => {
    setOpenId(taskId);
    const url = new URL(window.location.href);
    if (taskId) url.searchParams.set("task", taskId);
    else url.searchParams.delete("task");
    window.history.replaceState(null, "", url.toString());
  };

  const manageProject = runs || project.lead_id === me.id;
  const canManage = useCallback((t: Pick<BoardTask, "created_by">) => manageProject || t.created_by === me.id, [manageProject, me.id]);
  const canEdit = useCallback((t: Pick<BoardTask, "created_by" | "assignees">) => canManage(t) || t.assignees.includes(me.id), [canManage, me.id]);
  const ctx: BoardContext = { departmentId, data, memberIds, manageProject, canManage, canEdit, reload };

  const q = query.trim().toLowerCase();
  const visible = useMemo(
    () =>
      data.tasks.filter((t) => {
        if (q && !t.title.toLowerCase().includes(q) && !taskCode(project.key, t.number).toLowerCase().includes(q)) return false;
        if (who === "me" && !t.assignees.includes(me.id)) return false;
        if (who === "none" && t.assignees.length > 0) return false;
        if (who && who !== "me" && who !== "none" && !t.assignees.includes(who)) return false;
        if (prio && t.priority !== prio) return false;
        if (label && !t.labels.includes(label)) return false;
        return true;
      }),
    [data.tasks, q, who, prio, label, me.id, project.key],
  );
  const byColumn = (columnId: string) => visible.filter((t) => t.column_id === columnId).sort((a, b) => a.sort_order - b.sort_order);
  const filtered = Boolean(q || who || prio || label);
  const done = data.tasks.filter((t) => t.completed_at).length;
  const pct = data.tasks.length ? Math.round((done / data.tasks.length) * 100) : 0;
  const lead = project.lead_id ? person(project.lead_id) : null;
  const categoryOf = (columnId: string) => data.columns.find((c) => c.id === columnId)?.category ?? "todo";

  const move = async (taskId: string, columnId: string, index: number) => {
    const task = data.tasks.find((t) => t.id === taskId);
    if (!task) return;
    const from = categoryOf(task.column_id);
    const to = categoryOf(columnId);
    if ((from === "done" || to === "done") && from !== to && !canManage(task)) return setError(REVIEW_ONLY);
    if (!canEdit(task)) return setError("Hanya penanggung jawab tugas dan pengelolanya yang bisa memindahkan kartu ini.");
    const siblings = byColumn(columnId).filter((t) => t.id !== taskId);
    const sort = sortBetween(siblings[index - 1]?.sort_order ?? null, siblings[index]?.sort_order ?? null);
    if (task.column_id === columnId && task.sort_order === sort) return;
    setError(null);
    setData((d) => ({
      ...d,
      tasks: d.tasks.map((t) =>
        t.id === taskId ? { ...t, column_id: columnId, sort_order: sort, completed_at: to === "done" ? (t.completed_at ?? new Date().toISOString()) : null } : t,
      ),
    }));
    const { error: err } = await supabase.rpc("portal_task_move", { p_id: taskId, p_column: columnId, p_sort: sort });
    if (err) {
      setError(workError(err));
      void reload();
    }
  };

  const onDragOver = (e: DragEvent<HTMLDivElement>, columnId: string) => {
    if (!drag) return;
    e.preventDefault();
    const cards = [...e.currentTarget.querySelectorAll<HTMLElement>("[data-card]")].filter((el) => el.dataset.card !== drag);
    let index = cards.length;
    for (let i = 0; i < cards.length; i++) {
      const r = cards[i].getBoundingClientRect();
      if (e.clientY < r.top + r.height / 2) {
        index = i;
        break;
      }
    }
    if (drop?.column !== columnId || drop.index !== index) setDrop({ column: columnId, index });
  };

  const quickAdd = async (columnId: string, title: string) => {
    const { error: err } = await supabase.rpc("portal_task_create", {
      p_project: project.id,
      p_column: columnId,
      p_title: title,
      p_description: "",
      p_priority: "medium",
      p_labels: [],
      p_start_date: null,
      p_due_at: null,
      p_estimate_minutes: null,
      p_assignees: [],
      p_attachments: [],
      p_checklist: [],
    });
    if (err) {
      setError(workError(err));
      return false;
    }
    void reload();
    return true;
  };

  const archive = async () => {
    const { error: err } = await supabase.rpc("portal_project_archive", { p_id: project.id, p_archived: active });
    if (err) return setError(workError(err));
    void reload();
    router.refresh();
  };

  const removeProject = async () => {
    if (!confirm(`Hapus proyek "${project.name}" beserta ${data.tasks.length} tugas, komentar dan file-nya? Tidak bisa dibatalkan.`)) return;
    const { data: paths, error: err } = await supabase.rpc("portal_project_delete", { p_id: project.id });
    if (err) return setError(workError(err));
    // Files in other people's folders stay (storage only lets each person delete their own uploads).
    const mine = (paths ?? []).filter((p) => p.startsWith(`work/${departmentId}/${me.id}/`));
    if (mine.length) await supabase.storage.from(PORTAL_MEDIA_BUCKET).remove(mine);
    router.push(`/admin/workspace/${departmentId}/tasks`);
  };

  const people = memberIds.map((id) => person(id)).filter((p): p is NonNullable<typeof p> => Boolean(p));

  return (
    <div className="space-y-4">
      {/* Project header */}
      <section className="card-float rounded-[24px] p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <Link href={`/admin/workspace/${departmentId}/tasks`} className="inline-flex items-center gap-1.5 text-xs font-semibold text-silver-600 hover:text-ink-900">
              <IArrowLeft className="h-3.5 w-3.5" />
              Semua proyek
            </Link>
            <h2 className="mt-2 flex items-center gap-2.5 text-2xl font-bold text-ink-900">
              <span className={`h-3.5 w-3.5 rounded-full ${COLOR[project.color].solid}`} />
              {project.name}
              <span className="font-mono text-sm font-semibold text-silver-500">{project.key}</span>
              {!active && <Chip className="bg-silver-100 text-silver-600 ring-silver-200">Diarsipkan</Chip>}
            </h2>
            {project.description && <p className="mt-1 max-w-3xl text-sm whitespace-pre-wrap text-silver-600">{project.description}</p>}
            <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-silver-600">
              <span>{lead ? `Lead: ${lead.name}` : "Tanpa lead"}</span>
              {project.due_date && <span>Target: {formatDate(project.due_date)}</span>}
              <span>
                {done}/{data.tasks.length} selesai · {pct}%
              </span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {active && (
              <button type="button" onClick={() => setCreating(data.columns[0]?.id ?? "")} className="btn-accent">
                <IPlus className="h-4 w-4" />
                Tugas baru
              </button>
            )}
            {manageProject && (
              <button type="button" onClick={() => setEditProject(true)} className="btn-secondary">
                <IPen className="h-4 w-4" />
                Ubah
              </button>
            )}
            {manageProject && (
              <button type="button" onClick={() => void archive()} className="btn-secondary">
                <IArchive className="h-4 w-4" />
                {active ? "Arsipkan" : "Aktifkan"}
              </button>
            )}
            {runs && (
              <button
                type="button"
                onClick={() => void removeProject()}
                className="flex h-10 w-10 items-center justify-center rounded-full text-silver-500 ring-1 ring-silver-200 transition hover:bg-red-50 hover:text-red-600"
                aria-label="Hapus proyek"
                title="Hapus proyek"
              >
                <ITrash className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
        <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-silver-100">
          <div className={`h-full rounded-full ${COLOR[project.color].solid} transition-all`} style={{ width: `${pct}%` }} />
        </div>
      </section>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-52 flex-1 sm:max-w-xs">
          <ISearch className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-silver-500" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`Cari judul atau ${project.key}-…`} className="input !rounded-full !pl-10" />
        </div>
        <select value={who} onChange={(e) => setWho(e.target.value)} className="input !w-auto !rounded-full">
          <option value="">Semua orang</option>
          <option value="me">Tugas saya</option>
          <option value="none">Belum ada penanggung jawab</option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select value={prio} onChange={(e) => setPrio(e.target.value as "" | TaskPriority)} className="input !w-auto !rounded-full">
          <option value="">Semua prioritas</option>
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {PRIORITY[p].label}
            </option>
          ))}
        </select>
        {project.labels.length > 0 && (
          <select value={label} onChange={(e) => setLabel(e.target.value)} className="input !w-auto !rounded-full">
            <option value="">Semua label</option>
            {project.labels.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        )}
        {filtered && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setWho("");
              setPrio("");
              setLabel("");
            }}
            className="inline-flex items-center gap-1 rounded-full px-3 py-2 text-sm font-semibold text-silver-600 hover:bg-white"
          >
            <IX className="h-4 w-4" />
            Reset
          </button>
        )}
        <div className="ml-auto flex rounded-full bg-white p-1 ring-1 ring-silver-200">
          <button
            type="button"
            onClick={() => setView("board")}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold ${view === "board" ? "bg-ink-900 text-white" : "text-ink-800"}`}
          >
            <ILayoutGrid className="h-4 w-4" />
            Papan
          </button>
          <button
            type="button"
            onClick={() => setView("list")}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold ${view === "list" ? "bg-ink-900 text-white" : "text-ink-800"}`}
          >
            <IList className="h-4 w-4" />
            Daftar
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="flex items-start justify-between gap-3 rounded-2xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700 ring-1 ring-red-200">
          {error}
          <button type="button" onClick={() => setError(null)} aria-label="Tutup">
            <IX className="h-4 w-4" />
          </button>
        </div>
      )}

      {view === "board" ? (
        <div className="-mx-4 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6" data-lenis-prevent>
          <div className="flex items-start gap-4">
            {data.columns.map((col, ci) => {
              const cards = byColumn(col.id);
              const total = data.tasks.filter((t) => t.column_id === col.id).length;
              const over = col.wip_limit !== null && total > col.wip_limit;
              return (
                <div
                  key={col.id}
                  onDragOver={(e) => onDragOver(e, col.id)}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrop((d) => (d?.column === col.id ? null : d));
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const id = drag;
                    const target = drop;
                    setDrag(null);
                    setDrop(null);
                    if (id && target) void move(id, target.column, target.index);
                  }}
                  className={`flex w-[300px] shrink-0 flex-col rounded-[22px] p-2.5 transition ${drop?.column === col.id ? "bg-brand-50 ring-2 ring-brand-200" : "bg-silver-100/80"}`}
                >
                  <div className="flex items-center justify-between gap-2 px-1.5 pt-1 pb-2.5">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className={`h-2 w-2 shrink-0 rounded-full ${col.category === "done" ? "bg-emerald-500" : col.category === "review" ? "bg-violet-500" : col.category === "doing" ? "bg-sky-500" : "bg-silver-400"}`} />
                      <span className="truncate text-sm font-bold text-ink-900">{col.name}</span>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${over ? "bg-red-100 text-red-700" : "bg-white text-silver-600"}`}>
                        {total}
                        {col.wip_limit !== null && `/${col.wip_limit}`}
                      </span>
                    </div>
                    {manageProject && (
                      <span className="flex items-center">
                        <button
                          type="button"
                          disabled={ci === 0}
                          onClick={async () => {
                            const { error: err } = await supabase.rpc("portal_column_move", { p_id: col.id, p_step: -1 });
                            if (err) setError(workError(err));
                            void reload();
                          }}
                          className="flex h-7 w-7 items-center justify-center rounded-full text-silver-500 hover:bg-white disabled:opacity-30"
                          aria-label="Geser kolom ke kiri"
                        >
                          <IChevronLeft className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={ci === data.columns.length - 1}
                          onClick={async () => {
                            const { error: err } = await supabase.rpc("portal_column_move", { p_id: col.id, p_step: 1 });
                            if (err) setError(workError(err));
                            void reload();
                          }}
                          className="flex h-7 w-7 items-center justify-center rounded-full text-silver-500 hover:bg-white disabled:opacity-30"
                          aria-label="Geser kolom ke kanan"
                        >
                          <IChevronRight className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditColumn(col)}
                          className="flex h-7 w-7 items-center justify-center rounded-full text-silver-500 hover:bg-white"
                          aria-label="Atur kolom"
                        >
                          <IMore className="h-4 w-4" />
                        </button>
                      </span>
                    )}
                  </div>
                  <div className="flex min-h-16 flex-col gap-2">
                    {cards.map((t, i) => (
                      <div key={t.id}>
                        {drop?.column === col.id && drop.index === i && drag !== t.id && <DropLine />}
                        <Card
                          task={t}
                          projectKey={project.key}
                          labels={project.labels}
                          now={now}
                          tz={tz}
                          done={col.category === "done"}
                          draggable={canEdit(t)}
                          dragging={drag === t.id}
                          onDragStart={(e) => {
                            e.dataTransfer.effectAllowed = "move";
                            e.dataTransfer.setData("text/plain", t.id);
                            setDrag(t.id);
                          }}
                          onDragEnd={() => {
                            setDrag(null);
                            setDrop(null);
                          }}
                          onOpen={() => open(t.id)}
                        />
                      </div>
                    ))}
                    {drop?.column === col.id && drop.index >= cards.filter((c) => c.id !== drag).length && <DropLine />}
                    {cards.length === 0 && !drop && <p className="px-2 py-4 text-center text-xs text-silver-500">{filtered ? "Tidak ada yang cocok" : "Kosong"}</p>}
                  </div>
                  {active && col.category !== "done" && <QuickAdd onAdd={(title) => quickAdd(col.id, title)} onFull={() => setCreating(col.id)} />}
                </div>
              );
            })}
            {manageProject && data.columns.length < 12 && (
              <button
                type="button"
                onClick={() => setEditColumn("new")}
                className="flex w-[220px] shrink-0 items-center justify-center gap-2 rounded-[22px] border-2 border-dashed border-silver-300 py-6 text-sm font-semibold text-silver-600 transition hover:border-silver-400 hover:text-ink-900"
              >
                <IPlus className="h-4 w-4" />
                Kolom baru
              </button>
            )}
          </div>
        </div>
      ) : (
        <ListView ctx={ctx} tasks={visible} now={now} tz={tz} onOpen={open} />
      )}

      {openId && <TaskDialog key={openId} taskId={openId} ctx={ctx} onClose={() => open(null)} />}
      {creating !== null && <NewTaskForm ctx={ctx} columnId={creating} onClose={() => setCreating(null)} onCreated={(id) => open(id)} />}
      {editProject && (
        <ProjectForm
          departmentId={departmentId}
          memberIds={memberIds}
          initial={{
            id: project.id,
            name: project.name,
            key: project.key,
            description: project.description,
            color: project.color,
            lead_id: project.lead_id,
            due_date: project.due_date,
            labels: project.labels,
          }}
          onClose={() => setEditProject(false)}
          onSaved={() => void reload()}
        />
      )}
      {editColumn && <ColumnForm column={editColumn === "new" ? null : editColumn} ctx={ctx} onClose={() => setEditColumn(null)} />}
    </div>
  );
}

function DropLine() {
  return <div className="mb-2 h-1 rounded-full bg-brand-500" />;
}

function Card({
  task: t,
  projectKey,
  labels,
  now,
  tz,
  done,
  draggable,
  dragging,
  onDragStart,
  onDragEnd,
  onOpen,
}: {
  task: BoardTask;
  projectKey: string;
  labels: BoardData["project"]["labels"];
  now: number;
  tz: string;
  done: boolean;
  draggable: boolean;
  dragging: boolean;
  onDragStart: (e: DragEvent<HTMLButtonElement>) => void;
  onDragEnd: () => void;
  onOpen: () => void;
}) {
  const due = dueState(t.due_at, done, now);
  const tags = t.labels.map((id) => labels.find((l) => l.id === id)).filter((l): l is NonNullable<typeof l> => Boolean(l));
  return (
    <button
      type="button"
      data-card={t.id}
      draggable={draggable}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onClick={onOpen}
      className={`group block w-full rounded-2xl bg-white p-3 text-left shadow-[0_1px_2px_rgba(16,24,40,0.06)] ring-1 ring-silver-200 transition hover:ring-silver-400 ${
        dragging ? "opacity-40" : ""
      } ${draggable ? "cursor-grab active:cursor-grabbing" : ""}`}
    >
      {tags.length > 0 && (
        <span className="mb-2 flex flex-wrap gap-1">
          {tags.map((l) => (
            <span key={l.id} className={`rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ${COLOR[l.color].soft}`}>
              {l.name}
            </span>
          ))}
        </span>
      )}
      <span className={`block text-sm leading-snug font-semibold ${done ? "text-silver-500 line-through decoration-silver-300" : "text-ink-900"}`}>{t.title}</span>
      <span className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[11px] text-silver-500">
        <span className="font-mono font-semibold">{taskCode(projectKey, t.number)}</span>
        {(t.priority === "urgent" || t.priority === "high") && (
          <span className={`inline-flex items-center gap-1 font-semibold ${t.priority === "urgent" ? "text-red-600" : "text-orange-600"}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${PRIORITY[t.priority].dot}`} />
            {PRIORITY[t.priority].label}
          </span>
        )}
        {t.due_at && (
          <span
            className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 font-semibold ${
              due === "overdue" ? "bg-red-50 text-red-700" : due === "soon" ? "bg-amber-50 text-amber-700" : ""
            }`}
          >
            <IClock className="h-3 w-3" />
            {formatDateTime(t.due_at, tz).slice(0, 5)}
          </span>
        )}
        {t.checks.total > 0 && (
          <span className={`inline-flex items-center gap-1 ${t.checks.done === t.checks.total ? "font-semibold text-emerald-600" : ""}`}>
            <ICheckSquare className="h-3 w-3" />
            {t.checks.done}/{t.checks.total}
          </span>
        )}
        {t.comments > 0 && (
          <span className="inline-flex items-center gap-1">
            <IChat className="h-3 w-3" />
            {t.comments}
          </span>
        )}
        {t.files > 0 && (
          <span className="inline-flex items-center gap-1">
            <IClip className="h-3 w-3" />
            {t.files}
          </span>
        )}
        {t.pendingReview && <span className="rounded-full bg-violet-50 px-1.5 py-0.5 font-semibold text-violet-700">Review</span>}
        <span className="ml-auto">
          <AvatarStack ids={t.assignees} max={3} size="xs" />
        </span>
      </span>
    </button>
  );
}

function QuickAdd({ onAdd, onFull }: { onAdd: (title: string) => Promise<boolean>; onFull: () => void }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-2 flex w-full items-center gap-1.5 rounded-xl px-2.5 py-2 text-sm font-semibold text-silver-600 transition hover:bg-white hover:text-ink-900"
      >
        <IPlus className="h-4 w-4" />
        Tambah tugas
      </button>
    );
  }
  const submit = async () => {
    const t = title.trim();
    if (!t || busy) return;
    setBusy(true);
    const ok = await onAdd(t);
    setBusy(false);
    if (ok) {
      setTitle("");
      ref.current?.focus();
    }
  };
  return (
    <div className="mt-2 rounded-2xl bg-white p-2 ring-1 ring-silver-200">
      <textarea
        ref={ref}
        autoFocus
        value={title}
        maxLength={200}
        rows={2}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            void submit();
          }
          if (e.key === "Escape") setOpen(false);
        }}
        placeholder="Judul tugas, Enter untuk simpan"
        className="w-full resize-none bg-transparent px-1 text-sm outline-none placeholder:text-silver-500"
      />
      <div className="flex items-center gap-2">
        <button type="button" disabled={busy || !title.trim()} onClick={() => void submit()} className="btn-primary !px-3 !py-1.5 text-xs">
          Tambah
        </button>
        <button type="button" onClick={onFull} className="text-xs font-semibold text-brand-700 hover:text-brand-800">
          Form lengkap
        </button>
        <button type="button" onClick={() => setOpen(false)} className="ml-auto text-silver-500 hover:text-ink-900" aria-label="Tutup">
          <IX className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

function ListView({ ctx, tasks, now, tz, onOpen }: { ctx: BoardContext; tasks: BoardTask[]; now: number; tz: string; onOpen: (id: string) => void }) {
  const { data } = ctx;
  const order = new Map(data.columns.map((c, i) => [c.id, i]));
  const rows = [...tasks].sort(
    (a, b) => (order.get(a.column_id) ?? 0) - (order.get(b.column_id) ?? 0) || PRIORITY[a.priority].rank - PRIORITY[b.priority].rank || a.sort_order - b.sort_order,
  );
  if (rows.length === 0) return <p className="rounded-[24px] bg-white p-8 text-center text-sm text-silver-500 ring-1 ring-silver-200">Tidak ada tugas.</p>;
  return (
    <div className="card-float overflow-hidden rounded-[24px]">
      <div className="overflow-x-auto" data-lenis-prevent>
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="bg-silver-50 text-xs font-semibold uppercase tracking-wide text-silver-500">
            <tr>
              <th className="px-4 py-3">Tugas</th>
              <th className="px-3 py-3">Status</th>
              <th className="px-3 py-3">Prioritas</th>
              <th className="px-3 py-3">Penanggung jawab</th>
              <th className="px-3 py-3">Tenggat</th>
              <th className="px-3 py-3">Checklist</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-silver-100">
            {rows.map((t) => {
              const col = data.columns.find((c) => c.id === t.column_id);
              const due = dueState(t.due_at, col?.category === "done", now);
              return (
                <tr key={t.id} onClick={() => onOpen(t.id)} className="cursor-pointer transition hover:bg-silver-50">
                  <td className="px-4 py-3">
                    <span className="block font-semibold text-ink-900">{t.title}</span>
                    <span className="font-mono text-xs text-silver-500">{taskCode(data.project.key, t.number)}</span>
                  </td>
                  <td className="px-3 py-3">
                    <Chip className={CATEGORY[(col?.category ?? "todo") as ColumnCategory].className}>{col?.name ?? "-"}</Chip>
                  </td>
                  <td className="px-3 py-3">
                    <Chip className={PRIORITY[t.priority].className}>{PRIORITY[t.priority].label}</Chip>
                  </td>
                  <td className="px-3 py-3">{t.assignees.length ? <AvatarStack ids={t.assignees} max={4} size="xs" /> : <span className="text-silver-400">-</span>}</td>
                  <td className={`px-3 py-3 text-xs ${due === "overdue" ? "font-semibold text-red-600" : due === "soon" ? "font-semibold text-amber-700" : "text-silver-600"}`}>
                    {t.due_at ? formatDateTime(t.due_at, tz) : "-"}
                  </td>
                  <td className="px-3 py-3 text-xs text-silver-600">{t.checks.total ? `${t.checks.done}/${t.checks.total}` : "-"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ColumnForm({ column, ctx, onClose }: { column: BoardColumn | null; ctx: BoardContext; onClose: () => void }) {
  const { supabase } = usePortal();
  const [name, setName] = useState(column?.name ?? "");
  const [category, setCategory] = useState<ColumnCategory>(column?.category ?? "doing");
  const [wip, setWip] = useState(column?.wip_limit ? String(column.wip_limit) : "");
  const others = ctx.data.columns.filter((c) => c.id !== column?.id);
  const [moveTo, setMoveTo] = useState(others[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const count = column ? ctx.data.tasks.filter((t) => t.column_id === column.id).length : 0;

  const save = async () => {
    setBusy(true);
    setError(null);
    const limit = wip.trim() ? Math.max(1, Math.min(99, Number.parseInt(wip, 10) || 0)) : null;
    const { error: err } = await supabase.rpc("portal_column_save", {
      p_id: column?.id ?? null,
      p_project: column ? null : ctx.data.project.id,
      p_name: name.trim(),
      p_category: category,
      p_wip: limit,
    });
    setBusy(false);
    if (err) return setError(workError(err));
    await ctx.reload();
    onClose();
  };

  const remove = async () => {
    if (!column) return;
    if (!confirm(count ? `Hapus kolom "${column.name}"? ${count} tugas dipindah ke kolom lain.` : `Hapus kolom "${column.name}"?`)) return;
    setBusy(true);
    const { error: err } = await supabase.rpc("portal_column_delete", { p_id: column.id, p_move_to: count ? moveTo || null : null });
    setBusy(false);
    if (err) return setError(workError(err));
    await ctx.reload();
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={column ? "Atur kolom" : "Kolom baru"}
      size="sm"
      footer={
        <div className="flex items-center justify-end gap-2">
          {column && (
            <button type="button" disabled={busy || others.length === 0} onClick={() => void remove()} className="mr-auto text-sm font-semibold text-red-600 hover:text-red-700 disabled:opacity-40">
              Hapus kolom
            </button>
          )}
          <button type="button" onClick={onClose} className="btn-secondary">
            Batal
          </button>
          <button type="button" disabled={busy || !name.trim()} onClick={() => void save()} className="btn-primary">
            Simpan
          </button>
        </div>
      }
    >
      <div className="space-y-4 p-5">
        <label className="block">
          <span className="label">Nama kolom</span>
          <input className="input" value={name} maxLength={40} autoFocus onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="block">
          <span className="label">Jenis</span>
          <select className="input" value={category} onChange={(e) => setCategory(e.target.value as ColumnCategory)}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY[c].label}: {CATEGORY[c].hint}
              </option>
            ))}
          </select>
          <span className="hint block">Jenis menentukan status tugas. Hasil yang dikirim masuk ke kolom Review; tugas yang diterima pindah ke kolom Selesai.</span>
        </label>
        <label className="block">
          <span className="label">
            Batas WIP <span className="ml-1 text-xs font-medium text-silver-500">opsional</span>
          </span>
          <input className="input" inputMode="numeric" value={wip} placeholder="mis. 5" onChange={(e) => setWip(e.target.value.replace(/\D/g, "").slice(0, 2))} />
          <span className="hint block">Jumlah kartu maksimal yang disarankan; angka jadi merah kalau terlewati.</span>
        </label>
        {column && count > 0 && others.length > 0 && (
          <label className="block">
            <span className="label">Jika dihapus, pindahkan {count} tugas ke</span>
            <select className="input" value={moveTo} onChange={(e) => setMoveTo(e.target.value)}>
              {others.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {error && <p className="text-sm font-medium text-red-600">{error}</p>}
      </div>
    </Modal>
  );
}
