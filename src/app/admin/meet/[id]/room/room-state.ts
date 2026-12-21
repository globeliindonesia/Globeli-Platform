import type { Room } from "livekit-client";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePortal } from "@/components/portal/portal-context";
import { MEET_RECORDINGS_BUCKET, meetError, type MeetingRole } from "@/lib/portal/meet";
import { channelTopic, fireAndForget } from "@/lib/portal/shared";
import { MeetRecorder, pickRecorderMime, type Segment } from "./recorder";

// Live state of the room that lives in the database: the member list (waiting room, rights) and the recording.

export type RoomMember = {
  user_id: string;
  role: MeetingRole;
  admission: string;
  in_room: boolean;
  can_speak: boolean;
  can_video: boolean;
  can_share: boolean;
};

const MEMBER_FIELDS = "user_id, role, admission, in_room, can_speak, can_video, can_share";

function same(a: RoomMember, b: RoomMember) {
  return (
    a.role === b.role &&
    a.admission === b.admission &&
    a.in_room === b.in_room &&
    a.can_speak === b.can_speak &&
    a.can_video === b.can_video &&
    a.can_share === b.can_share
  );
}

/** Members of the meeting, kept live (heartbeats that change nothing visible are ignored). */
export function useRoomMembers(meetingId: string): RoomMember[] {
  const { supabase } = usePortal();
  const [members, setMembers] = useState<RoomMember[]>([]);
  useEffect(() => {
    let alive = true;
    void supabase
      .from("portal_meeting_members")
      .select(MEMBER_FIELDS)
      .eq("meeting_id", meetingId)
      .then(({ data }) => {
        if (alive && data) setMembers(data as RoomMember[]);
      });
    const channel = supabase
      .channel(channelTopic(`meet-members-${meetingId}`))
      .on("postgres_changes", { event: "*", schema: "public", table: "portal_meeting_members", filter: `meeting_id=eq.${meetingId}` }, (payload) => {
        if (payload.eventType === "DELETE") {
          const old = payload.old as { user_id?: string };
          setMembers((list) => list.filter((m) => m.user_id !== old.user_id));
          return;
        }
        const row = payload.new as RoomMember;
        const next: RoomMember = {
          user_id: row.user_id,
          role: row.role,
          admission: row.admission,
          in_room: row.in_room,
          can_speak: row.can_speak,
          can_video: row.can_video,
          can_share: row.can_share,
        };
        setMembers((list) => {
          const i = list.findIndex((m) => m.user_id === next.user_id);
          if (i === -1) return [...list, next];
          if (same(list[i], next)) return list;
          const copy = list.slice();
          copy[i] = next;
          return copy;
        });
      })
      .subscribe();
    return () => {
      alive = false;
      void supabase.removeChannel(channel);
    };
  }, [supabase, meetingId]);
  return members;
}

/** Marks me as in the room every 45 s; out when the room closes (also on tab close, with a keepalive request). */
export function usePresence(meetingId: string) {
  const { supabase } = usePortal();
  useEffect(() => {
    let token: string | null = null;
    void supabase.auth.getSession().then(({ data }) => {
      token = data.session?.access_token ?? null;
    });
    const ping = (inRoom: boolean) => fireAndForget(supabase.rpc("portal_meet_presence", { p_meeting: meetingId, p_in_room: inRoom }));
    ping(true);
    const timer = setInterval(() => ping(true), 45_000);
    const onHide = () => {
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
      if (!url || !key || !token) return;
      void fetch(`${url}/rest/v1/rpc/portal_meet_presence`, {
        method: "POST",
        keepalive: true,
        headers: { "Content-Type": "application/json", apikey: key, Authorization: `Bearer ${token}` },
        body: JSON.stringify({ p_meeting: meetingId, p_in_room: false }),
      }).catch(() => undefined);
    };
    window.addEventListener("pagehide", onHide);
    return () => {
      clearInterval(timer);
      window.removeEventListener("pagehide", onHide);
      ping(false);
    };
  }, [supabase, meetingId]);
}

export type ActiveRecording = { id: string; status: "consent" | "recording"; requested_by: string | null; started_at: string | null };

/**
 * The meeting's consent round / recording. The member who asked for it records in their own browser: once everyone in
 * the room said yes, recording starts; segments are uploaded as they finish.
 */
export function useRecording({ meetingId, room, members, names }: { meetingId: string; room: Room; members: RoomMember[]; names: (id: string) => string }) {
  const { supabase, me } = usePortal();
  const [active, setActive] = useState<ActiveRecording | null>(null);
  const [consents, setConsents] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);
  const [uploaded, setUploaded] = useState(0);
  const recorder = useRef<MeetRecorder | null>(null);
  const starting = useRef(false);
  const activeRef = useRef(active);
  useEffect(() => {
    activeRef.current = active;
  }, [active]);
  const namesRef = useRef(names);
  useEffect(() => {
    namesRef.current = names;
  }, [names]);

  // Active recording row.
  useEffect(() => {
    let alive = true;
    void supabase
      .from("portal_meeting_recordings")
      .select("id, status, requested_by, started_at")
      .eq("meeting_id", meetingId)
      .in("status", ["consent", "recording"])
      .maybeSingle()
      .then(({ data }) => {
        if (alive && data) setActive(data as ActiveRecording);
      });
    const channel = supabase
      .channel(channelTopic(`meet-recordings-${meetingId}`))
      .on("postgres_changes", { event: "*", schema: "public", table: "portal_meeting_recordings", filter: `meeting_id=eq.${meetingId}` }, (payload) => {
        if (payload.eventType === "DELETE") return;
        const row = payload.new as ActiveRecording & { status: string };
        if (row.status === "consent" || row.status === "recording") {
          setActive({ id: row.id, status: row.status, requested_by: row.requested_by, started_at: row.started_at });
        } else {
          setActive((cur) => (cur?.id === row.id ? null : cur));
        }
      })
      .subscribe();
    return () => {
      alive = false;
      void supabase.removeChannel(channel);
    };
  }, [supabase, meetingId]);

  // Answers for the active round.
  const activeId = active?.id ?? null;
  useEffect(() => {
    if (!activeId) return;
    let alive = true;
    void supabase
      .from("portal_meeting_consents")
      .select("user_id, accepted")
      .eq("recording_id", activeId)
      .then(({ data }) => {
        if (alive && data) setConsents(Object.fromEntries(data.map((c) => [c.user_id, c.accepted])));
      });
    const channel = supabase
      .channel(channelTopic(`meet-consents-${activeId}`))
      .on("postgres_changes", { event: "*", schema: "public", table: "portal_meeting_consents", filter: `recording_id=eq.${activeId}` }, (payload) => {
        if (payload.eventType === "DELETE") return;
        const row = payload.new as { user_id: string; accepted: boolean };
        setConsents((c) => ({ ...c, [row.user_id]: row.accepted }));
      })
      .subscribe();
    return () => {
      alive = false;
      setConsents({});
      void supabase.removeChannel(channel);
    };
  }, [supabase, activeId]);

  const iRecord = active?.requested_by === me.id;
  const inRoom = members.filter((m) => m.in_room);
  const declined = inRoom.filter((m) => consents[m.user_id] === false).map((m) => m.user_id);
  const waitingFor = inRoom.filter((m) => consents[m.user_id] === undefined).map((m) => m.user_id);

  const upload = useCallback(
    async (recId: string, s: Segment) => {
      const path = `${meetingId}/${recId}/${s.index}.${s.ext}`;
      let lastError: unknown = null;
      for (let attempt = 0; attempt < 4; attempt++) {
        const { error: err } = await supabase.storage
          .from(MEET_RECORDINGS_BUCKET)
          .upload(path, s.blob, { contentType: s.mime.split(";")[0], upsert: attempt > 0 });
        if (!err) {
          lastError = null;
          break;
        }
        lastError = err;
        await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      }
      if (lastError) throw lastError;
      const { error: err } = await supabase.rpc("portal_meet_record_segment", { p_recording: recId, p_path: path, p_seconds: s.seconds });
      if (err) throw err;
      setUploaded((n) => n + 1);
    },
    [supabase, meetingId],
  );

  /** Stops my recorder (uploads the last segment) and closes the recording. */
  const finish = useCallback(async () => {
    const rec = recorder.current;
    const current = activeRef.current;
    recorder.current = null;
    if (rec) await rec.stop();
    if (current && current.requested_by === me.id && current.status === "recording") {
      await supabase.rpc("portal_meet_record_stop", { p_recording: current.id });
    }
  }, [supabase, me.id]);

  // The requester starts recording as soon as everyone in the room agreed.
  const ready = !!active && active.status === "consent" && iRecord && inRoom.length > 0 && waitingFor.length === 0 && declined.length === 0;
  useEffect(() => {
    if (!ready || !active || starting.current || recorder.current) return;
    const mime = pickRecorderMime();
    if (!mime) {
      queueMicrotask(() => setError("Browser ini tidak bisa merekam. Gunakan Chrome, Edge atau Firefox terbaru."));
      return;
    }
    starting.current = true;
    const recId = active.id;
    void supabase.rpc("portal_meet_record_start", { p_recording: recId, p_mime: mime }).then(({ error: err }) => {
      starting.current = false;
      if (err) {
        // Someone joined or left in between: the next change of answers / members tries again.
        if (err.message !== "consent_pending") setError(meetError(err));
        return;
      }
      const rec = new MeetRecorder(
        room,
        (id) => namesRef.current(id),
        (s) => upload(recId, s),
        (msg) => setError(msg),
        mime,
      );
      recorder.current = rec;
      rec.start();
    });
  }, [ready, active, supabase, room, upload]);

  // Somebody else closed my recording (host stop, sweep): stop recording locally.
  useEffect(() => {
    if (recorder.current && (!active || active.status !== "recording" || active.requested_by !== me.id)) {
      const rec = recorder.current;
      recorder.current = null;
      void rec.stop();
    }
  }, [active, me.id]);

  // Leaving the room ends my recording.
  useEffect(() => {
    return () => {
      const rec = recorder.current;
      const current = activeRef.current;
      recorder.current = null;
      if (rec) {
        void rec.stop().then(() => {
          if (current) fireAndForget(supabase.rpc("portal_meet_record_stop", { p_recording: current.id }));
        });
      }
    };
  }, [supabase]);

  const request = useCallback(async () => {
    setError(null);
    if (!pickRecorderMime()) return setError("Browser ini tidak bisa merekam. Gunakan Chrome, Edge atau Firefox terbaru.");
    const { error: err } = await supabase.rpc("portal_meet_record_request", { p_meeting: meetingId });
    if (err) setError(meetError(err));
  }, [supabase, meetingId]);

  const answer = useCallback(
    async (accept: boolean) => {
      const current = activeRef.current;
      if (!current) return;
      setConsents((c) => ({ ...c, [me.id]: accept }));
      const { error: err } = await supabase.rpc("portal_meet_record_consent", { p_recording: current.id, p_accept: accept });
      if (err) setError(meetError(err));
    },
    [supabase, me.id],
  );

  const cancel = useCallback(async () => {
    const current = activeRef.current;
    if (!current) return;
    const { error: err } = await supabase.rpc("portal_meet_record_cancel", { p_recording: current.id });
    if (err) setError(meetError(err));
  }, [supabase]);

  /** Stop from anyone allowed: my own recorder flushes first; another member's recording is closed on the server. */
  const stop = useCallback(async () => {
    const current = activeRef.current;
    if (!current) return;
    if (current.requested_by === me.id) return finish();
    const { error: err } = await supabase.rpc("portal_meet_record_stop", { p_recording: current.id });
    if (err) setError(meetError(err));
  }, [supabase, me.id, finish]);

  return {
    active,
    consents,
    myAnswer: consents[me.id],
    iRecord,
    declined,
    waitingFor,
    uploaded,
    error,
    clearError: () => setError(null),
    request,
    answer,
    cancel,
    stop,
    finish,
  };
}

// Outside guests (guest link) ------------------------------------------------------------------------------------------

export type RoomGuest = { id: string; name: string; email: string | null; status: string; last_ping_at: string; joined_at: string | null };

const GUEST_FIELDS = "id, name, email, status, last_ping_at, joined_at";

/** Guests of the meeting, kept live (RLS: only hosts, co-hosts and the Executive Lead see them). */
export function useRoomGuests(meetingId: string, enabled: boolean): RoomGuest[] {
  const { supabase } = usePortal();
  const [guests, setGuests] = useState<RoomGuest[]>([]);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void supabase
      .from("portal_meeting_guests")
      .select(GUEST_FIELDS)
      .eq("meeting_id", meetingId)
      .order("created_at")
      .then(({ data }) => {
        if (alive && data) setGuests(data as RoomGuest[]);
      });
    const channel = supabase
      .channel(channelTopic(`meet-guests-${meetingId}`))
      .on("postgres_changes", { event: "*", schema: "public", table: "portal_meeting_guests", filter: `meeting_id=eq.${meetingId}` }, (payload) => {
        if (payload.eventType === "DELETE") {
          const old = payload.old as { id?: string };
          setGuests((list) => list.filter((g) => g.id !== old.id));
          return;
        }
        const row = payload.new as RoomGuest;
        const next: RoomGuest = {
          id: row.id,
          name: row.name,
          email: row.email,
          status: row.status,
          last_ping_at: row.last_ping_at,
          joined_at: row.joined_at,
        };
        setGuests((list) => {
          const i = list.findIndex((g) => g.id === next.id);
          if (i === -1) return [...list, next];
          const copy = list.slice();
          copy[i] = next;
          return copy;
        });
      })
      .subscribe();
    return () => {
      alive = false;
      void supabase.removeChannel(channel);
    };
  }, [supabase, meetingId, enabled]);
  return enabled ? guests : [];
}

/** A waiting guest whose page still pings (closed tabs drop out of the list after a minute). */
export function guestIsWaiting(g: RoomGuest, now: number): boolean {
  return g.status === "waiting" && now - new Date(g.last_ping_at).getTime() < 60_000;
}
