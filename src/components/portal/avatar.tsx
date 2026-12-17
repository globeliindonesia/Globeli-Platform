/* eslint-disable @next/next/no-img-element -- profile photos come from Supabase Storage at any size */
import Link from "next/link";
import { initials, isOnline } from "@/lib/portal/shared";

const SIZES = {
  xs: "h-6 w-6 text-[10px]",
  sm: "h-8 w-8 text-xs",
  md: "h-10 w-10 text-sm",
  lg: "h-12 w-12 text-base",
  xl: "h-20 w-20 text-2xl",
  "2xl": "h-28 w-28 text-3xl sm:h-32 sm:w-32",
} as const;

// Soft gradients for photo-less members, picked from the id so a person keeps the same colour.
const TINTS = [
  "from-brand-300 to-brand-600",
  "from-ink-700 to-ink-900",
  "from-silver-400 to-silver-600",
  "from-amber-300 to-orange-500",
  "from-rose-300 to-rose-500",
  "from-sky-300 to-indigo-500",
  "from-emerald-300 to-teal-600",
];

function tint(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return TINTS[h % TINTS.length];
}

export function Avatar({
  person,
  size = "md",
  ring = false,
  showOnline = false,
  className = "",
}: {
  person: { id: string; name: string; avatar: string | null; lastSeen?: string | null } | null;
  size?: keyof typeof SIZES;
  /** Story ring (orange gradient). */
  ring?: boolean;
  showOnline?: boolean;
  className?: string;
}) {
  const name = person?.name ?? "Akun dihapus";
  const inner = person?.avatar ? (
    <img src={person.avatar} alt={name} className="h-full w-full rounded-full object-cover" loading="lazy" />
  ) : (
    <span
      className={`flex h-full w-full items-center justify-center rounded-full bg-gradient-to-br font-bold text-white ${tint(person?.id ?? "x")}`}
      aria-label={name}
    >
      {initials(person?.name ?? "")}
    </span>
  );
  return (
    <span className={`relative inline-flex shrink-0 ${SIZES[size]} ${className}`}>
      {ring ? (
        <span className="bg-brand-gradient flex h-full w-full rounded-full p-[2px]">
          <span className="flex h-full w-full rounded-full bg-white p-[2px]">{inner}</span>
        </span>
      ) : (
        inner
      )}
      {showOnline && isOnline(person?.lastSeen) && (
        <span className="absolute right-0 bottom-0 h-[28%] max-h-3.5 w-[28%] max-w-3.5 rounded-full bg-emerald-500 ring-2 ring-white" />
      )}
    </span>
  );
}

/** Real full name with the job title under it; links to the profile. */
export function PersonName({
  person,
  size = "md",
  showAvatar = true,
  subtitle,
  link = true,
}: {
  person: { id: string; name: string; avatar: string | null; position: string | null; lastSeen?: string | null } | null;
  size?: "sm" | "md" | "lg";
  showAvatar?: boolean;
  subtitle?: string | null;
  link?: boolean;
}) {
  const avatarSize = size === "sm" ? "sm" : size === "lg" ? "lg" : "md";
  const body = (
    <span className="flex min-w-0 items-center gap-3">
      {showAvatar && <Avatar person={person} size={avatarSize} showOnline />}
      <span className="min-w-0 leading-tight">
        <span className={`block truncate font-semibold text-ink-900 ${size === "lg" ? "text-base" : "text-sm"}`}>
          {person?.name ?? "Akun dihapus"}
        </span>
        <span className="block truncate text-xs text-silver-500">{subtitle ?? person?.position ?? "Pegawai"}</span>
      </span>
    </span>
  );
  if (!link || !person) return body;
  return (
    <Link href={`/admin/people/${person.id}`} className="group min-w-0 rounded-xl transition hover:opacity-90">
      {body}
    </Link>
  );
}
