/**
 * Feed post kinds (client-safe): kudos badges, text backgrounds, poll and hashtag helpers. The database checks the
 * same values (`private.portal_clean_post_extra`, `portal_post_guard`).
 */

export type KudosBadge = "teamwork" | "service" | "initiative" | "inspiring" | "hardwork" | "thanks";

export const KUDOS_BADGES: Record<KudosBadge, { label: string; emoji: string; tone: string; ink: string }> = {
  teamwork: { label: "Kerja sama tim", emoji: "🤝", tone: "from-sky-400 via-indigo-500 to-violet-600", ink: "text-indigo-700" },
  service: { label: "Pelayanan terbaik", emoji: "🌟", tone: "from-amber-300 via-orange-400 to-rose-500", ink: "text-orange-700" },
  initiative: { label: "Penuh inisiatif", emoji: "💡", tone: "from-lime-300 via-emerald-400 to-teal-600", ink: "text-emerald-700" },
  inspiring: { label: "Menginspirasi", emoji: "🔥", tone: "from-rose-400 via-fuchsia-500 to-purple-600", ink: "text-fuchsia-700" },
  hardwork: { label: "Kerja keras", emoji: "💪", tone: "from-brand-300 via-brand-500 to-brand-700", ink: "text-brand-700" },
  thanks: { label: "Terima kasih", emoji: "🙏", tone: "from-cyan-300 via-sky-500 to-blue-600", ink: "text-sky-700" },
};

export const KUDOS_ORDER = Object.keys(KUDOS_BADGES) as KudosBadge[];

export function isKudosBadge(value: unknown): value is KudosBadge {
  return typeof value === "string" && value in KUDOS_BADGES;
}

/** Text-only post backgrounds (1-10); short posts without attachments only. */
export const POST_BACKGROUNDS: Record<number, string> = {
  1: "bg-[linear-gradient(135deg,#FF9D01_0%,#FF7401_45%,#FE4B01_100%)] text-white",
  2: "bg-[linear-gradient(135deg,#161617_0%,#2b2b2e_100%)] text-white",
  3: "bg-[linear-gradient(135deg,#6366f1_0%,#a855f7_55%,#ec4899_100%)] text-white",
  4: "bg-[linear-gradient(135deg,#0ea5e9_0%,#14b8a6_100%)] text-white",
  5: "bg-[linear-gradient(135deg,#f43f5e_0%,#fb923c_100%)] text-white",
  6: "bg-[linear-gradient(135deg,#10b981_0%,#84cc16_100%)] text-white",
  7: "bg-[radial-gradient(circle_at_20%_20%,#fde68a_0%,#fdba74_45%,#fb7185_100%)] text-ink-900",
  8: "bg-[linear-gradient(135deg,#e2e8f0_0%,#f8fafc_50%,#cbd5e1_100%)] text-ink-900",
  9: "bg-[linear-gradient(160deg,#0f172a_0%,#1e3a8a_60%,#0ea5e9_100%)] text-white",
  10: "bg-[linear-gradient(135deg,#fef3c7_0%,#fed7aa_100%)] text-ink-900",
};

export const BACKGROUND_MAX_CHARS = 280;

export type PollExtra = { options: string[]; multiple: boolean; closes_at: string | null };
export type KudosExtra = { badge: KudosBadge };

export function pollOf(extra: unknown): PollExtra | null {
  if (!extra || typeof extra !== "object") return null;
  const e = extra as Record<string, unknown>;
  if (!Array.isArray(e.options)) return null;
  return {
    options: e.options.filter((o): o is string => typeof o === "string"),
    multiple: e.multiple === true,
    closes_at: typeof e.closes_at === "string" ? e.closes_at : null,
  };
}

export function kudosOf(extra: unknown): KudosBadge | null {
  if (!extra || typeof extra !== "object") return null;
  const badge = (extra as Record<string, unknown>).badge;
  return isKudosBadge(badge) ? badge : null;
}

export const POLL_DURATIONS: { label: string; hours: number | null }[] = [
  { label: "Tanpa batas", hours: null },
  { label: "1 jam", hours: 1 },
  { label: "1 hari", hours: 24 },
  { label: "3 hari", hours: 72 },
  { label: "1 minggu", hours: 168 },
];

/** Hashtags in a text (lowercase, unique, without "#"). Letters, digits and _ ; at least one letter. */
export function hashtagsOf(text: string | null | undefined): string[] {
  if (!text) return [];
  const tags = new Set<string>();
  for (const m of text.matchAll(/(^|[^\p{L}\p{N}_&/])#([\p{L}\p{N}_]{2,40})/gu)) {
    if (/\p{L}/u.test(m[2])) tags.add(m[2].toLowerCase());
  }
  return [...tags];
}
