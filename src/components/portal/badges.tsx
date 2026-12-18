"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { channelTopic, fireAndForget } from "@/lib/portal/shared";
import { usePortal } from "./portal-context";

export type BadgeCounts = { chats: number; notifications: number; approvals: number };

type BadgeContextValue = BadgeCounts & { refresh: () => void };

const BadgeContext = createContext<BadgeContextValue>({ chats: 0, notifications: 0, approvals: 0, refresh: () => {} });

/**
 * Unread chats, unread notifications and pending approvals (Managing Director, department heads), kept live with Supabase Realtime.
 * Also reports "last active" every two minutes while the portal is open.
 */
export function BadgeProvider({ initial, children }: { initial: BadgeCounts; children: ReactNode }) {
  const { supabase, me } = usePortal();
  const [counts, setCounts] = useState(initial);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.rpc("portal_unread_counts");
    const row = data?.[0];
    if (row) setCounts({ chats: row.chats, notifications: row.notifications, approvals: row.approvals });
  }, [supabase]);

  const refresh = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(load, 400);
  }, [load]);

  useEffect(() => {
    let channel = supabase
      .channel(channelTopic(`badges-${me.id}`))
      .on("postgres_changes", { event: "*", schema: "public", table: "portal_notifications", filter: `user_id=eq.${me.id}` }, refresh)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "portal_messages" }, refresh)
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "portal_messages" }, refresh)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "portal_conversation_members", filter: `user_id=eq.${me.id}` }, refresh);
    // Managing Director and department heads: the "Persetujuan" badge follows new and reviewed requests live.
    if (me.isLeader) {
      channel = channel
        .on("postgres_changes", { event: "*", schema: "public", table: "profile_change_requests" }, refresh)
        .on("postgres_changes", { event: "*", schema: "public", table: "portal_meetings" }, refresh)
        .on("postgres_changes", { event: "*", schema: "public", table: "portal_account_requests" }, refresh);
    }
    channel.subscribe();
    const touch = () => fireAndForget(supabase.rpc("portal_touch"));
    touch();
    const interval = setInterval(touch, 120_000);
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    return () => {
      void supabase.removeChannel(channel);
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [supabase, me.id, me.isLeader, refresh]);

  const value = useMemo(() => ({ ...counts, refresh }), [counts, refresh]);
  return <BadgeContext.Provider value={value}>{children}</BadgeContext.Provider>;
}

export function useBadges(): BadgeContextValue {
  return useContext(BadgeContext);
}

export function CountBadge({ count, className = "" }: { count: number; className?: string }) {
  if (count <= 0) return null;
  return (
    <span
      className={`bg-brand-gradient inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] font-bold text-white shadow-[0_6px_14px_-6px_rgba(240,90,0,0.9)] ${className}`}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}
