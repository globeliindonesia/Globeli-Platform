"use client";

import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { Flag } from "@/components/site/ui";
import { fireAndForget, timeAgo } from "@/lib/portal/shared";
import {
  browserTimeZone,
  cityOf,
  countryName,
  DEFAULT_TIME_ZONE,
  gmtLabel,
  greeting,
  isDaytime,
  offsetMinutes,
  readNow,
  subscribeNow,
  TIME_ZONE_COOKIE,
  WORLD_CLOCKS,
  zoneAbbr,
  zoneDiffLabel,
  zoneDiffSentence,
  zonedParts,
} from "@/lib/portal/time";
import { IClock, IMapPin, IMoon, ISun } from "./icons";
import { Popover } from "./popover";
import { usePortal } from "./portal-context";

export type Place = { city: string | null; country: string | null; timeZone: string | null };

type TimeContextValue = { tz: string; place: Place; serverNow: number };

const TimeContext = createContext<TimeContextValue>({
  tz: DEFAULT_TIME_ZONE,
  place: { city: null, country: null, timeZone: null },
  serverNow: 0,
});

const never = () => () => {};

/**
 * The member's time zone for every date and time in the portal. The server renders with the saved cookie (or the
 * IP time zone); the browser's own zone takes over after hydration, is saved in the cookie (so server pages follow)
 * and on the profile (so colleagues see the member's local time).
 */
export function TimeProvider({
  initialTz,
  savedTz,
  place,
  serverNow,
  children,
}: {
  initialTz: string;
  savedTz: string | null;
  place: Place;
  serverNow: number;
  children: ReactNode;
}) {
  const router = useRouter();
  const { supabase } = usePortal();
  const tz = useSyncExternalStore(never, browserTimeZone, () => initialTz);
  const synced = useRef(false);

  useEffect(() => {
    const local = browserTimeZone();
    if (local !== initialTz) {
      const secure = window.location.protocol === "https:" ? "; secure" : "";
      document.cookie = `${TIME_ZONE_COOKIE}=${local}; path=/; max-age=31536000; samesite=lax${secure}`;
      router.refresh();
    }
    if (local !== savedTz && !synced.current) {
      synced.current = true;
      fireAndForget(supabase.rpc("portal_set_timezone", { p_timezone: local }));
    }
  }, [initialTz, savedTz, router, supabase]);

  const value = useMemo(() => ({ tz, place, serverNow }), [tz, place, serverNow]);
  return <TimeContext.Provider value={value}>{children}</TimeContext.Provider>;
}

export function useTimeZone(): string {
  return useContext(TimeContext).tz;
}

/** Current time, rounded down to `step` ms and refreshed every step; the server's time during hydration. */
export function useNow(step = 1000): number {
  const { serverNow } = useContext(TimeContext);
  const subscribe = useCallback((onChange: () => void) => subscribeNow(step, onChange), [step]);
  const getSnapshot = useCallback(() => readNow(step), [step]);
  return useSyncExternalStore(subscribe, getSnapshot, () => Math.floor(serverNow / step) * step);
}

/** "5 mnt", "kemarin"… that keeps itself up to date, with the exact date and time on hover. */
export function TimeAgo({ value, className = "", suffix = "" }: { value: string; className?: string; suffix?: string }) {
  const tz = useTimeZone();
  const now = useNow(30_000);
  const date = new Date(value);
  const exact = new Intl.DateTimeFormat("id-ID", { timeZone: tz, dateStyle: "full", timeStyle: "short" }).format(date);
  return (
    <time dateTime={value} title={`${exact} ${zoneAbbr(tz, date)}`} className={className}>
      {timeAgo(value, Math.max(now, date.getTime()), tz)}
      {suffix}
    </time>
  );
}

function formatClock(tz: string, now: number, seconds = false) {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    ...(seconds ? { second: "2-digit" } : {}),
    hourCycle: "h23",
  }).format(now);
}

function whereLabel(tz: string, place: Place): string {
  if (place.timeZone === tz && place.city) {
    const country = countryName(place.country);
    return country ? `${place.city}, ${country}` : place.city;
  }
  return cityOf(tz);
}

/** Header clock in the member's local time; opens the head office + route country clocks. */
export function PortalClock() {
  const { tz, place } = useContext(TimeContext);
  const now = useNow(1000);
  const anchor = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const date = new Date(now);
  const parts = zonedParts(tz, date);
  const myOffset = offsetMinutes(tz, date);
  const shortDate = new Intl.DateTimeFormat("id-ID", { timeZone: tz, weekday: "short", day: "numeric", month: "short" }).format(date);
  const longDate = new Intl.DateTimeFormat("id-ID", { timeZone: tz, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(date);

  return (
    <>
      <button
        ref={anchor}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={`Jam ${formatClock(tz, now)} ${zoneAbbr(tz, date)}`}
        aria-expanded={open}
        className="group flex h-10 items-center gap-2.5 rounded-full border border-silver-200 bg-white px-3 text-left transition hover:-translate-y-0.5 hover:border-silver-300"
      >
        <span className="relative hidden h-6 w-6 items-center justify-center rounded-full bg-ink-900 text-white sm:flex">
          {isDaytime(parts.hour) ? <ISun className="h-3.5 w-3.5 text-amber-300" /> : <IMoon className="h-3.5 w-3.5 text-sky-200" />}
        </span>
        <span className="leading-none">
          <span className="block font-mono text-[13px] font-semibold tracking-tight text-ink-900 tabular-nums" suppressHydrationWarning>
            {formatClock(tz, now)}
            <span className="ml-1 text-[10px] font-bold text-brand-700">{zoneAbbr(tz, date)}</span>
          </span>
          <span className="mt-0.5 hidden text-[10.5px] text-silver-500 lg:block" suppressHydrationWarning>
            {shortDate}
          </span>
        </span>
      </button>

      <Popover anchor={anchor} open={open} onClose={() => setOpen(false)} align="end" prefer="bottom" className="w-[340px] max-w-[calc(100vw-1.5rem)] p-2">
        <div className="relative overflow-hidden rounded-2xl bg-ink-900 p-5 text-white">
          <div className="dot-grid absolute inset-0 opacity-[0.12]" />
          <div className="bg-brand-gradient absolute inset-x-0 top-0 h-1" />
          <div className="relative">
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-white/60">{greeting(parts.hour)}</p>
            <p className="mt-2 font-mono text-4xl font-semibold tracking-tight tabular-nums" suppressHydrationWarning>
              {formatClock(tz, now, true)}
            </p>
            <p className="mt-1 text-sm text-white/80" suppressHydrationWarning>
              {longDate}
            </p>
            <p className="mt-3 flex items-center gap-1.5 text-xs text-white/70">
              <IMapPin className="h-3.5 w-3.5 text-brand-300" />
              {whereLabel(tz, place)} · {zoneAbbr(tz, date)} ({gmtLabel(tz, date)})
            </p>
          </div>
        </div>
        <p className="px-3 pt-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-silver-500">Kantor &amp; negara rute</p>
        <ul className="pb-1">
          {WORLD_CLOCKS.map((c) => {
            const p = zonedParts(c.tz, date);
            const diff = offsetMinutes(c.tz, date) - myOffset;
            const mine = c.tz === tz;
            return (
              <li key={c.tz} className={`flex items-center gap-3 rounded-xl px-3 py-2 ${mine ? "bg-brand-50/70" : ""}`}>
                <Flag code={c.flag} className="h-4 w-[22px]" />
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block truncate text-sm font-semibold text-ink-900">{c.country}</span>
                  <span className="block truncate text-[11px] text-silver-500">
                    {c.note ? `${c.note} · ` : ""}
                    {c.city} · {zoneAbbr(c.tz, date)}
                  </span>
                </span>
                <span className="text-right leading-tight">
                  <span className="flex items-center justify-end gap-1 font-mono text-sm font-semibold text-ink-900 tabular-nums" suppressHydrationWarning>
                    {isDaytime(p.hour) ? <ISun className="h-3 w-3 text-amber-500" /> : <IMoon className="h-3 w-3 text-sky-500" />}
                    {formatClock(c.tz, now)}
                  </span>
                  <span className={`block text-[10.5px] ${mine ? "font-semibold text-brand-700" : "text-silver-500"}`}>
                    {mine ? "waktu Anda" : zoneDiffLabel(diff)}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
        <p className="flex items-start gap-1.5 border-t border-silver-100 px-3 pt-2.5 pb-1.5 text-[11px] text-silver-500">
          <IClock className="mt-px h-3.5 w-3.5 shrink-0" />
          Semua jam dan tanggal di portal mengikuti zona waktu perangkat Anda.
        </p>
      </Popover>
    </>
  );
}

/** A colleague's local time ("21.05 JST · 2 jam lebih cepat dari Anda"). */
export function ColleagueTime({ tz: theirTz, compact = false }: { tz: string | null; compact?: boolean }) {
  const myTz = useTimeZone();
  const now = useNow(30_000);
  if (!theirTz) return <span className="text-silver-500">-</span>;
  const date = new Date(now);
  const diff = offsetMinutes(theirTz, date) - offsetMinutes(myTz, date);
  const p = zonedParts(theirTz, date);
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5" suppressHydrationWarning>
      {isDaytime(p.hour) ? <ISun className="h-3.5 w-3.5 text-amber-500" /> : <IMoon className="h-3.5 w-3.5 text-sky-500" />}
      <span className="font-mono font-semibold tabular-nums">{formatClock(theirTz, now)}</span>
      <span className="text-silver-500">
        {zoneAbbr(theirTz, date)}
        {compact ? (diff ? ` · ${zoneDiffLabel(diff)}` : "") : ` · ${cityOf(theirTz)} · ${zoneDiffSentence(diff)}`}
      </span>
    </span>
  );
}
