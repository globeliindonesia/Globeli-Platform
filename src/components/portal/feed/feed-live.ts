"use client";

import type { RealtimeChannel } from "@supabase/supabase-js";
import { useEffect, useRef, useState } from "react";
import { fireAndForget } from "@/lib/portal/shared";
import { usePortal } from "../portal-context";

/**
 * One shared broadcast channel for the feed ("sedang menulis komentar…"). The topic is fixed so every member hears
 * the others; it is private (RLS on realtime.messages: portal members only) and lives as long as the portal tab.
 */
const FEED_TOPIC = "portal:feed";

type Handler = (payload: Record<string, unknown>) => void;
type Bus = { channel: RealtimeChannel; handlers: Map<string, Set<Handler>>; joined: boolean };
const buses = new WeakMap<object, Bus>();

function getBus(supabase: ReturnType<typeof usePortal>["supabase"]): Bus {
  let bus = buses.get(supabase);
  if (bus) return bus;
  const channel = supabase.channel(FEED_TOPIC, { config: { private: true, broadcast: { self: false } } });
  const created: Bus = { channel, handlers: new Map(), joined: false };
  channel.on("broadcast", { event: "*" }, (msg) => {
    created.handlers.get(String(msg.event))?.forEach((h) => h((msg.payload ?? {}) as Record<string, unknown>));
  });
  channel.subscribe((status) => {
    created.joined = status === "SUBSCRIBED";
  });
  buses.set(supabase, created);
  bus = created;
  return bus;
}

function useFeedEvent(event: string, handler: Handler) {
  const { supabase } = usePortal();
  const ref = useRef(handler);
  useEffect(() => {
    ref.current = handler;
  });
  useEffect(() => {
    const bus = getBus(supabase);
    const h: Handler = (p) => ref.current(p);
    const set = bus.handlers.get(event) ?? new Set<Handler>();
    set.add(h);
    bus.handlers.set(event, set);
    return () => {
      set.delete(h);
    };
  }, [supabase, event]);
}

const TYPING_TTL = 4500;

/** Who is writing a comment on a post right now, and `notify()` to tell the others that I am. */
export function useCommentTyping(postId: string): { typers: string[]; notify: () => void; stop: () => void } {
  const { supabase, me } = usePortal();
  const [typers, setTypers] = useState<Record<string, number>>({});
  const lastSent = useRef(0);

  useFeedEvent("typing", (p) => {
    if (p.post !== postId || typeof p.user !== "string" || p.user === me.id) return;
    const user = p.user;
    if (p.stop) {
      setTypers((t) => {
        if (!(user in t)) return t;
        const next = { ...t };
        delete next[user];
        return next;
      });
      return;
    }
    setTypers((t) => ({ ...t, [user]: Date.now() + TYPING_TTL }));
  });

  const active = Object.keys(typers).length > 0;
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => {
      const now = Date.now();
      setTypers((t) => {
        const next = Object.fromEntries(Object.entries(t).filter(([, until]) => until > now));
        return Object.keys(next).length === Object.keys(t).length ? t : next;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [active]);

  const send = (stop: boolean) => {
    const bus = getBus(supabase);
    if (!bus.joined) return;
    void bus.channel.send({ type: "broadcast", event: "typing", payload: { post: postId, user: me.id, ...(stop ? { stop: true } : {}) } });
  };

  return {
    typers: Object.keys(typers),
    notify: () => {
      const now = Date.now();
      if (now - lastSent.current < 2000) return;
      lastSent.current = now;
      send(false);
    },
    stop: () => {
      if (!lastSent.current) return;
      lastSent.current = 0;
      send(true);
    },
  };
}

/** Joins the feed channel early (Beranda) so the first typing event is not lost. */
export function useFeedChannel() {
  const { supabase } = usePortal();
  useEffect(() => {
    getBus(supabase);
  }, [supabase]);
}

// "Dilihat": posts that stayed on screen are sent in small batches, once per page load.
const pendingViews = new Set<string>();
const sentViews = new Set<string>();
let viewTimer: ReturnType<typeof setTimeout> | null = null;

export function queueSeen(supabase: ReturnType<typeof usePortal>["supabase"], postId: string) {
  if (sentViews.has(postId)) return;
  sentViews.add(postId);
  pendingViews.add(postId);
  if (viewTimer) return;
  viewTimer = setTimeout(() => {
    viewTimer = null;
    const ids = [...pendingViews].slice(0, 50);
    ids.forEach((id) => pendingViews.delete(id));
    if (ids.length) fireAndForget(supabase.rpc("portal_mark_seen", { p_posts: ids }));
  }, 2500);
}
