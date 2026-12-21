import "server-only";
import { AccessToken, RoomServiceClient, TrackSource, type ParticipantPermission } from "livekit-server-sdk";
import { roomName, type MeetingRole } from "./meet";
import { workRoomName } from "./work";

/**
 * LiveKit (audio / video SFU) for Company Portal Meet. Server-only env: LIVEKIT_URL (wss://…), LIVEKIT_API_KEY,
 * LIVEKIT_API_SECRET. Without them Meet still schedules, approves and keeps chat / minutes; the room says that video
 * is not enabled yet.
 */
type Config = { url: string; key: string; secret: string };

function config(): Config | null {
  const url = process.env.LIVEKIT_URL?.trim();
  const key = process.env.LIVEKIT_API_KEY?.trim();
  const secret = process.env.LIVEKIT_API_SECRET?.trim();
  if (!url || !key || !secret) return null;
  return { url, key, secret };
}

export function livekitEnabled(): boolean {
  return config() !== null;
}

function service(c: Config): RoomServiceClient {
  // The room service speaks HTTP(S) on the same host as the WebSocket URL.
  return new RoomServiceClient(c.url.replace(/^ws(s?):\/\//, "http$1://"), c.key, c.secret);
}

export type Rights = { canSpeak: boolean; canVideo: boolean; canShare: boolean };

function sources(r: Rights): TrackSource[] {
  const list: TrackSource[] = [];
  if (r.canSpeak) list.push(TrackSource.MICROPHONE);
  if (r.canVideo) list.push(TrackSource.CAMERA);
  if (r.canShare) list.push(TrackSource.SCREEN_SHARE, TrackSource.SCREEN_SHARE_AUDIO);
  return list;
}

/** A 6-hour token for one member, limited to what they may publish. */
export async function meetToken(input: {
  meetingId: string;
  identity: string;
  name: string;
  role: MeetingRole;
  code: string | null;
  rights: Rights;
}): Promise<{ url: string; token: string } | null> {
  const c = config();
  if (!c) return null;
  const at = new AccessToken(c.key, c.secret, {
    identity: input.identity,
    name: input.name,
    metadata: JSON.stringify({ role: input.role, code: input.code }),
    ttl: "6h",
  });
  const publish = sources(input.rights);
  at.addGrant({
    room: roomName(input.meetingId),
    roomJoin: true,
    canSubscribe: true,
    canPublish: publish.length > 0,
    canPublishSources: publish,
    canPublishData: true,
    canUpdateOwnMetadata: false,
  });
  return { url: c.url, token: await at.toJwt() };
}

/** Identity of an outside guest in a Public Meeting room (never a user id). */
export function guestIdentity(guestId: string): string {
  return `guest-${guestId}`;
}

/**
 * A 4-hour token for an outside guest admitted through the guest link (checked by portal_meet_guest_connect before
 * it is minted): camera and microphone only, no screen share.
 */
export async function guestMeetToken(input: { meetingId: string; guestId: string; name: string }): Promise<{ url: string; token: string } | null> {
  const c = config();
  if (!c) return null;
  const at = new AccessToken(c.key, c.secret, {
    identity: guestIdentity(input.guestId),
    name: input.name,
    metadata: JSON.stringify({ role: "guest", code: null }),
    ttl: "4h",
  });
  at.addGrant({
    room: roomName(input.meetingId),
    roomJoin: true,
    canSubscribe: true,
    canPublish: true,
    canPublishSources: [TrackSource.MICROPHONE, TrackSource.CAMERA],
    canPublishData: true,
    canUpdateOwnMetadata: false,
  });
  return { url: c.url, token: await at.toJwt() };
}

/** Runs a room-service call; LiveKit errors (room not created yet, person not connected) are ignored. */
async function attempt<T>(fn: (s: RoomServiceClient) => Promise<T>): Promise<T | null> {
  const c = config();
  if (!c) return null;
  try {
    return await fn(service(c));
  } catch {
    return null;
  }
}

/** Mutes a person's microphone, camera or screen share (they can turn it back on if their rights allow). */
export async function lkMute(meetingId: string, identity: string, kind: "mic" | "camera" | "screen"): Promise<boolean> {
  const wanted =
    kind === "mic" ? [TrackSource.MICROPHONE] : kind === "camera" ? [TrackSource.CAMERA] : [TrackSource.SCREEN_SHARE, TrackSource.SCREEN_SHARE_AUDIO];
  const done = await attempt(async (s) => {
    const room = roomName(meetingId);
    const p = await s.getParticipant(room, identity);
    for (const t of p.tracks) {
      if (wanted.includes(t.source) && !t.muted) await s.mutePublishedTrack(room, identity, t.sid, true);
    }
    return true;
  });
  return Boolean(done);
}

/** Mutes every participant's microphone except the given identities. */
export async function lkMuteAll(meetingId: string, except: string[]): Promise<void> {
  await attempt(async (s) => {
    const room = roomName(meetingId);
    const people = await s.listParticipants(room);
    await Promise.all(
      people
        .filter((p) => !except.includes(p.identity))
        .flatMap((p) =>
          p.tracks
            .filter((t) => t.source === TrackSource.MICROPHONE && !t.muted)
            .map((t) => s.mutePublishedTrack(room, p.identity, t.sid, true).catch(() => null)),
        ),
    );
    return true;
  });
}

export async function lkRemove(meetingId: string, identity: string): Promise<void> {
  await attempt((s) => s.removeParticipant(roomName(meetingId), identity));
}

/** Applies new rights to a connected person (tracks they may no longer publish are taken down by LiveKit). */
export async function lkSetRights(meetingId: string, identity: string, rights: Rights, role: MeetingRole, code: string | null) {
  const publish = sources(rights);
  const permission: Partial<ParticipantPermission> = {
    canSubscribe: true,
    canPublish: publish.length > 0,
    canPublishSources: publish,
    canPublishData: true,
    canUpdateMetadata: false,
  };
  await attempt((s) =>
    s.updateParticipant(roomName(meetingId), identity, { metadata: JSON.stringify({ role, code }), permission }),
  );
}

/** Closes the room for everyone (meeting ended). */
export async function lkEnd(meetingId: string): Promise<void> {
  await attempt((s) => s.deleteRoom(roomName(meetingId)));
}

// ---------------------------------------------------------------------------------------------------------------
// Department work rooms (room `work-<session id>`): everyone in the room may publish camera, microphone and screen.

export type WorkRole = "executive" | "lead" | "member" | "guest";

/** A 12-hour token for a department work session (checked by portal_work_join before it is minted). */
export async function workToken(input: {
  sessionId: string;
  identity: string;
  name: string;
  code: string | null;
  role: WorkRole;
}): Promise<{ url: string; token: string } | null> {
  const c = config();
  if (!c) return null;
  const at = new AccessToken(c.key, c.secret, {
    identity: input.identity,
    name: input.name,
    metadata: JSON.stringify({ role: input.role, code: input.code }),
    ttl: "12h",
  });
  at.addGrant({
    room: workRoomName(input.sessionId),
    roomJoin: true,
    canSubscribe: true,
    canPublish: true,
    canPublishSources: [TrackSource.MICROPHONE, TrackSource.CAMERA, TrackSource.SCREEN_SHARE, TrackSource.SCREEN_SHARE_AUDIO],
    canPublishData: true,
    canUpdateOwnMetadata: false,
  });
  return { url: c.url, token: await at.toJwt() };
}

/** Takes a guest out of a work room (their invitation was withdrawn). */
export async function lkWorkRemove(sessionId: string, identity: string): Promise<void> {
  await attempt((s) => s.removeParticipant(workRoomName(sessionId), identity));
}

/** Closes a work room for everyone (session ended). */
export async function lkWorkEnd(sessionId: string): Promise<void> {
  await attempt((s) => s.deleteRoom(workRoomName(sessionId)));
}
