"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Avatar } from "@/components/portal/avatar";
import { IBriefcase, ICalendar, IClock, IGrid, ILayoutGrid, IRecord, IVideo } from "@/components/portal/icons";
import { usePortal } from "@/components/portal/portal-context";
import { useNow } from "@/components/portal/time";
import { clockLabel } from "@/lib/portal/work";
import { startWorkSession } from "./actions";

export type TabKey = "overview" | "room" | "tasks" | "schedule" | "attendance" | "recordings";

const TABS: { key: TabKey; label: string; path: string; icon: ReactNode }[] = [
  { key: "overview", label: "Ringkasan", path: "", icon: <IGrid className="h-4 w-4" /> },
  { key: "room", label: "Ruang kerja", path: "/room", icon: <IVideo className="h-4 w-4" /> },
  { key: "tasks", label: "Tugas & proyek", path: "/tasks", icon: <ILayoutGrid className="h-4 w-4" /> },
  { key: "schedule", label: "Jadwal & izin", path: "/schedule", icon: <ICalendar className="h-4 w-4" /> },
  { key: "attendance", label: "Absensi", path: "/attendance", icon: <IClock className="h-4 w-4" /> },
  { key: "recordings", label: "Rekaman", path: "/recordings", icon: <IRecord className="h-4 w-4" /> },
];

/** Tab bar of a department workspace (active state from the URL). */
export function WorkspaceTabs({ departmentId, tabs, counts = {} }: { departmentId: string; tabs: TabKey[]; counts?: Partial<Record<TabKey, number>> }) {
  const pathname = usePathname();
  const base = `/admin/workspace/${departmentId}`;
  return (
    <nav className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" data-lenis-prevent>
      {TABS.filter((t) => tabs.includes(t.key)).map((t) => {
        const href = base + t.path;
        const active = t.path === "" ? pathname === base : pathname.startsWith(href);
        const count = counts[t.key] ?? 0;
        return (
          <Link
            key={t.key}
            href={href}
            className={`inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition ${
              active ? "bg-ink-900 text-white" : "bg-white text-ink-800 ring-1 ring-silver-200 hover:ring-silver-400"
            }`}
          >
            {t.icon}
            {t.label}
            {count > 0 && <span className={`rounded-full px-2 py-0.5 text-xs ${active ? "bg-white/20" : "bg-brand-100 text-brand-700"}`}>{count}</span>}
          </Link>
        );
      })}
    </nav>
  );
}

/** "Berlangsung 01:12:33" ticking from the session start. */
export function LiveClock({ since, className = "" }: { since: string; className?: string }) {
  const now = useNow(1000);
  return <span className={`font-mono tabular-nums ${className}`}>{clockLabel((now - new Date(since).getTime()) / 1000)}</span>;
}

/** Leader button: starts the department's work session and opens the room. */
export function StartSessionButton({ departmentId, className = "btn-accent", label = "Mulai sesi kerja" }: { departmentId: string; className?: string; label?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        disabled={busy}
        className={className}
        onClick={async () => {
          setBusy(true);
          setError(null);
          const res = await startWorkSession(departmentId, "");
          if (res.error) {
            setBusy(false);
            return setError(res.error);
          }
          router.push(`/admin/workspace/${departmentId}/room`);
        }}
      >
        <IVideo className="h-4 w-4" />
        {busy ? "Memulai…" : label}
      </button>
      {error && <span className="text-xs font-medium text-red-600">{error}</span>}
    </span>
  );
}

/** A row of small avatars (people in the room, assignees…). */
export function AvatarStack({ ids, max = 5, size = "sm" }: { ids: string[]; max?: number; size?: "xs" | "sm" }) {
  const { person } = usePortal();
  if (ids.length === 0) return null;
  return (
    <span className="flex items-center">
      <span className="flex -space-x-2">
        {ids.slice(0, max).map((id) => (
          <span key={id} className="rounded-full ring-2 ring-white">
            <Avatar person={person(id)} size={size} />
          </span>
        ))}
      </span>
      {ids.length > max && <span className="ml-1.5 text-xs font-semibold text-silver-600">+{ids.length - max}</span>}
    </span>
  );
}

export function EmptyState({ icon = <IBriefcase className="h-6 w-6" />, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-[24px] border border-dashed border-silver-300 px-6 py-10 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-silver-100 text-silver-500">{icon}</span>
      <p className="mt-3 font-semibold text-ink-900">{title}</p>
      {children && <div className="mt-1 max-w-md text-sm text-silver-600">{children}</div>}
    </div>
  );
}

export function Chip({ className, children }: { className: string; children: ReactNode }) {
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${className}`}>{children}</span>;
}
