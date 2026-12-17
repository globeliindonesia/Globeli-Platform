"use client";

import { useMemo, useState } from "react";
import type { PortalPerson } from "@/lib/portal/shared";
import { Avatar } from "./avatar";
import { ICheck, ISearch, IX } from "./icons";
import { usePortal } from "./portal-context";

/** Searchable multi-select of portal members (tag people, group members). */
export function PeoplePicker({
  selected,
  onChange,
  exclude = [],
  max = 50,
  height = "h-72",
}: {
  selected: string[];
  onChange: (ids: string[]) => void;
  exclude?: string[];
  max?: number;
  height?: string;
}) {
  const { people, me, person } = usePortal();
  const [query, setQuery] = useState("");
  const pool = useMemo(() => people.filter((p) => p.id !== me.id && !exclude.includes(p.id)), [people, me.id, exclude]);
  const q = query.trim().toLowerCase();
  const list = q
    ? pool.filter((p) => [p.name, p.username, p.email, p.position, p.code].some((v) => v?.toLowerCase().includes(q)))
    : pool;
  const toggle = (p: PortalPerson) =>
    onChange(selected.includes(p.id) ? selected.filter((x) => x !== p.id) : selected.length < max ? [...selected, p.id] : selected);

  return (
    <div className="space-y-3">
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selected.map((id) => {
            const p = person(id);
            return (
              <span key={id} className="inline-flex items-center gap-1.5 rounded-full bg-ink-900 py-1 pr-1.5 pl-1 text-xs font-semibold text-white">
                <Avatar person={p} size="xs" />
                {p?.name.split(" ")[0] ?? "?"}
                <button
                  type="button"
                  onClick={() => onChange(selected.filter((x) => x !== id))}
                  className="rounded-full p-0.5 hover:bg-white/20"
                  aria-label="Hapus"
                >
                  <IX className="h-3 w-3" />
                </button>
              </span>
            );
          })}
        </div>
      )}
      <div className="relative">
        <ISearch className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-silver-500" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari nama, jabatan atau ID"
          className="input rounded-full pl-10"
        />
      </div>
      <ul className={`${height} space-y-0.5 overflow-y-auto`} data-lenis-prevent>
        {list.map((p) => {
          const on = selected.includes(p.id);
          return (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => toggle(p)}
                className={`flex w-full items-center gap-3 rounded-2xl px-2.5 py-2 text-left transition ${on ? "bg-brand-50" : "hover:bg-silver-50"}`}
              >
                <Avatar person={p} size="md" showOnline />
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block truncate text-sm font-semibold text-ink-900">{p.name}</span>
                  <span className="block truncate text-xs text-silver-500">{p.position ?? "Pegawai"}</span>
                </span>
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full border-2 transition ${
                    on ? "border-brand-600 bg-brand-600 text-white" : "border-silver-300"
                  }`}
                >
                  {on && <ICheck className="h-3.5 w-3.5" />}
                </span>
              </button>
            </li>
          );
        })}
        {list.length === 0 && <li className="py-8 text-center text-sm text-silver-500">Tidak ditemukan.</li>}
      </ul>
    </div>
  );
}
