import fixWebmDuration from "fix-webm-duration";
import { WORK_RECORDING_SEGMENT_MS } from "@/lib/portal/work";

/**
 * Records one person's camera + microphone in their own browser while they are clocked in (camera on in a live work
 * session). Low bitrate (about 125 MB an hour), cut into independent ~5-minute files that are handed to `onSegment`
 * (upload) as the session goes on, so a closed tab loses at most the current file. The Executive Lead is never
 * recorded (the room does not start a recorder for them).
 */

export type WorkSegment = { blob: Blob; seconds: number; startedAt: number; index: number; mime: "video/webm" | "video/mp4"; ext: "webm" | "mp4" };

const VIDEO_BPS = 250_000;
const AUDIO_BPS = 32_000;

export function pickWorkMime(): string | null {
  if (typeof MediaRecorder === "undefined") return null;
  const candidates = ["video/webm;codecs=vp8,opus", "video/webm;codecs=vp9,opus", "video/webm", "video/mp4;codecs=avc1,mp4a", "video/mp4"];
  return candidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? null;
}

export class WorkRecorder {
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private startedAt = 0;
  private startedPerf = 0;
  private index = 0;
  private cycle: ReturnType<typeof setInterval> | null = null;
  private stopped = false;
  private pending: Promise<void> = Promise.resolve();
  private readonly mime: string;
  private readonly ext: "webm" | "mp4";

  constructor(
    private stream: MediaStream,
    mime: string,
    private onSegment: (segment: WorkSegment) => Promise<void>,
    private onError: (message: string) => void,
  ) {
    this.mime = mime;
    this.ext = mime.startsWith("video/mp4") ? "mp4" : "webm";
  }

  start() {
    this.recorder = this.next();
    this.cycle = setInterval(() => this.rotate(), WORK_RECORDING_SEGMENT_MS);
  }

  /** Stops recording; resolves once the last file has been handed over. The stream's tracks are left running. */
  async stop(): Promise<void> {
    if (this.stopped) return this.pending;
    this.stopped = true;
    if (this.cycle) clearInterval(this.cycle);
    const last = this.recorder;
    this.recorder = null;
    if (last && last.state !== "inactive") await this.finish(last, this.chunks, this.startedAt, this.startedPerf);
    await this.pending;
  }

  private next(): MediaRecorder {
    const rec = new MediaRecorder(this.stream, { mimeType: this.mime, videoBitsPerSecond: VIDEO_BPS, audioBitsPerSecond: AUDIO_BPS });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    rec.onerror = () => this.onError("Perekaman terhenti karena kesalahan browser. Matikan lalu nyalakan kamera lagi.");
    rec.start(2000);
    this.chunks = chunks;
    this.startedAt = Date.now();
    this.startedPerf = performance.now();
    return rec;
  }

  /** Starts the next file, then closes the current one (a short overlap instead of a gap). */
  private rotate() {
    if (this.stopped || !this.recorder) return;
    const old = this.recorder;
    const chunks = this.chunks;
    const startedAt = this.startedAt;
    const startedPerf = this.startedPerf;
    this.recorder = this.next();
    void this.finish(old, chunks, startedAt, startedPerf);
  }

  private finish(rec: MediaRecorder, chunks: Blob[], startedAt: number, startedPerf: number): Promise<void> {
    const index = ++this.index;
    const done = new Promise<void>((resolve) => {
      rec.onstop = async () => {
        const seconds = Math.min(900, Math.max(1, Math.round((performance.now() - startedPerf) / 1000)));
        const type = this.ext === "mp4" ? "video/mp4" : "video/webm";
        let blob = new Blob(chunks, { type });
        if (this.ext === "webm") {
          try {
            blob = await fixWebmDuration(blob, seconds * 1000, { logger: false });
          } catch {
            // Plays without a known duration; still a valid file.
          }
        }
        if (blob.size > 0) {
          this.pending = this.pending
            .then(() => this.onSegment({ blob, seconds, startedAt, index, mime: type, ext: this.ext }))
            .catch(() => this.onError(`Rekaman bagian ${index} gagal diunggah.`));
        }
        resolve();
      };
    });
    try {
      rec.stop();
    } catch {
      return Promise.resolve();
    }
    return done.then(() => this.pending);
  }
}
