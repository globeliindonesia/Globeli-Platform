"use client";

import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";
import { Avatar } from "@/components/portal/avatar";
import { ICrown, IGrid, IMail, IMenu, ISearch, IX } from "@/components/portal/icons";
import { MessageButton } from "@/components/portal/message-button";
import { usePortal } from "@/components/portal/portal-context";
import { isOnline, RANK_LABELS, type PortalPerson } from "@/lib/portal/shared";

const NO_POSITION = "Belum ada jabatan";

function matches(p: PortalPerson, q: string) {
  if (!q) return true;
  const needle = q.toLowerCase().replace(/^@/, "");
  return [p.name, p.email, p.username, p.code, p.position].some((v) => v?.toLowerCase().includes(needle));
}

/** Company directory: grouped by position, instant search on name, email, username and employee ID. */
export function Directory({ initialQuery }: { initialQuery: string }) {
  const { people, me } = usePortal();
  const [query, setQuery] = useState(initialQuery);
  const [position, setPosition] = useState<string | null>(null);
  const [view, setView] = useState<"grid" | "list">("grid");
  const q = useDeferredValue(query.trim());

  const positions = useMemo(() => {
    const map = new Map<string, { name: string; order: number; count: number }>();
    for (const p of people) {
      const name = p.position ?? NO_POSITION;
      const cur = map.get(name) ?? { name, order: p.position ? p.positionOrder : 99999, count: 0 };
      cur.count++;
      map.set(name, cur);
    }
    return [...map.values()].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, "id"));
  }, [people]);

  const groups = useMemo(() => {
    const filtered = people.filter((p) => matches(p, q) && (!position || (p.position ?? NO_POSITION) === position));
    return positions
      .map((pos) => ({ ...pos, people: filtered.filter((p) => (p.position ?? NO_POSITION) === pos.name) }))
      .filter((g) => g.people.length > 0);
  }, [people, positions, q, position]);
  const total = groups.reduce((n, g) => n + g.people.length, 0);
  const online = people.filter((p) => isOnline(p.lastSeen)).length;

  return (
    <div className="space-y-6">
      <div className="card-float sticky top-[72px] z-20 rounded-[24px] p-3 sm:p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[240px] flex-1">
            <ISearch className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-silver-500" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="input rounded-full pl-10"
              placeholder="Cari nama, email, username atau ID pegawai"
              aria-label="Cari pegawai"
              autoFocus={Boolean(initialQuery)}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-1 text-silver-500 hover:bg-silver-100 hover:text-ink-900"
                aria-label="Hapus pencarian"
              >
                <IX className="h-4 w-4" />
              </button>
            )}
          </div>
          <div className="inline-flex rounded-full bg-silver-100 p-1">
            {(
              [
                ["grid", IGrid, "Kartu"],
                ["list", IMenu, "Daftar"],
              ] as const
            ).map(([key, Icon, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setView(key)}
                aria-label={label}
                className={`rounded-full p-2 transition ${view === key ? "bg-white text-ink-900 shadow-sm" : "text-silver-500 hover:text-ink-900"}`}
              >
                <Icon className="h-4 w-4" />
              </button>
            ))}
          </div>
        </div>
        <div className="-mx-1 mt-3 flex gap-1.5 overflow-x-auto px-1 pb-1">
          <button
            type="button"
            onClick={() => setPosition(null)}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
              position === null ? "bg-ink-900 text-white" : "bg-silver-100 text-ink-800 hover:bg-silver-200"
            }`}
          >
            Semua · {people.length}
          </button>
          {positions.map((p) => (
            <button
              key={p.name}
              type="button"
              onClick={() => setPosition(position === p.name ? null : p.name)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                position === p.name ? "bg-ink-900 text-white" : "bg-silver-100 text-ink-800 hover:bg-silver-200"
              }`}
            >
              {p.name} · {p.count}
            </button>
          ))}
        </div>
      </div>

      <p className="flex items-center gap-2 text-sm text-silver-600">
        <span className="h-2 w-2 rounded-full bg-emerald-500" />
        {online} sedang online · {total} dari {people.length} pegawai ditampilkan
      </p>

      {groups.length === 0 && (
        <div className="card-float rounded-[24px] p-12 text-center">
          <p className="font-semibold text-ink-900">Tidak ada yang cocok</p>
          <p className="mt-1 text-sm text-silver-600">Coba cari dengan nama lain, email, username atau ID pegawai (mis. BL-0001).</p>
        </div>
      )}

      {groups.map((g) => (
        <section key={g.name} className="space-y-3">
          <h2 className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.25em] text-silver-500">
            <span className="h-px w-6 bg-gradient-to-r from-brand-400 to-brand-600" />
            {g.name}
            <span className="rounded-full bg-white px-2 py-0.5 text-[11px] tracking-normal text-ink-800 ring-1 ring-silver-200">
              {g.people.length}
            </span>
          </h2>
          {view === "grid" ? (
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {g.people.map((p) => (
                <li key={p.id} className="card-float group relative overflow-hidden rounded-[24px] transition hover:-translate-y-1">
                  <div className="absolute inset-x-0 top-0 h-16 bg-gradient-to-br from-silver-100 via-white to-silver-200" />
                  {p.rank !== "staff" && <div className="bg-brand-gradient absolute inset-x-0 top-0 h-1" />}
                  <Link href={`/admin/people/${p.id}`} className="relative flex flex-col items-center px-5 pt-6 pb-4 text-center">
                    <Avatar person={p} size="xl" showOnline className="ring-4 ring-white rounded-full" />
                    <span className="mt-3 flex items-center gap-1.5">
                      <span className="font-semibold text-ink-900">{p.name}</span>
                      {p.rank !== "staff" && <ICrown className="h-4 w-4 text-brand-600" aria-label={RANK_LABELS[p.rank]} />}
                    </span>
                    <span className="text-sm text-silver-600">{p.position ?? RANK_LABELS[p.rank]}</span>
                    <span className="mt-2 flex flex-wrap justify-center gap-1.5 text-[11px]">
                      {p.code && <span className="rounded-full bg-silver-100 px-2 py-0.5 font-mono text-ink-800">{p.code}</span>}
                      {p.username && <span className="rounded-full bg-silver-100 px-2 py-0.5 font-mono text-ink-800">@{p.username}</span>}
                    </span>
                  </Link>
                  <div className="relative flex items-center gap-2 border-t border-silver-100 px-4 py-3">
                    {p.email && (
                      <a
                        href={`mailto:${p.email}`}
                        className="flex min-w-0 flex-1 items-center gap-1.5 truncate text-xs text-silver-600 hover:text-ink-900"
                      >
                        <IMail className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{p.email}</span>
                      </a>
                    )}
                    {p.id === me.id ? (
                      <span className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-bold text-brand-700">Anda</span>
                    ) : (
                      <MessageButton
                        userId={p.id}
                        compact
                        label={`Chat dengan ${p.name}`}
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-ink-900 text-white transition hover:bg-ink-700"
                      />
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="card-float divide-y divide-silver-100 overflow-hidden rounded-[24px]">
              {g.people.map((p) => (
                <li key={p.id} className="flex items-center gap-3 px-4 py-3 transition hover:bg-silver-50">
                  <Link href={`/admin/people/${p.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                    <Avatar person={p} size="md" showOnline />
                    <span className="min-w-0 leading-tight">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate font-semibold text-ink-900">{p.name}</span>
                        {p.rank !== "staff" && <ICrown className="h-3.5 w-3.5 shrink-0 text-brand-600" />}
                      </span>
                      <span className="block truncate text-xs text-silver-500">{p.position ?? RANK_LABELS[p.rank]}</span>
                    </span>
                  </Link>
                  <span className="hidden min-w-0 flex-1 truncate text-sm text-silver-600 md:block">{p.email}</span>
                  <span className="hidden w-24 font-mono text-xs text-silver-500 sm:block">{p.code}</span>
                  {p.id !== me.id && (
                    <MessageButton
                      userId={p.id}
                      compact
                      label={`Chat dengan ${p.name}`}
                      className="flex h-9 w-9 items-center justify-center rounded-full text-ink-800 ring-1 ring-silver-200 transition hover:bg-ink-900 hover:text-white"
                    />
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
