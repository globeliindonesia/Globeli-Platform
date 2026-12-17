import fixWebmDuration from "fix-webm-duration";
import { RemoteAudioTrack, Track, type Room } from "livekit-client";
import { RECORDING_SEGMENT_MS } from "@/lib/portal/meet";

/**
 * Records a meeting in the host's browser: every video tile shown in the room (cameras, screen share) is drawn onto a
 * 1280×720 canvas, every voice is mixed with WebAudio, and MediaRecorder encodes it. The recording is cut into
 * independent segments of a few minutes; each one is handed to `onSegment` (upload) while the meeting goes on, so a
 * long meeting never builds one huge file and a crash loses at most one segment.
 */

const WIDTH = 1280;
const HEIGHT = 720;
const FPS = 24;

export type Segment = { blob: Blob; seconds: number; index: number; mime: string; ext: "webm" | "mp4" };

export function pickRecorderMime(): string | null {
  if (typeof MediaRecorder === "undefined") return null;
  const candidates = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4;codecs=avc1,mp4a", "video/mp4"];
  return candidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? null;
}

type Names = (identity: string) => string;

export class MeetRecorder {
  private canvas = document.createElement("canvas");
  private ctx: CanvasRenderingContext2D;
  private audio = new AudioContext();
  private dest: MediaStreamAudioDestinationNode;
  private sources = new Map<string, MediaStreamAudioSourceNode>();
  private stream: MediaStream;
  private recorder: MediaRecorder | null = null;
  private segmentStart = 0;
  private index = 0;
  private ticker: Worker | null = null;
  private tickerUrl: string | null = null;
  private stopped = false;
  private pending: Promise<void> = Promise.resolve();
  private cycle: ReturnType<typeof setInterval> | null = null;
  readonly mime: string;
  readonly ext: "webm" | "mp4";

  constructor(
    private room: Room,
    private names: Names,
    private onSegment: (segment: Segment) => Promise<void>,
    private onError: (message: string) => void,
    mime: string,
  ) {
    this.mime = mime;
    this.ext = mime.startsWith("video/mp4") ? "mp4" : "webm";
    this.canvas.width = WIDTH;
    this.canvas.height = HEIGHT;
    this.ctx = this.canvas.getContext("2d", { alpha: false })!;
    this.dest = this.audio.createMediaStreamDestination();
    const video = this.canvas.captureStream(FPS).getVideoTracks()[0];
    this.stream = new MediaStream([video, ...this.dest.stream.getAudioTracks()]);
  }

  start() {
    void this.audio.resume();
    this.draw();
    // A worker keeps the frame clock running when the tab is in the background (timers there are throttled).
    this.tickerUrl = URL.createObjectURL(
      new Blob(["let t;onmessage=(e)=>{clearInterval(t);if(e.data>0)t=setInterval(()=>postMessage(0),e.data)}"], { type: "text/javascript" }),
    );
    this.ticker = new Worker(this.tickerUrl);
    this.ticker.onmessage = () => this.draw();
    this.ticker.postMessage(Math.round(1000 / FPS));
    this.recorder = this.newRecorder();
    this.cycle = setInterval(() => this.rotate(), RECORDING_SEGMENT_MS);
  }

  /** Stops recording; resolves once the last segment has been handed over (uploaded). */
  async stop(): Promise<void> {
    if (this.stopped) return this.pending;
    this.stopped = true;
    if (this.cycle) clearInterval(this.cycle);
    const last = this.recorder;
    this.recorder = null;
    if (last && last.state !== "inactive") await this.finish(last);
    this.ticker?.postMessage(0);
    this.ticker?.terminate();
    if (this.tickerUrl) URL.revokeObjectURL(this.tickerUrl);
    for (const node of this.sources.values()) node.disconnect();
    this.sources.clear();
    this.stream.getTracks().forEach((t) => t.stop());
    await this.pending;
    void this.audio.close();
  }

  private newRecorder(): MediaRecorder {
    const rec = new MediaRecorder(this.stream, { mimeType: this.mime, videoBitsPerSecond: 1_200_000, audioBitsPerSecond: 96_000 });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    (rec as MediaRecorder & { chunks?: Blob[] }).chunks = chunks;
    rec.onerror = () => this.onError("Perekaman terhenti karena kesalahan browser.");
    rec.start(1000);
    this.segmentStart = performance.now();
    return rec;
  }

  /** Starts the next segment, then closes the current one (a short overlap instead of a gap). */
  private rotate() {
    if (this.stopped || !this.recorder) return;
    const old = this.recorder;
    const startedAt = this.segmentStart;
    this.recorder = this.newRecorder();
    void this.finish(old, startedAt);
  }

  private finish(rec: MediaRecorder, startedAt = this.segmentStart): Promise<void> {
    const index = ++this.index;
    const done = new Promise<void>((resolve) => {
      rec.onstop = async () => {
        const seconds = (performance.now() - startedAt) / 1000;
        const chunks = (rec as MediaRecorder & { chunks?: Blob[] }).chunks ?? [];
        let blob = new Blob(chunks, { type: this.mime.split(";")[0] });
        if (this.ext === "webm") {
          try {
            blob = await fixWebmDuration(blob, seconds * 1000, { logger: false });
          } catch {
            // Plays without a known duration; still a valid file.
          }
        }
        // Uploads run one after another, in order.
        this.pending = this.pending
          .then(() => this.onSegment({ blob, seconds, index, mime: this.mime, ext: this.ext }))
          .catch(() => this.onError(`Bagian rekaman ${index} gagal diunggah.`));
        resolve();
      };
    });
    rec.stop();
    return done.then(() => this.pending);
  }

  // Drawing -------------------------------------------------------------------------------------------------------

  private syncAudio() {
    const live = new Map<string, MediaStreamTrack>();
    const local = this.room.localParticipant;
    for (const pub of local.audioTrackPublications.values()) {
      if (pub.track && !pub.isMuted) live.set(pub.track.mediaStreamTrack.id, pub.track.mediaStreamTrack);
    }
    for (const p of this.room.remoteParticipants.values()) {
      for (const pub of p.audioTrackPublications.values()) {
        const t = pub.track;
        if (t instanceof RemoteAudioTrack && pub.isSubscribed) live.set(t.mediaStreamTrack.id, t.mediaStreamTrack);
      }
    }
    for (const [id, node] of this.sources) {
      if (!live.has(id)) {
        node.disconnect();
        this.sources.delete(id);
      }
    }
    for (const [id, track] of live) {
      if (this.sources.has(id) || track.readyState !== "live") continue;
      const node = this.audio.createMediaStreamSource(new MediaStream([track]));
      node.connect(this.dest);
      this.sources.set(id, node);
    }
  }

  /** Video elements the room shows, by participant + source (tiles carry data-meet-* attributes). */
  private videos(): { identity: string; source: string; el: HTMLVideoElement }[] {
    const list: { identity: string; source: string; el: HTMLVideoElement }[] = [];
    document.querySelectorAll<HTMLVideoElement>("video[data-meet-identity]").forEach((el) => {
      if (el.readyState >= 2 && el.videoWidth > 0) {
        list.push({ identity: el.dataset.meetIdentity!, source: el.dataset.meetSource ?? "camera", el });
      }
    });
    return list;
  }

  private draw() {
    if (this.stopped) return;
    this.syncAudio();
    const c = this.ctx;
    c.fillStyle = "#0b0d12";
    c.fillRect(0, 0, WIDTH, HEIGHT);
    const videos = this.videos();
    const people = [this.room.localParticipant.identity, ...[...this.room.remoteParticipants.values()].map((p) => p.identity)];
    const cameras = new Map(videos.filter((v) => v.source === Track.Source.Camera).map((v) => [v.identity, v.el]));
    const screen = videos.find((v) => v.source === Track.Source.ScreenShare);

    if (screen) {
      const side = 256;
      this.fit(screen.el, 0, 0, WIDTH - side - 8, HEIGHT, false);
      const shown = people.slice(0, 5);
      const h = Math.floor((HEIGHT - (shown.length - 1) * 8) / Math.max(shown.length, 1));
      shown.forEach((id, i) => this.tile(id, cameras.get(id), WIDTH - side, i * (h + 8), side, Math.min(h, 144)));
      this.label(`${this.names(screen.identity)} berbagi layar`, 16, HEIGHT - 16);
    } else {
      const n = Math.max(people.length, 1);
      const cols = n <= 1 ? 1 : n <= 4 ? 2 : n <= 9 ? 3 : n <= 16 ? 4 : 5;
      const rows = Math.ceil(n / cols);
      const gap = 8;
      const w = (WIDTH - gap * (cols + 1)) / cols;
      const h = Math.min((HEIGHT - gap * (rows + 1)) / rows, (w * 9) / 16);
      const top = (HEIGHT - (rows * h + (rows - 1) * gap)) / 2;
      people.forEach((id, i) => {
        const row = Math.floor(i / cols);
        const inRow = row === rows - 1 ? n - row * cols : cols;
        const left = (WIDTH - (inRow * w + (inRow - 1) * gap)) / 2;
        this.tile(id, cameras.get(id), left + (i % cols) * (w + gap), top + row * (h + gap), w, h);
      });
    }
    c.fillStyle = "#ef4444";
    c.beginPath();
    c.arc(WIDTH - 22, 22, 7, 0, Math.PI * 2);
    c.fill();
  }

  private tile(identity: string, el: HTMLVideoElement | undefined, x: number, y: number, w: number, h: number) {
    const c = this.ctx;
    c.save();
    c.beginPath();
    c.roundRect(x, y, w, h, 12);
    c.clip();
    c.fillStyle = "#1c2028";
    c.fillRect(x, y, w, h);
    if (el) this.fit(el, x, y, w, h, true);
    else {
      const name = this.names(identity);
      const r = Math.min(w, h) * 0.18;
      c.fillStyle = "#ff7401";
      c.beginPath();
      c.arc(x + w / 2, y + h / 2 - 6, r, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#fff";
      c.font = `600 ${Math.round(r * 0.8)}px system-ui, sans-serif`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]!.toUpperCase()).join("");
      c.fillText(initials || "?", x + w / 2, y + h / 2 - 6);
    }
    c.restore();
    this.label(this.names(identity), x + 10, y + h - 10, w - 20);
  }

  /** Draws a video element into a box (cover for camera tiles, contain for screen share). */
  private fit(el: HTMLVideoElement, x: number, y: number, w: number, h: number, cover: boolean) {
    const vw = el.videoWidth;
    const vh = el.videoHeight;
    if (!vw || !vh) return;
    const scale = cover ? Math.max(w / vw, h / vh) : Math.min(w / vw, h / vh);
    const dw = vw * scale;
    const dh = vh * scale;
    try {
      this.ctx.drawImage(el, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    } catch {
      // A frame that is not ready yet.
    }
  }

  private label(text: string, x: number, bottom: number, max = 600) {
    const c = this.ctx;
    c.font = "600 14px system-ui, sans-serif";
    c.textAlign = "left";
    c.textBaseline = "alphabetic";
    let t = text;
    while (t.length > 3 && c.measureText(t).width > max - 16) t = `${t.slice(0, -2)}…`;
    const w = c.measureText(t).width + 16;
    c.fillStyle = "rgba(0,0,0,0.55)";
    c.beginPath();
    c.roundRect(x, bottom - 24, w, 24, 8);
    c.fill();
    c.fillStyle = "#fff";
    c.fillText(t, x + 8, bottom - 7);
  }
}
