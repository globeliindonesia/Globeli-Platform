import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { Panel } from "@/components/portal/form-ui";
import { IArrowLeft } from "@/components/portal/icons";
import { requireStaff } from "@/lib/auth";
import { MEET_RECORDINGS_BUCKET, formatBytes, formatDuration, parseSegments } from "@/lib/portal/meet";
import { formatDate, formatTime } from "@/lib/portal/shared";
import { getViewerTimeZone } from "@/lib/portal/viewer-time";
import { createClient } from "@/lib/supabase/server";
import { AvatarStack } from "../../meet-ui";
import { canOpenStorage } from "../access";
import { DeleteRecording, HostName, RecordingPlayer, SegmentDownloads, type PlayerSegment } from "../storage-ui";

export const metadata: Metadata = { title: "Rekaman rapat" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function slug(title: string) {
  return (
    title
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 50) || "rapat"
  );
}

export default async function RecordingPage({ params }: PageProps<"/admin/meet/storage/[id]">) {
  const staff = await requireStaff();
  if (!(await canOpenStorage(staff))) redirect("/admin/meet/storage");
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const tz = await getViewerTimeZone();
  const supabase = await createClient();
  const { data: rec } = await supabase
    .from("portal_meeting_recordings")
    .select("id, meeting_id, title, host_id, requested_by, status, started_at, ended_at, duration_seconds, size_bytes, mime, participants, segments")
    .eq("id", id)
    .maybeSingle();
  if (!rec) notFound();

  const parts = parseSegments(rec.segments);
  const name = slug(rec.title);
  const signed = await Promise.all(
    parts.map(async (s, i) => {
      const ext = s.path.endsWith(".mp4") ? "mp4" : "webm";
      const bucket = supabase.storage.from(MEET_RECORDINGS_BUCKET);
      const [play, download] = await Promise.all([
        bucket.createSignedUrl(s.path, 3 * 3600),
        bucket.createSignedUrl(s.path, 3 * 3600, { download: `${name}-bagian-${i + 1}.${ext}` }),
      ]);
      if (!play.data || !download.data) return null;
      return { url: play.data.signedUrl, download: download.data.signedUrl, seconds: s.seconds, size: s.size } satisfies PlayerSegment;
    }),
  );
  const segments = signed.filter((s): s is PlayerSegment => s !== null);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Link href="/admin/meet/storage" className="inline-flex items-center gap-1.5 text-sm font-semibold text-silver-600 hover:text-ink-900">
        <IArrowLeft className="h-4 w-4" />
        Meeting Storage
      </Link>
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-brand-600">Rekaman rapat</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-ink-900">{rec.title || "Rapat"}</h1>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          {rec.status === "recording" ? (
            <p className="rounded-[24px] bg-red-50 p-6 text-sm text-red-700 ring-1 ring-red-200">
              Rapat ini masih direkam. Bagian yang sudah tersimpan bisa diputar di bawah; muat ulang halaman untuk bagian terbaru.
            </p>
          ) : rec.status === "failed" ? (
            <p className="rounded-[24px] bg-silver-50 p-6 text-sm text-silver-700 ring-1 ring-silver-200">
              Rekaman gagal tersimpan (browser perekam tertutup sebelum bagian pertama selesai).
            </p>
          ) : null}
          <RecordingPlayer segments={segments} title={rec.title} />
          {staff.isOwner && (
            <Link href={`/admin/meet/${rec.meeting_id}`} className="btn-secondary inline-flex">
              Buka halaman rapat (notulen, chat, file)
            </Link>
          )}
        </div>

        <aside className="space-y-4">
          <Panel title="Detail">
            <dl className="space-y-2.5 text-sm">
              <Item label="Tanggal">{formatDate(rec.started_at, { weekday: "long", day: "numeric", month: "long", year: "numeric" }, tz)}</Item>
              <Item label="Waktu">
                {rec.started_at ? formatTime(rec.started_at, tz) : "-"}
                {rec.ended_at ? ` - ${formatTime(rec.ended_at, tz)}` : ""}
              </Item>
              <Item label="Durasi">{formatDuration(rec.duration_seconds)}</Item>
              <Item label="Host">
                <HostName id={rec.host_id} />
              </Item>
              <Item label="Direkam oleh">
                <HostName id={rec.requested_by} />
              </Item>
              <Item label="Peserta">
                <AvatarStack ids={rec.participants ?? []} max={8} />
              </Item>
              <Item label="Ukuran">
                {formatBytes(Number(rec.size_bytes))} · {segments.length} bagian · {rec.mime?.startsWith("video/mp4") ? "MP4" : "WebM"}
              </Item>
            </dl>
          </Panel>
          {segments.length > 0 && (
            <Panel title="Unduh">
              <SegmentDownloads segments={segments} />
            </Panel>
          )}
          {staff.isFounder && <DeleteRecording id={rec.id} />}
        </aside>
      </div>
    </div>
  );
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="text-silver-500">{label}</dt>
      <dd className="text-right font-semibold text-ink-900">{children}</dd>
    </div>
  );
}
