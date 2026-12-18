"use client";

import type { RealtimeChannel } from "@supabase/supabase-js";
import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createClient } from "@/lib/supabase/client";
import { avatarUrl, channelTopic, displayName, type PortalPerson } from "@/lib/portal/shared";
import type { Profile } from "@/types/database";

type PortalContextValue = {
  me: PortalPerson & { isOwner: boolean; isLeader: boolean };
  people: PortalPerson[];
  person: (id: string | null | undefined) => PortalPerson | null;
  supabase: ReturnType<typeof createClient>;
};

const PortalContext = createContext<PortalContextValue | null>(null);

/** Members with the portal open right now (Realtime Presence); `ready` is false until the first sync. */
type PresenceValue = { online: ReadonlySet<string>; ready: boolean };
const PresenceContext = createContext<PresenceValue>({ online: new Set(), ready: false });

/** Shared topic: every member joins the same private presence channel (RLS on realtime.messages). */
const PRESENCE_TOPIC = "portal:presence";

function personFromRow(row: Profile, prev: PortalPerson | undefined): Partial<PortalPerson> {
  return {
    name: displayName(row),
    email: row.email,
    code: row.employee_code,
    avatar: avatarUrl(row.avatar_path),
    rank: row.rank,
    lastSeen: row.last_seen_at,
    gender: row.gender,
    timeZone: row.timezone,
    // Position names come from the server; keep the known one until the refresh lands.
    position: prev?.position ?? null,
  };
}

/**
 * Signed-in member, the company directory and one browser Supabase client for every portal widget. The directory is
 * live: profile updates (name, photo, time zone, last active) arrive over Realtime, new or removed accounts and job
 * changes refresh the server data, and Presence tells who has the portal open.
 */
export function PortalProvider({
  me,
  people,
  children,
}: {
  me: PortalPerson & { isOwner: boolean; isLeader: boolean };
  people: PortalPerson[];
  children: ReactNode;
}) {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [live, setLive] = useState<Record<string, Partial<PortalPerson> | null>>({});
  const [presence, setPresence] = useState<PresenceValue>({ online: new Set(), ready: false });
  const closing = useRef<Promise<unknown> | null>(null);

  // Fresh server data replaces the live patches (adjusted during render, no effect needed).
  const [base, setBase] = useState(people);
  if (base !== people) {
    setBase(people);
    setLive({});
  }

  const known = useRef(new Map<string, PortalPerson>());
  useEffect(() => {
    known.current = new Map(people.map((p) => [p.id, p]));
  }, [people]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const refresh = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 600);
    };
    const channel = supabase
      .channel(channelTopic("portal-people"))
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "profiles" }, (payload) => {
        const row = payload.new as Profile;
        const before = known.current.get(row.id);
        if (!row.is_active) {
          setLive((prev) => ({ ...prev, [row.id]: null }));
          refresh();
          return;
        }
        if (!before || before.positionId !== row.position_id) refresh();
        setLive((prev) => ({ ...prev, [row.id]: personFromRow(row, before) }));
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "profiles" }, refresh)
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "profiles" }, refresh)
      .subscribe();
    return () => {
      if (timer) clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [supabase, router]);

  useEffect(() => {
    let channel: RealtimeChannel | null = null;
    let cancelled = false;
    const start = () => {
      if (cancelled) return;
      const ch = supabase.channel(PRESENCE_TOPIC, { config: { private: true, presence: { key: me.id } } });
      channel = ch;
      ch.on("presence", { event: "sync" }, () => {
        setPresence({ online: new Set(Object.keys(ch.presenceState())), ready: true });
      });
      ch.subscribe((status) => {
        if (status === "SUBSCRIBED") void ch.track({ since: new Date().toISOString() });
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          setPresence((prev) => (prev.ready ? { online: prev.online, ready: false } : prev));
        }
      });
    };
    // A channel with the same topic that is still closing (remount) must be gone before joining again.
    const wait = closing.current ?? Promise.resolve();
    void wait.then(start);
    return () => {
      cancelled = true;
      if (channel) {
        const ch = channel;
        closing.current = ch
          .untrack()
          .catch(() => {})
          .then(() => supabase.removeChannel(ch))
          .catch(() => {});
      }
    };
  }, [supabase, me.id]);

  const value = useMemo(() => {
    const byId = new Map<string, PortalPerson>();
    for (const p of people) {
      const patch = live[p.id];
      if (patch === null) continue;
      byId.set(p.id, patch ? { ...p, ...patch } : p);
    }
    const mePatch = live[me.id];
    const meLive = { ...me, ...(mePatch ?? {}), position: me.position };
    byId.set(me.id, { ...byId.get(me.id), ...meLive });
    const list = people.filter((p) => byId.has(p.id)).map((p) => byId.get(p.id)!);
    return {
      me: meLive,
      people: list,
      person: (id: string | null | undefined) => (id ? (byId.get(id) ?? null) : null),
      supabase,
    };
  }, [me, people, live, supabase]);

  return (
    <PortalContext.Provider value={value}>
      <PresenceContext.Provider value={presence}>{children}</PresenceContext.Provider>
    </PortalContext.Provider>
  );
}

export function usePortal(): PortalContextValue {
  const ctx = useContext(PortalContext);
  if (!ctx) throw new Error("usePortal() outside <PortalProvider>");
  return ctx;
}

/** Live presence (who has the portal open). Safe outside the provider (empty). */
export function usePresence(): PresenceValue {
  return useContext(PresenceContext);
}
