/**
 * Time-zone helpers for the Company Portal (client-safe). Every member sees dates and times in the time zone of the
 * device they use (cookie `bl_tz`, falling back to Vercel's IP time zone, then Jakarta).
 */

export const DEFAULT_TIME_ZONE = "Asia/Jakarta";
export const TIME_ZONE_COOKIE = "bl_tz";

export function isTimeZone(value: unknown): value is string {
  if (typeof value !== "string" || !value || value.length > 64 || !/^[A-Za-z0-9_+\-/]+$/.test(value)) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** The browser's own time zone (client only). */
export function browserTimeZone(): string {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return isTimeZone(tz) ? tz : DEFAULT_TIME_ZONE;
}

/** Wall-clock parts of `date` in `tz`. */
export function zonedParts(tz: string, date: Date | number = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
    weekday: "short",
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "0";
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    hour: Number(get("hour")) % 24,
    minute: Number(get("minute")),
    second: Number(get("second")),
  };
}

/** Minutes ahead of UTC for `tz` at `date` (Jakarta = 420). */
export function offsetMinutes(tz: string, date: Date | number = new Date()): number {
  const d = typeof date === "number" ? new Date(date) : date;
  const p = zonedParts(tz, d);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - Math.floor(d.getTime() / 1000) * 1000) / 60000);
}

function gmt(minutes: number): string {
  const sign = minutes >= 0 ? "+" : "−";
  const abs = Math.abs(minutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return `GMT${sign}${h}${m ? `:${String(m).padStart(2, "0")}` : ""}`;
}

const FIXED_ABBR: Record<string, string> = {
  "Asia/Jakarta": "WIB",
  "Asia/Pontianak": "WIB",
  "Asia/Makassar": "WITA",
  "Asia/Jayapura": "WIT",
  "Asia/Singapore": "SGT",
  "Asia/Kuala_Lumpur": "MYT",
  "Asia/Taipei": "TST",
  "Asia/Hong_Kong": "HKT",
  "Asia/Tokyo": "JST",
  "Asia/Seoul": "KST",
  "Asia/Bangkok": "ICT",
  "Asia/Manila": "PHT",
  "Australia/Perth": "AWST",
  "Asia/Kolkata": "IST",
  "Asia/Dubai": "GST",
  UTC: "UTC",
  "Etc/UTC": "UTC",
};

/** Short zone name: WIB / WITA / WIT for Indonesia, SGT, JST…, AEST / AEDT for eastern Australia, else GMT+x. */
export function zoneAbbr(tz: string, date: Date | number = new Date()): string {
  if (FIXED_ABBR[tz]) return FIXED_ABBR[tz];
  const off = offsetMinutes(tz, date);
  if (/^Australia\/(Sydney|Melbourne|Canberra|Hobart|ACT|NSW|Victoria|Tasmania)$/.test(tz)) return off === 660 ? "AEDT" : "AEST";
  if (/^Australia\/(Brisbane|Lindeman|Queensland)$/.test(tz)) return "AEST";
  if (/^Australia\/(Adelaide|South)$/.test(tz)) return off === 630 ? "ACDT" : "ACST";
  if (/^Australia\/(Darwin|North)$/.test(tz)) return "ACST";
  return gmt(off);
}

export function gmtLabel(tz: string, date: Date | number = new Date()): string {
  return gmt(offsetMinutes(tz, date));
}

const CITY_NAMES: Record<string, string> = {
  "Asia/Singapore": "Singapura",
  "Asia/Hong_Kong": "Hong Kong",
  "Asia/Ujung_Pandang": "Makassar",
};

/** "Asia/Jakarta" → "Jakarta", "America/New_York" → "New York". */
export function cityOf(tz: string): string {
  return CITY_NAMES[tz] ?? (tz.split("/").pop() ?? tz).replace(/_/g, " ");
}

/** Country name in Indonesian from an ISO code ("ID" → "Indonesia"). */
export function countryName(code: string | null | undefined): string | null {
  if (!code || !/^[A-Z]{2}$/i.test(code)) return null;
  try {
    return new Intl.DisplayNames(["id"], { type: "region" }).of(code.toUpperCase()) ?? null;
  } catch {
    return null;
  }
}

export function greeting(hour: number): string {
  if (hour >= 4 && hour < 11) return "Selamat pagi";
  if (hour >= 11 && hour < 15) return "Selamat siang";
  if (hour >= 15 && hour < 18) return "Selamat sore";
  return "Selamat malam";
}

/** "sama", "+1 jam", "−4 jam", "+1 jam 30 mnt" (other zone compared with mine). */
export function zoneDiffLabel(minutes: number): string {
  if (minutes === 0) return "sama";
  const sign = minutes > 0 ? "+" : "−";
  const abs = Math.abs(minutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return `${sign}${h ? `${h} jam` : ""}${h && m ? " " : ""}${m ? `${m} mnt` : ""}`;
}

export function zoneDiffSentence(minutes: number): string {
  if (minutes === 0) return "sama dengan waktu Anda";
  const abs = Math.abs(minutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  const span = `${h ? `${h} jam` : ""}${h && m ? " " : ""}${m ? `${m} menit` : ""}`;
  return `${span} ${minutes > 0 ? "lebih cepat" : "lebih lambat"} dari Anda`;
}

/** Day or night at that wall-clock hour. */
export function isDaytime(hour: number): boolean {
  return hour >= 6 && hour < 18;
}

/** Head office + the five route countries, in the fixed route order. */
export const WORLD_CLOCKS: { country: string; city: string; tz: string; flag: string; note?: string }[] = [
  { country: "Indonesia", city: "Jakarta", tz: "Asia/Jakarta", flag: "id", note: "Kantor pusat" },
  { country: "Singapura", city: "Singapura", tz: "Asia/Singapore", flag: "sg" },
  { country: "Taiwan", city: "Taipei", tz: "Asia/Taipei", flag: "tw" },
  { country: "Australia", city: "Sydney", tz: "Australia/Sydney", flag: "au" },
  { country: "Hong Kong", city: "Hong Kong", tz: "Asia/Hong_Kong", flag: "hk" },
  { country: "Jepang", city: "Tokyo", tz: "Asia/Tokyo", flag: "jp" },
];

// A shared clock for components that show the current time (one interval per step, only while something listens).
type Ticker = { now: number; listeners: Set<() => void>; timer: ReturnType<typeof setInterval> | null };
const tickers = new Map<number, Ticker>();

function ticker(step: number): Ticker {
  let t = tickers.get(step);
  if (!t) {
    t = { now: Math.floor(Date.now() / step) * step, listeners: new Set(), timer: null };
    tickers.set(step, t);
  }
  return t;
}

export function subscribeNow(step: number, onChange: () => void): () => void {
  const t = ticker(step);
  t.listeners.add(onChange);
  if (!t.timer) {
    const tick = () => {
      const next = Math.floor(Date.now() / step) * step;
      if (next !== t.now) {
        t.now = next;
        t.listeners.forEach((l) => l());
      }
    };
    tick();
    t.timer = setInterval(tick, Math.min(step, 1000));
  }
  return () => {
    t.listeners.delete(onChange);
    if (t.listeners.size === 0 && t.timer) {
      clearInterval(t.timer);
      t.timer = null;
    }
  };
}

export function readNow(step: number): number {
  const t = ticker(step);
  if (!t.timer) t.now = Math.floor(Date.now() / step) * step;
  return t.now;
}
