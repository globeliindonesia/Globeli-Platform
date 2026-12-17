"use client";

import Link from "next/link";
import { greeting, zoneAbbr, zonedParts } from "@/lib/portal/time";
import { PersonName } from "./avatar";
import { openComposer, type ComposeMode } from "./feed/composer";
import { AvatarStack } from "./feed/post-parts";
import { IAward, IMegaphone, IPen, IPoll } from "./icons";
import { usePortal } from "./portal-context";
import { useIsOnline } from "./presence";
import { useNow, useTimeZone } from "./time";

const ACTIONS: { mode: ComposeMode; label: string; icon: typeof IPen; owner?: boolean }[] = [
  { mode: "post", label: "Tulis postingan", icon: IPen },
  { mode: "poll", label: "Buat polling", icon: IPoll },
  { mode: "kudos", label: "Beri apresiasi", icon: IAward },
  { mode: "announcement", label: "Pengumuman", icon: IMegaphone, owner: true },
];

/** Beranda hero: live greeting and local time, who is online now, shortcuts into the composer. */
export function HomeHero({ birthdaysToday }: { birthdaysToday: string[] }) {
  const { me, people } = usePortal();
  const tz = useTimeZone();
  const now = useNow(1000);
  const isOnline = useIsOnline();
  const parts = zonedParts(tz, now);
  const firstName = me.name.split(" ")[0];
  const date = new Intl.DateTimeFormat("id-ID", { timeZone: tz, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(now);
  const time = new Intl.DateTimeFormat("id-ID", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now);
  const online = people.filter((p) => p.id !== me.id && isOnline(p.id, p.lastSeen));
  const birthday = birthdaysToday.includes(me.id);

  return (
    <section className="relative overflow-hidden rounded-[28px] bg-ink-900 p-6 text-white shadow-[0_30px_80px_-40px_rgba(22,22,23,0.9)] sm:p-7">
      <div className="dot-grid absolute inset-0 opacity-[0.10] invert" />
      <div className="bg-brand-gradient absolute -top-24 -right-16 h-64 w-64 rounded-full opacity-70 blur-[2px]" />
      <div className="absolute -right-4 -bottom-20 h-48 w-48 rounded-full border border-white/10" />
      <div className="absolute top-6 right-6 h-20 w-20 rounded-full border border-white/15" />
      <div className="relative">
        <p className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-[0.25em] text-white/60" suppressHydrationWarning>
          {greeting(parts.hour)}
          <span className="h-1 w-1 rounded-full bg-white/40" />
          <span className="font-mono tracking-normal normal-case">
            {time} {zoneAbbr(tz, now)}
          </span>
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
          {birthday ? "Selamat ulang tahun, " : "Halo, "}
          <span className="text-gradient-brand">{firstName}</span>
          {birthday ? " 🎂" : ""}
        </h1>
        <p className="mt-1 text-sm text-white/70" suppressHydrationWarning>
          {date}
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          {online.length > 0 ? (
            <Link href="/admin/people" className="inline-flex items-center gap-2.5 rounded-full bg-white/10 py-1 pr-3.5 pl-1 text-sm ring-1 ring-white/15 transition hover:bg-white/15">
              <AvatarStack ids={online.map((p) => p.id)} max={4} />
              <span>
                <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-emerald-400 align-middle" />
                {online.length} rekan online
              </span>
            </Link>
          ) : (
            <span className="rounded-full bg-white/10 px-3.5 py-1.5 text-sm text-white/70 ring-1 ring-white/15">Belum ada rekan lain yang online</span>
          )}
          {birthdaysToday.filter((id) => id !== me.id).length > 0 && (
            <span className="rounded-full bg-white/10 px-3.5 py-1.5 text-sm ring-1 ring-white/15">
              🎉 {birthdaysToday.filter((id) => id !== me.id).length} rekan berulang tahun hari ini
            </span>
          )}
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          {ACTIONS.filter((a) => !a.owner || me.isOwner).map((a) => {
            const Icon = a.icon;
            return (
              <button
                key={a.mode}
                type="button"
                onClick={() => openComposer(a.mode)}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm font-semibold text-ink-900 transition hover:-translate-y-0.5 hover:shadow-[0_12px_30px_-12px_rgba(255,255,255,0.6)] sm:justify-start"
              >
                <Icon className="h-4 w-4 text-brand-600" />
                {a.label}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/** Side card: members with the portal open right now (live). */
export function OnlineCard() {
  const { me, people } = usePortal();
  const isOnline = useIsOnline();
  const online = people.filter((p) => p.id !== me.id && isOnline(p.id, p.lastSeen));
  return (
    <section className="card-float rounded-[24px] p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-silver-500">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70 motion-reduce:hidden" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
          </span>
          Online · {online.length}
        </h2>
        <Link href="/admin/people" className="text-xs font-semibold text-brand-700 hover:underline">
          Semua
        </Link>
      </div>
      {online.length === 0 ? (
        <p className="text-sm text-silver-500">Belum ada rekan lain yang online.</p>
      ) : (
        <ul className="space-y-3">
          {online.slice(0, 8).map((p) => (
            <li key={p.id} className="pop-in">
              <PersonName person={p} size="sm" />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
