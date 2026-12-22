"use client";

import Link from "next/link";
import { Fragment, useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Avatar } from "@/components/portal/avatar";
import { IBriefcase, ICheck, ICopy, ICrown, IGrid, IMail, IMenu, ISearch, IUsers, IX } from "@/components/portal/icons";
import { MessageButton } from "@/components/portal/message-button";
import { usePortal } from "@/components/portal/portal-context";
import { useIsOnline } from "@/components/portal/presence";
import { RANK_LABELS, type PortalPerson } from "@/lib/portal/shared";

export type DirectoryDepartment = {
  id: string;
  name: string;
  description: string;
  headId: string | null;
  functions: { id: string; name: string; managerId: string | null }[];
};
export type Membership = { departmentId: string | null; functionId: string | null };

const NO_DEPT = "__none";
const NO_POSITION = "Belum ada jabatan";

/** One colour family per department (in display order), so a department keeps its colour everywhere on the page. */
const TONES = [
  { dot: "bg-brand-500", bar: "bg-brand-gradient", band: "from-brand-100/80 via-white to-amber-50", text: "text-brand-700", soft: "bg-brand-50 text-brand-700 ring-brand-200" },
  { dot: "bg-sky-500", bar: "bg-gradient-to-r from-sky-400 to-sky-600", band: "from-sky-100/80 via-white to-sky-50", text: "text-sky-700", soft: "bg-sky-50 text-sky-700 ring-sky-200" },
  { dot: "bg-violet-500", bar: "bg-gradient-to-r from-violet-400 to-violet-600", band: "from-violet-100/80 via-white to-violet-50", text: "text-violet-700", soft: "bg-violet-50 text-violet-700 ring-violet-200" },
  { dot: "bg-emerald-500", bar: "bg-gradient-to-r from-emerald-400 to-emerald-600", band: "from-emerald-100/80 via-white to-emerald-50", text: "text-emerald-700", soft: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  { dot: "bg-rose-500", bar: "bg-gradient-to-r from-rose-400 to-rose-600", band: "from-rose-100/80 via-white to-rose-50", text: "text-rose-700", soft: "bg-rose-50 text-rose-700 ring-rose-200" },
  { dot: "bg-amber-500", bar: "bg-gradient-to-r from-amber-400 to-amber-600", band: "from-amber-100/80 via-white to-amber-50", text: "text-amber-700", soft: "bg-amber-50 text-amber-800 ring-amber-200" },
] as const;
const NEUTRAL = { dot: "bg-silver-400", bar: "bg-silver-300", band: "from-silver-100 via-white to-silver-50", text: "text-silver-600", soft: "bg-silver-100 text-ink-800 ring-silver-200" };
type Tone = (typeof TONES)[number] | typeof NEUTRAL;

type Row = PortalPerson & {
  deptId: string;
  deptName: string;
  fnId: string | null;
  fnName: string | null;
  /** "Kepala departemen", "Platform Manager"… */
  lead: string | null;
  tone: Tone;
};

const lower = (v: string | null | undefined) => (v ?? "").toLowerCase();
const compact = (v: string | null | undefined) => lower(v).replace(/[^a-z0-9]/g, "");

/** Name, ID pegawai (with or without the dash), login email, position, department or function. */
function matches(p: Row, q: string): boolean {
  if (!q) return true;
  const needle = q.toLowerCase().replace(/^@/, "");
  if ([p.name, p.email, p.code, p.position, p.deptName, p.fnName].some((v) => lower(v).includes(needle))) return true;
  const c = compact(needle);
  return c.length >= 2 && compact(p.code).includes(c);
}

/** Highlights the part of `text` that matches the search. */
function Mark({ text, q }: { text: string; q: string }) {
  const needle = q.trim().toLowerCase().replace(/^@/, "");
  if (!needle) return <>{text}</>;
  const i = text.toLowerCase().indexOf(needle);
  if (i === -1) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded bg-brand-100 px-0.5 text-ink-900">{text.slice(i, i + needle.length)}</mark>
      {text.slice(i + needle.length)}
    </>
  );
}

export function Directory({
  initialQuery,
  initialDepartment,
  departments,
  memberships,
}: {
  initialQuery: string;
  initialDepartment: string | null;
  departments: DirectoryDepartment[];
  memberships: Record<string, Membership>;
}) {
  const { people, me } = usePortal();
  const isOnline = useIsOnline();
  const [query, setQuery] = useState(initialQuery);
  const [dept, setDept] = useState<string | null>(initialDepartment);
  const [groupBy, setGroupBy] = useState<"department" | "position">("department");
  const [view, setView] = useState<"grid" | "list">("grid");
  const q = useDeferredValue(query.trim());
  const searchRef = useRef<HTMLInputElement>(null);

  // "/" jumps to the search box, Escape clears it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
      if (e.key === "/" && !typing) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const deptTone = useMemo(() => new Map(departments.map((d, i) => [d.id, TONES[i % TONES.length] as Tone])), [departments]);

  const rows: Row[] = useMemo(() => {
    const byId = new Map(departments.map((d) => [d.id, d]));
    return people.map((p) => {
      const m = memberships[p.id];
      const d = m?.departmentId ? byId.get(m.departmentId) : undefined;
      const fn = d && m?.functionId ? d.functions.find((f) => f.id === m.functionId) : undefined;
      const managed = d?.functions.find((f) => f.managerId === p.id);
      const lead = p.rank === "founder" ? RANK_LABELS.founder : d?.headId === p.id ? "Kepala departemen" : managed ? `Manager ${managed.name}` : null;
      return {
        ...p,
        deptId: d?.id ?? NO_DEPT,
        deptName: d?.name ?? "Belum ada departemen",
        fnId: fn?.id ?? managed?.id ?? null,
        fnName: fn?.name ?? managed?.name ?? null,
        lead,
        tone: d ? (deptTone.get(d.id) ?? NEUTRAL) : NEUTRAL,
      };
    });
  }, [people, memberships, departments, deptTone]);

  const deptCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of rows) map.set(r.deptId, (map.get(r.deptId) ?? 0) + 1);
    return map;
  }, [rows]);
  const filtered = useMemo(() => rows.filter((r) => matches(r, q) && (!dept || r.deptId === dept)), [rows, q, dept]);
  const online = rows.filter((p) => isOnline(p.id, p.lastSeen)).length;
  const leaders = rows.filter((r) => r.lead).length;
  const hasUnassigned = (deptCounts.get(NO_DEPT) ?? 0) > 0;

  const sortPeople = (list: Row[]) =>
    [...list].sort(
      (a, b) =>
        Number(Boolean(b.lead)) - Number(Boolean(a.lead)) ||
        (a.rank === "founder" ? -1 : 0) - (b.rank === "founder" ? -1 : 0) ||
        a.positionOrder - b.positionOrder ||
        a.name.localeCompare(b.name, "id"),
    );

  const positionGroups = useMemo(() => {
    const map = new Map<string, { name: string; order: number; people: Row[] }>();
    for (const p of filtered) {
      const name = p.position ?? NO_POSITION;
      const cur = map.get(name) ?? { name, order: p.position ? p.positionOrder : 99999, people: [] };
      cur.people.push(p);
      map.set(name, cur);
    }
    return [...map.values()].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, "id"));
  }, [filtered]);

  const deptGroups = [...departments.map((d) => ({ dept: d, id: d.id })), ...(hasUnassigned ? [{ dept: null, id: NO_DEPT }] : [])]
    .map((g) => ({ ...g, people: filtered.filter((p) => p.deptId === g.id) }))
    .filter((g) => g.people.length > 0);

  const chips = [
    ...departments.map((d) => ({ id: d.id, name: d.name, tone: deptTone.get(d.id) ?? NEUTRAL, count: deptCounts.get(d.id) ?? 0 })),
    ...(hasUnassigned ? [{ id: NO_DEPT, name: "Belum ada departemen", tone: NEUTRAL as Tone, count: deptCounts.get(NO_DEPT) ?? 0 }] : []),
  ];

  return (
    <div className="space-y-6">
      {/* Summary */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Pegawai aktif" value={rows.length} icon={<IUsers className="h-4 w-4" />} />
        <Stat label="Sedang online" value={online} icon={<span className="h-2.5 w-2.5 rounded-full bg-emerald-500 ring-4 ring-emerald-100" />} />
        <Stat label="Departemen" value={departments.length} icon={<IBriefcase className="h-4 w-4" />} />
        <Stat label="Pimpinan" value={leaders} icon={<ICrown className="h-4 w-4" />} />
      </div>

      {/* Toolbar */}
      <div className="card-float sticky top-[72px] z-20 rounded-[24px] p-3 sm:p-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[240px] flex-1">
            <ISearch className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-silver-500" />
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setQuery("");
              }}
              className="input rounded-full pr-16 pl-10"
              placeholder="Cari nama, ID pegawai atau email login"
              aria-label="Cari pegawai"
              autoFocus={Boolean(initialQuery)}
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-1 text-silver-500 hover:bg-silver-100 hover:text-ink-900"
                aria-label="Hapus pencarian"
              >
                <IX className="h-4 w-4" />
              </button>
            ) : (
              <kbd className="pointer-events-none absolute top-1/2 right-4 hidden -translate-y-1/2 rounded-md border border-silver-200 bg-silver-50 px-1.5 py-0.5 font-mono text-[11px] text-silver-500 sm:block">
                /
              </kbd>
            )}
          </div>
          <Segmented
            value={groupBy}
            onChange={setGroupBy}
            options={[
              ["department", "Per departemen"],
              ["position", "Per jabatan"],
            ]}
          />
          <div className="inline-flex rounded-full bg-silver-100 p-1">
            {(
              [
                ["grid", IGrid, "Tampilan kartu"],
                ["list", IMenu, "Tampilan daftar"],
              ] as const
            ).map(([key, Icon, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setView(key)}
                aria-label={label}
                title={label}
                className={`rounded-full p-2 transition ${view === key ? "bg-white text-ink-900 shadow-sm" : "text-silver-500 hover:text-ink-900"}`}
              >
                <Icon className="h-4 w-4" />
              </button>
            ))}
          </div>
        </div>
        <div className="-mx-1 mt-3 flex gap-1.5 overflow-x-auto px-1 pb-1">
          <Chip active={dept === null} onClick={() => setDept(null)}>
            Semua departemen <span className="opacity-60">{rows.length}</span>
          </Chip>
          {chips.map((c) => (
            <Chip key={c.id} active={dept === c.id} onClick={() => setDept(dept === c.id ? null : c.id)}>
              <span className={`h-2 w-2 rounded-full ${c.tone.dot}`} />
              {c.name} <span className="opacity-60">{c.count}</span>
            </Chip>
          ))}
        </div>
      </div>

      <p className="text-sm text-silver-600">
        {q || dept ? (
          <>
            <strong className="text-ink-900">{filtered.length}</strong> dari {rows.length} pegawai cocok
            {q ? (
              <>
                {" "}
                dengan “<span className="font-semibold text-ink-900">{q}</span>”
              </>
            ) : null}
          </>
        ) : (
          <>
            {rows.length} pegawai di {departments.length} departemen
          </>
        )}
      </p>

      {filtered.length === 0 && (
        <div className="card-float rounded-[28px] px-6 py-14 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-silver-100 text-silver-500">
            <ISearch className="h-6 w-6" />
          </span>
          <p className="mt-4 font-semibold text-ink-900">Tidak ada pegawai yang cocok</p>
          <p className="mt-1 text-sm text-silver-600">Coba nama lain, ID pegawai (mis. BL-0001) atau email login.</p>
          {(q || dept) && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setDept(null);
              }}
              className="btn-secondary mt-5 !py-2 text-sm"
            >
              Tampilkan semua
            </button>
          )}
        </div>
      )}

      {groupBy === "department"
        ? deptGroups.map((g) => {
            const tone = g.dept ? (deptTone.get(g.dept.id) ?? NEUTRAL) : NEUTRAL;
            const all = rows.filter((r) => r.deptId === g.id);
            const head = g.dept?.headId ? rows.find((r) => r.id === g.dept!.headId) : null;
            const onlineHere = all.filter((p) => isOnline(p.id, p.lastSeen)).length;
            // Head and people without a function first, then each function in order with its manager first.
            const fnOrder = new Map((g.dept?.functions ?? []).map((f, i) => [f.id, i + 1]));
            const ordered = [...g.people].sort(
              (a, b) =>
                (a.rank === "founder" ? -1 : 0) - (b.rank === "founder" ? -1 : 0) ||
                Number(b.id === g.dept?.headId) - Number(a.id === g.dept?.headId) ||
                (a.fnId ? (fnOrder.get(a.fnId) ?? 99) : 0) - (b.fnId ? (fnOrder.get(b.fnId) ?? 99) : 0) ||
                Number(Boolean(b.lead)) - Number(Boolean(a.lead)) ||
                a.positionOrder - b.positionOrder ||
                a.name.localeCompare(b.name, "id"),
            );
            return (
              <section key={g.id} className="card-float overflow-hidden rounded-[28px]">
                <div className={`h-1.5 ${tone.bar}`} />
                <header className={`relative bg-gradient-to-br ${tone.band} px-5 pt-5 pb-4 sm:px-7`}>
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className={`flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.25em] ${tone.text}`}>
                        <span className="h-px w-6 bg-current" />
                        Departemen
                      </p>
                      <h2 className="mt-1.5 text-xl font-bold tracking-tight text-ink-900 sm:text-2xl">{g.dept?.name ?? "Belum ada departemen"}</h2>
                      {g.dept?.description ? (
                        <p className="mt-1 line-clamp-2 max-w-2xl text-sm text-silver-600">{g.dept.description}</p>
                      ) : !g.dept ? (
                        <p className="mt-1 text-sm text-silver-600">Pegawai yang belum dimasukkan ke departemen oleh Executive Lead.</p>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded-full bg-white px-3 py-1 font-semibold text-ink-800 ring-1 ring-silver-200">
                        {all.length} pegawai
                      </span>
                      <span className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1 font-semibold text-ink-800 ring-1 ring-silver-200">
                        <span className="h-2 w-2 rounded-full bg-emerald-500" />
                        {onlineHere} online
                      </span>
                    </div>
                  </div>
                  {(head || (g.dept?.functions.length ?? 0) > 0) && (
                    <div className="mt-4 flex flex-wrap gap-2">
                      {head && <LeaderPill person={head} label="Kepala departemen" />}
                      {g.dept?.functions.map((f) => {
                        const m = rows.find((r) => r.id === f.managerId);
                        return m ? <LeaderPill key={f.id} person={m} label={`Manager ${f.name}`} /> : null;
                      })}
                    </div>
                  )}
                </header>
                <div className="px-4 py-5 sm:px-6">
                  <People list={ordered} view={view} q={q} meId={me.id} isOnline={isOnline} showDept={false} />
                </div>
              </section>
            );
          })
        : filtered.length > 0 && (
            <div className={view === "grid" ? "grid gap-x-4 gap-y-7 sm:grid-cols-2 xl:grid-cols-3" : "space-y-7"}>
              {positionGroups.map((g) => {
                const n = g.people.length;
                const span = view === "list" ? "" : n >= 3 ? "sm:col-span-2 xl:col-span-3" : n === 2 ? "sm:col-span-2" : "";
                return (
                  <section key={g.name} className={`space-y-3 ${span}`}>
                    <h2 className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.25em] text-silver-500">
                      <span className="h-px w-6 bg-gradient-to-r from-brand-400 to-brand-600" />
                      {g.name}
                      <span className="rounded-full bg-white px-2 py-0.5 text-[11px] tracking-normal text-ink-800 ring-1 ring-silver-200">{n}</span>
                    </h2>
                    <People list={sortPeople(g.people)} view={view} q={q} meId={me.id} isOnline={isOnline} showDept cols={Math.min(n, 3)} />
                  </section>
                );
              })}
            </div>
          )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------

function People({
  list,
  view,
  q,
  meId,
  isOnline,
  showDept,
  cols = 3,
}: {
  cols?: number;
  list: Row[];
  view: "grid" | "list";
  q: string;
  meId: string;
  isOnline: (id: string, lastSeen?: string | null) => boolean;
  showDept: boolean;
}) {
  if (view === "list") {
    return (
      <ul className="divide-y divide-silver-100 overflow-hidden rounded-[20px] ring-1 ring-silver-200">
        {list.map((p) => (
          <li key={p.id} className="grid items-center gap-3 bg-white px-4 py-3 transition hover:bg-silver-50 md:grid-cols-[minmax(0,2fr)_7rem_minmax(0,1.6fr)_7.5rem]">
            <Link href={`/admin/people/${p.id}`} className="flex min-w-0 items-center gap-3">
              <Avatar person={p} size="md" showOnline />
              <span className="min-w-0 leading-tight">
                <span className="flex items-center gap-1.5">
                  <span className="truncate font-semibold text-ink-900">
                    <Mark text={p.name} q={q} />
                  </span>
                  {p.rank === "founder" && <ICrown className="h-3.5 w-3.5 shrink-0 text-brand-600" />}
                  {p.id === meId && <span className="rounded-full bg-brand-50 px-1.5 py-0.5 text-[10px] font-bold text-brand-700">Anda</span>}
                </span>
                <span className="block truncate text-xs text-silver-500">
                  {p.lead ?? p.position ?? RANK_LABELS[p.rank]}
                  {showDept && p.deptId !== NO_DEPT ? ` · ${p.deptName}` : ""}
                  {!showDept && p.fnName && !p.lead ? ` · ${p.fnName}` : ""}
                </span>
              </span>
            </Link>
            <span className="font-mono text-xs text-ink-800">{p.code ? <Mark text={p.code} q={q} /> : "-"}</span>
            <span className="min-w-0">{p.email && <EmailLine email={p.email} q={q} />}</span>
            <span className="flex items-center gap-1.5 md:justify-end">
              <span className={`text-xs ${isOnline(p.id, p.lastSeen) ? "font-semibold text-emerald-600" : "text-silver-400"}`}>
                {isOnline(p.id, p.lastSeen) ? "Online" : "Offline"}
              </span>
              {p.id !== meId ? (
                <MessageButton
                  userId={p.id}
                  compact
                  label={`Chat dengan ${p.name}`}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-ink-800 ring-1 ring-silver-200 transition hover:bg-ink-900 hover:text-white"
                />
              ) : (
                <span className="hidden h-9 w-9 md:block" />
              )}
            </span>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <ul className={`grid gap-4 ${cols >= 3 ? "sm:grid-cols-2 xl:grid-cols-3" : cols === 2 ? "sm:grid-cols-2" : ""}`}>
      {list.map((p) => {
        const on = isOnline(p.id, p.lastSeen);
        return (
          <li key={p.id} className="group relative flex flex-col overflow-hidden rounded-[24px] bg-white ring-1 ring-silver-200 transition duration-300 hover:-translate-y-1 hover:shadow-[0_18px_40px_-18px_rgba(17,20,28,0.35)]">
            <div className={`absolute inset-x-0 top-0 h-20 bg-gradient-to-br ${p.tone.band}`} />
            <div className="absolute inset-x-0 top-0 h-20 opacity-60 dot-grid" />
            {p.lead && <div className={`absolute inset-x-0 top-0 h-1 ${p.tone.bar}`} />}
            <Link href={`/admin/people/${p.id}`} className="relative flex flex-1 flex-col items-center px-5 pt-7 pb-4 text-center">
              <Avatar person={p} size="xl" showOnline className="rounded-full ring-4 ring-white shadow-md" />
              <span className="mt-3 flex items-center gap-1.5">
                <span className="font-semibold text-ink-900">
                  <Mark text={p.name} q={q} />
                </span>
                {p.rank === "founder" && <ICrown className="h-4 w-4 text-brand-600" aria-label={RANK_LABELS.founder} />}
              </span>
              <span className="mt-0.5 text-sm text-silver-600">{p.position ?? RANK_LABELS[p.rank]}</span>
              <span className="mt-3 flex flex-wrap justify-center gap-1.5 text-[11px]">
                {p.lead && p.rank !== "founder" && <span className={`rounded-full px-2 py-0.5 font-semibold ring-1 ${p.tone.soft}`}>{p.lead}</span>}
                {showDept && p.deptId !== NO_DEPT && <span className={`rounded-full px-2 py-0.5 font-semibold ring-1 ${p.tone.soft}`}>{p.deptName}</span>}
                {p.fnName && !p.lead && <span className="rounded-full bg-silver-100 px-2 py-0.5 font-semibold text-ink-800">{p.fnName}</span>}
                {p.code && (
                  <span className="rounded-full bg-ink-900 px-2 py-0.5 font-mono text-white">
                    <Mark text={p.code} q={q} />
                  </span>
                )}
                {p.id === meId && <span className="rounded-full bg-brand-50 px-2 py-0.5 font-bold text-brand-700">Anda</span>}
              </span>
            </Link>
            <div className="relative flex items-center gap-2 border-t border-silver-100 bg-silver-50/60 px-4 py-3">
              <span className="min-w-0 flex-1">{p.email ? <EmailLine email={p.email} q={q} /> : <span className="text-xs text-silver-400">Tanpa email</span>}</span>
              <span className={`hidden shrink-0 items-center gap-1 text-[11px] font-semibold sm:flex ${on ? "text-emerald-600" : "text-silver-400"}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${on ? "bg-emerald-500" : "bg-silver-300"}`} />
                {on ? "Online" : "Offline"}
              </span>
              {p.id !== meId ? (
                <MessageButton
                  userId={p.id}
                  compact
                  label={`Chat dengan ${p.name}`}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink-900 text-white transition hover:bg-ink-700"
                />
              ) : (
                <span className="h-9 w-0" />
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** The login email with a copy button. */
function EmailLine({ email, q }: { email: string; q: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-xs text-silver-600">
      <IMail className="h-3.5 w-3.5 shrink-0" />
      <a href={`mailto:${email}`} className="truncate hover:text-ink-900" title={`Email login: ${email}`}>
        <Mark text={email} q={q} />
      </a>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(email);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          } catch {
            /* clipboard blocked: nothing to do */
          }
        }}
        title={copied ? "Tersalin" : "Salin email"}
        aria-label="Salin email"
        className="shrink-0 rounded-full p-1 text-silver-400 transition hover:bg-silver-100 hover:text-ink-900"
      >
        {copied ? <ICheck className="h-3.5 w-3.5 text-emerald-600" /> : <ICopy className="h-3.5 w-3.5" />}
      </button>
    </span>
  );
}

function LeaderPill({ person, label }: { person: Row; label: string }) {
  return (
    <Link
      href={`/admin/people/${person.id}`}
      className="flex items-center gap-2 rounded-full bg-white py-1 pr-3 pl-1 text-xs ring-1 ring-silver-200 transition hover:ring-silver-300"
    >
      <Avatar person={person} size="sm" showOnline />
      <span className="leading-tight">
        <span className="block font-semibold text-ink-900">{person.name}</span>
        <span className="block text-[10px] text-silver-500">{label}</span>
      </span>
    </Link>
  );
}

function Stat({ label, value, icon }: { label: string; value: number; icon: ReactNode }) {
  return (
    <div className="card-float flex items-center justify-between gap-3 rounded-[22px] p-4">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-silver-500">{label}</p>
        <p className="mt-1 font-display text-3xl font-bold text-ink-900">{value}</p>
      </div>
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-silver-100 text-ink-800">{icon}</span>
    </div>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
        active ? "bg-ink-900 text-white" : "bg-silver-100 text-ink-800 hover:bg-silver-200"
      }`}
    >
      {children}
    </button>
  );
}

function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: readonly (readonly [T, string])[] }) {
  return (
    <div className="inline-flex rounded-full bg-silver-100 p-1" role="tablist">
      {options.map(([key, label]) => (
        <Fragment key={key}>
          <button
            type="button"
            role="tab"
            aria-selected={value === key}
            onClick={() => onChange(key)}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${value === key ? "bg-white text-ink-900 shadow-sm" : "text-silver-600 hover:text-ink-900"}`}
          >
            {label}
          </button>
        </Fragment>
      ))}
    </div>
  );
}
