"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { channelTopic } from "@/lib/portal/shared";
import { usePortal } from "./portal-context";

type Table =
  | "profiles"
  | "profile_change_requests"
  | "portal_posts"
  | "portal_meetings"
  | "portal_meeting_members"
  | "portal_meeting_items"
  | "portal_meeting_recordings"
  | "portal_meeting_guests"
  | "portal_departments"
  | "portal_department_functions"
  | "portal_account_requests"
  | "portal_work_sessions"
  | "portal_work_session_guests"
  | "portal_attendance_days"
  | "portal_leave_requests"
  | "portal_work_schedules"
  | "portal_schedule_exceptions"
  | "portal_projects"
  | "portal_tasks"
  | "portal_task_assignees";

/**
 * Re-renders a server page when rows it shows change (Supabase Realtime → router.refresh, debounced). Forms on the
 * page keep their state; only server data is refreshed.
 */
export function LiveRefresh({ tables, filter }: { tables: Table[]; filter?: string }) {
  const { supabase } = usePortal();
  const router = useRouter();
  const key = tables.join(",");

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const refresh = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 700);
    };
    let channel = supabase.channel(channelTopic(`live-${key}`));
    for (const table of key.split(",")) {
      channel = channel.on("postgres_changes", { event: "*", schema: "public", table, ...(filter ? { filter } : {}) }, (payload) => {
        // Last-active pings change every profile every two minutes; only real edits refresh the page.
        if (table === "profiles" && payload.eventType === "UPDATE") {
          const row = payload.new as { updated_at?: string; last_seen_at?: string | null };
          if (row.updated_at && row.last_seen_at && Math.abs(new Date(row.updated_at).getTime() - new Date(row.last_seen_at).getTime()) < 2000) return;
        }
        // Meet heartbeats (every 45 s per person in a room) are not changes worth a refresh; joining is.
        if (table === "portal_meeting_members" && payload.eventType === "UPDATE") {
          const row = payload.new as { updated_at?: string; last_ping_at?: string | null; last_joined_at?: string | null };
          if (row.updated_at && row.updated_at === row.last_ping_at && row.last_joined_at !== row.updated_at) return;
        }
        refresh();
      });
    }
    channel.subscribe();
    return () => {
      if (timer) clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [supabase, router, key, filter]);

  return null;
}
