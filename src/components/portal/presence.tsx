"use client";

import { isOnline } from "@/lib/portal/shared";
import { usePresence } from "./portal-context";
import { useNow } from "./time";

/**
 * "Is this member online?": live Presence (portal open in a tab right now) once the presence channel has synced,
 * else "active in the last 5 minutes".
 */
export function useIsOnline(): (id: string | null | undefined, lastSeen?: string | null) => boolean {
  const { online, ready } = usePresence();
  const now = useNow(30_000);
  return (id, lastSeen) => {
    if (!id) return false;
    if (ready) return online.has(id);
    return isOnline(lastSeen, now);
  };
}

/** Green dot on an avatar while the member is online. */
export function OnlineDot({ id, lastSeen, className = "" }: { id: string | null | undefined; lastSeen?: string | null; className?: string }) {
  const online = useIsOnline();
  if (!online(id, lastSeen)) return null;
  return (
    <span
      className={`absolute right-0 bottom-0 h-[28%] max-h-3.5 w-[28%] max-w-3.5 rounded-full bg-emerald-500 ring-2 ring-white ${className}`}
      aria-label="Online"
    >
      <span className="absolute inset-0 animate-ping rounded-full bg-emerald-400 opacity-60 motion-reduce:hidden" />
    </span>
  );
}

/** "Online" or "Aktif 5 mnt lalu", live. */
export function LastActive({ id, lastSeen, className = "" }: { id: string; lastSeen: string | null; className?: string }) {
  const online = useIsOnline();
  const now = useNow(30_000);
  if (online(id, lastSeen))
    return (
      <span className={`inline-flex items-center gap-1.5 font-semibold text-emerald-600 ${className}`}>
        <span className="h-2 w-2 rounded-full bg-emerald-500" /> Online
      </span>
    );
  return <span className={className}>{lastSeen ? `Aktif ${relativeAgo(lastSeen, now)}` : "Belum pernah aktif"}</span>;
}

function relativeAgo(value: string, now: number) {
  const min = Math.max(0, Math.floor((now - new Date(value).getTime()) / 60000));
  if (min < 1) return "baru saja";
  if (min < 60) return `${min} mnt lalu`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} jam lalu`;
  const d = Math.floor(h / 24);
  return d === 1 ? "kemarin" : `${d} hari lalu`;
}
