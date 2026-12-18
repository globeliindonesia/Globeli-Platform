/**
 * The one date format of the whole app (owner's rule, 2026-12-18): dd/mm/yyyy, optionally with the weekday in front
 * ("Kamis, 18/12/2026") or the time after it ("18/12/2026 14.05"). Client-safe, no imports.
 *
 * Plain calendar dates (YYYY-MM-DD: birthdays, join dates, due dates) are never shifted by a time zone; timestamps are
 * shown in `timeZone` (the portal passes the viewer's zone; the default is Jakarta).
 */

const DEFAULT_ZONE = "Asia/Jakarta";
const PLAIN_DATE = /^\d{4}-\d{2}-\d{2}$/;

type DateInput = string | number | Date | null | undefined;

function resolve(value: DateInput, timeZone: string): { date: Date; zone: string } | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "string" && PLAIN_DATE.test(value)) return { date: new Date(`${value}T00:00:00Z`), zone: "UTC" };
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : { date, zone: timeZone };
}

/** "18/12/2026" ("-" when empty or invalid). */
export function formatDMY(value: DateInput, timeZone: string = DEFAULT_ZONE): string {
  const r = resolve(value, timeZone);
  if (!r) return "-";
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: r.zone, day: "2-digit", month: "2-digit", year: "numeric" }).formatToParts(
    r.date,
  );
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  return `${part("day")}/${part("month")}/${part("year")}`;
}

/** "14.05" (24-hour clock). */
export function formatHM(value: DateInput, timeZone: string = DEFAULT_ZONE): string {
  const r = resolve(value, timeZone);
  if (!r) return "-";
  return new Intl.DateTimeFormat("id-ID", { timeZone: r.zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(r.date);
}

/** "Kamis" / "Kam". */
export function formatWeekday(value: DateInput, timeZone: string = DEFAULT_ZONE, style: "long" | "short" = "long"): string {
  const r = resolve(value, timeZone);
  if (!r) return "";
  return new Intl.DateTimeFormat("id-ID", { timeZone: r.zone, weekday: style }).format(r.date);
}

/** "Kamis, 18/12/2026". */
export function formatWeekdayDMY(value: DateInput, timeZone: string = DEFAULT_ZONE, style: "long" | "short" = "long"): string {
  const dmy = formatDMY(value, timeZone);
  return dmy === "-" ? dmy : `${formatWeekday(value, timeZone, style)}, ${dmy}`;
}

/** "18/12/2026 14.05". */
export function formatDMYTime(value: DateInput, timeZone: string = DEFAULT_ZONE): string {
  const dmy = formatDMY(value, timeZone);
  return dmy === "-" ? dmy : `${dmy} ${formatHM(value, timeZone)}`;
}
