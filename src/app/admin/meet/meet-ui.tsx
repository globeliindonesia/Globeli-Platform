"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Avatar } from "@/components/portal/avatar";
import { ICalendar, IChevronLeft, IChevronRight, IClock, IVideo } from "@/components/portal/icons";
import { usePortal } from "@/components/portal/portal-context";
import { useNow, useTimeZone } from "@/components/portal/time";
import { MEETING_STATUS, RSVP_LABELS, formatClock, type MeetingStatus } from "@/lib/portal/meet";
import { dayKey, formatDate, formatTime } from "@/lib/portal/shared";

export type MeetingRow = {
  id: string;
  title: string;
  agenda: string;
  status: MeetingStatus;
  starts_at: string;
  ends_at: string;
  host_id: string | null;
  started_at: string | null;
  members: { user_id: string; role: string; rsvp: string; in_room: boolean }[];
};

export function StatusChip({ status, className = "" }: { status: MeetingStatus; className?: string }) {
  const s = MEETING_STATUS[status];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${s.className} ${className}`}>
      {status === "live" && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-500" />}
      {s.label}
    </span>
  );
}

export function AvatarStack({ ids, max = 5 }: { ids: string[]; max?: number }) {
  const { person } = usePortal();
  const shown = ids.slice(0, max);
  return (
    <span className="flex items-center">
      <span className="flex -space-x-2">
        {shown.map((id) => (
          <Avatar key={id} person={person(id)} size="sm" className="ring-2 ring-white rounded-full" />
        ))}
      </span>
      {ids.length > max && <span className="ml-2 text-xs font-semibold text-silver-600">+{ids.length - max}</span>}
    </span>
  );
}

/** "Rabu, 18 Desember · 10.00-11.00 WIB" in the viewer's zone. */
export function MeetingTime({ m, withDate = true }: { m: Pick<MeetingRow, "starts_at" | "ends_at">; withDate?: boolean }) {
  const tz = useTimeZone();
  const zone = new Intl.DateTimeFormat("id-ID", { timeZone: tz, timeZoneName: "short" })
    .formatToParts(new Date(m.starts_at))
    .find((p) => p.type === "timeZoneName")?.value;
  return (
    <span>
      {withDate && `${formatDate(m.starts_at, { weekday: "long", day: "numeric", month: "long" }, tz)} · `}
      {formatTime(m.starts_at, tz)}-{formatTime(m.ends_at, tz)}
      {zone ? ` ${zone}` : ""}
    </span>
  );
}

function LiveTimer({ since }: { since: string }) {
  const now = useNow(1000);
  return <span className="font-mono tabular-nums">{formatClock(now - new Date(since).getTime())}</span>;
}

export function MeetingCard({ m }: { m: MeetingRow }) {
  const { me, person } = usePortal();
  const mine = m.members.find((x) => x.user_id === me.id);
  const host = person(m.host_id);
  const inRoom = m.members.filter((x) => x.in_room).map((x) => x.user_id);
  const live = m.status === "live";
  return (
    <li
      className={`card-float group relative overflow-hidden rounded-[24px] transition hover:-translate-y-0.5 ${
        live ? "ring-2 ring-red-200" : ""
      }`}
    >
      <Link href={`/admin/meet/${m.id}`} className="absolute inset-0" aria-label={m.title} />
      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
        <div
          className={`flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-2xl text-center ${
            live ? "bg-red-500 text-white" : "bg-ink-900 text-white"
          }`}
        >
          {live ? <IVideo className="h-6 w-6" /> : <DateBadge iso={m.starts_at} />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <StatusChip status={m.status} />
            {mine && mine.role !== "participant" && (
              <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700">
                {mine.role === "host" ? "Anda host" : "Anda co-host"}
              </span>
            )}
            {mine && mine.role === "participant" && m.status === "approved" && (
              <span className="text-xs text-silver-500">{RSVP_LABELS[mine.rsvp as keyof typeof RSVP_LABELS]}</span>
            )}
            {!mine && <span className="text-xs text-silver-500">Anda tidak diundang</span>}
          </div>
          <h3 className="mt-1.5 truncate text-lg font-semibold text-ink-900">{m.title}</h3>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-silver-600">
            <span className="inline-flex items-center gap-1.5">
              <IClock className="h-4 w-4" />
              <MeetingTime m={m} />
            </span>
            {host && <span>Host: {host.name}</span>}
          </p>
        </div>
        <div className="relative flex items-center gap-3 sm:justify-end">
          <AvatarStack ids={live && inRoom.length ? inRoom : m.members.map((x) => x.user_id)} />
          {live && m.started_at && (
            <span className="rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-600">
              <LiveTimer since={m.started_at} />
            </span>
          )}
          {mine && (m.status === "live" || m.status === "approved") && (
            <Link
              href={`/admin/meet/${m.id}/room`}
              className={`relative z-10 ${live ? "btn-accent" : "btn-secondary"} !px-4 !py-2 text-sm`}
            >
              {live ? "Gabung" : "Buka ruang"}
            </Link>
          )}
        </div>
      </div>
    </li>
  );
}

function DateBadge({ iso }: { iso: string }) {
  const tz = useTimeZone();
  const day = formatDate(iso, { day: "numeric" }, tz);
  const month = formatDate(iso, { month: "short" }, tz);
  return (
    <>
      <span className="text-lg leading-none font-bold">{day}</span>
      <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-white/70">{month}</span>
    </>
  );
}

/** Meetings grouped by calendar day in the viewer's zone. */
export function MeetingList({ meetings, empty }: { meetings: MeetingRow[]; empty: string }) {
  const tz = useTimeZone();
  const now = useNow(60_000);
  const groups = useMemo(() => {
    const map = new Map<string, MeetingRow[]>();
    for (const m of meetings) {
      const key = dayKey(m.starts_at, tz);
      map.set(key, [...(map.get(key) ?? []), m]);
    }
    return [...map.entries()];
  }, [meetings, tz]);
  if (meetings.length === 0) {
    return (
      <div className="card-float flex flex-col items-center rounded-[28px] px-6 py-14 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-silver-100 text-silver-500">
          <ICalendar className="h-7 w-7" />
        </span>
        <p className="mt-4 font-semibold text-ink-900">{empty}</p>
      </div>
    );
  }
  const today = dayKey(now, tz);
  const tomorrow = dayKey(now + 24 * 3600 * 1000, tz);
  return (
    <div className="space-y-6">
      {groups.map(([key, list]) => (
        <section key={key}>
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-silver-500">
            {key === today ? "Hari ini" : key === tomorrow ? "Besok" : formatDate(key, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
          </h2>
          <ul className="space-y-3">
            {list.map((m) => (
              <MeetingCard key={m.id} m={m} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Month calendar (Monday first). `month` is YYYY-MM. */
export function MeetCalendar({ meetings, month }: { meetings: MeetingRow[]; month: string }) {
  const tz = useTimeZone();
  const now = useNow(60_000);
  const [y, mo] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, mo - 1, 1));
  const days = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7;
  const cells: (string | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`),
  ];
  while (cells.length % 7) cells.push(null);
  const byDay = new Map<string, MeetingRow[]>();
  for (const m of meetings) {
    const key = dayKey(m.starts_at, tz);
    byDay.set(key, [...(byDay.get(key) ?? []), m]);
  }
  const shift = (n: number) => {
    const d = new Date(Date.UTC(y, mo - 1 + n, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  };
  const today = dayKey(now, tz);
  const title = first.toLocaleDateString("id-ID", { month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <div className="card-float overflow-hidden rounded-[28px]">
      <div className="flex items-center justify-between gap-3 border-b border-silver-100 px-5 py-4">
        <h2 className="text-lg font-semibold text-ink-900 capitalize">{title}</h2>
        <div className="flex items-center gap-1">
          <Link href={`/admin/meet?tab=kalender&bulan=${shift(-1)}`} className="rounded-full p-2 text-silver-600 hover:bg-silver-100" aria-label="Bulan sebelumnya">
            <IChevronLeft className="h-5 w-5" />
          </Link>
          <Link href="/admin/meet?tab=kalender" className="rounded-full px-3 py-1.5 text-sm font-semibold text-ink-800 hover:bg-silver-100">
            Hari ini
          </Link>
          <Link href={`/admin/meet?tab=kalender&bulan=${shift(1)}`} className="rounded-full p-2 text-silver-600 hover:bg-silver-100" aria-label="Bulan berikutnya">
            <IChevronRight className="h-5 w-5" />
          </Link>
        </div>
      </div>
      <div className="grid grid-cols-7 border-b border-silver-100 bg-silver-50 text-center text-[11px] font-semibold uppercase tracking-wider text-silver-500">
        {["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map((d) => (
          <div key={d} className="py-2">
            {d}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {cells.map((key, i) => {
          const list = key ? (byDay.get(key) ?? []) : [];
          return (
            <div
              key={key ?? `x${i}`}
              className={`min-h-[92px] border-r border-b border-silver-100 p-1.5 sm:min-h-[110px] sm:p-2 ${key ? "" : "bg-silver-50/60"} ${
                (i + 1) % 7 === 0 ? "border-r-0" : ""
              }`}
            >
              {key && (
                <>
                  <span
                    className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                      key === today ? "bg-brand-gradient text-white" : "text-ink-800"
                    }`}
                  >
                    {Number(key.slice(8))}
                  </span>
                  <ul className="mt-1 space-y-1">
                    {list.slice(0, 3).map((m) => (
                      <li key={m.id}>
                        <Link
                          href={`/admin/meet/${m.id}`}
                          title={m.title}
                          className={`block truncate rounded-lg px-1.5 py-1 text-[11px] font-semibold leading-tight ${
                            m.status === "live"
                              ? "bg-red-500 text-white"
                              : m.status === "pending"
                                ? "bg-amber-50 text-amber-800"
                                : m.status === "approved"
                                  ? "bg-ink-900 text-white"
                                  : "bg-silver-100 text-silver-600"
                          }`}
                        >
                          <span className="hidden sm:inline">{formatTime(m.starts_at, tz)} </span>
                          {m.title}
                        </Link>
                      </li>
                    ))}
                    {list.length > 3 && <li className="px-1 text-[11px] font-semibold text-silver-500">+{list.length - 3} lagi</li>}
                  </ul>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
