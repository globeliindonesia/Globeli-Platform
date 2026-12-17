import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { AdminHeading } from "@/components/admin/ui";
import { Panel } from "@/components/portal/form-ui";
import { IArrowLeft, IClock, IFolder, IRecord, ISearch, IShield } from "@/components/portal/icons";
import { LiveRefresh } from "@/components/portal/live-refresh";
import { requireStaff } from "@/lib/auth";
import { formatBytes, formatDuration } from "@/lib/portal/meet";
import { formatDate, formatTime } from "@/lib/portal/shared";
import { getViewerTimeZone } from "@/lib/portal/viewer-time";
import { createClient } from "@/lib/supabase/server";
import { AvatarStack } from "../meet-ui";
import { canOpenStorage } from "./access";
import { HostName, StorageAccess } from "./storage-ui";

export const metadata: Metadata = { title: "Meeting Storage" };

export default async function MeetingStoragePage({ searchParams }: PageProps<"/admin/meet/storage">) {
  const staff = await requireStaff();
  const allowed = await canOpenStorage(staff);
  if (!allowed) {
    return (
      <div className="mx-auto max-w-xl py-16 text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-silver-100 text-silver-600">
          <IShield className="h-7 w-7" />
        </span>
        <h1 className="mt-4 text-2xl font-bold text-ink-900">Meeting Storage</h1>
        <p className="mt-2 text-sm text-silver-600">Rekaman rapat hanya bisa dibuka Founder dan akun yang diberi akses oleh Founder.</p>
        <Link href="/admin/meet" className="btn-secondary mt-6 inline-flex">
          Kembali ke Meet
        </Link>
      </div>
    );
  }

  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "";
  const tz = await getViewerTimeZone();
  const supabase = await createClient();
  let query = supabase
    .from("portal_meeting_recordings")
    .select("id, meeting_id, title, host_id, requested_by, status, started_at, ended_at, duration_seconds, size_bytes, participants, segments")
    .in("status", ["recording", "ready", "failed"])
    .order("started_at", { ascending: false, nullsFirst: false })
    .limit(200);
  if (q) query = query.ilike("title", `%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`);
  const [{ data: recordings }, { data: grants }] = await Promise.all([
    query,
    staff.isFounder ? supabase.from("portal_meet_storage_access").select("user_id, created_at").order("created_at") : Promise.resolve({ data: null }),
  ]);
  const list = recordings ?? [];
  const ready = list.filter((r) => r.status === "ready");
  const totalSeconds = ready.reduce((s, r) => s + r.duration_seconds, 0);
  const totalBytes = list.reduce((s, r) => s + Number(r.size_bytes), 0);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <LiveRefresh tables={["portal_meeting_recordings"]} />
      <Link href="/admin/meet" className="inline-flex items-center gap-1.5 text-sm font-semibold text-silver-600 hover:text-ink-900">
        <IArrowLeft className="h-4 w-4" />
        Meet
      </Link>
      <AdminHeading
        eyebrow="Kantor"
        title="Meeting Storage"
        description={
          staff.isFounder
            ? "Semua rekaman rapat tersimpan di sini. Hanya Anda yang bisa membukanya, kecuali akun yang Anda beri akses."
            : "Rekaman rapat. Anda bisa membukanya karena diberi akses oleh Founder."
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat icon={<IRecord className="h-5 w-5" />} label="Rekaman" value={String(ready.length)} />
        <Stat icon={<IClock className="h-5 w-5" />} label="Total durasi" value={formatDuration(totalSeconds)} />
        <Stat icon={<IFolder className="h-5 w-5" />} label="Ruang terpakai" value={formatBytes(totalBytes)} />
      </div>

      <div className={staff.isFounder ? "grid gap-6 lg:grid-cols-[1fr_320px]" : ""}>
        <section className="space-y-3">
          <form className="relative" action="/admin/meet/storage">
            <ISearch className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-silver-500" />
            <input name="q" defaultValue={q} placeholder="Cari judul rapat" className="input !rounded-full !pl-11" />
          </form>
          {list.length === 0 ? (
            <p className="rounded-[24px] bg-white/70 px-6 py-12 text-center text-sm text-silver-600 ring-1 ring-silver-200">
              {q ? "Tidak ada rekaman yang cocok." : "Belum ada rekaman. Host atau co-host bisa merekam dari ruang rapat setelah semua peserta setuju."}
            </p>
          ) : (
            <ul className="space-y-2">
              {list.map((r) => (
                <li key={r.id}>
                  <Link
                    href={`/admin/meet/storage/${r.id}`}
                    className="card-float flex flex-wrap items-center gap-4 rounded-[24px] p-4 transition hover:-translate-y-0.5 sm:flex-nowrap"
                  >
                    <span
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${
                        r.status === "ready" ? "bg-ink-900 text-white" : r.status === "recording" ? "bg-red-50 text-red-600" : "bg-silver-100 text-silver-500"
                      }`}
                    >
                      <IRecord className="h-5 w-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-ink-900">{r.title || "Rapat"}</span>
                      <span className="mt-0.5 block text-xs text-silver-600">
                        {r.started_at ? `${formatDate(r.started_at, { weekday: "short", day: "numeric", month: "short", year: "numeric" }, tz)} · ${formatTime(r.started_at, tz)}` : "-"}
                        {" · "}
                        {formatDuration(r.duration_seconds)} · <HostName id={r.host_id} />
                      </span>
                    </span>
                    <span className="flex items-center gap-3">
                      <AvatarStack ids={r.participants ?? []} max={4} />
                      <span className="w-20 text-right text-xs text-silver-500">
                        {r.status === "ready" ? formatBytes(Number(r.size_bytes)) : r.status === "recording" ? "Merekam…" : "Gagal"}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        {staff.isFounder && (
          <aside>
            <Panel title="Akses Meeting Storage" description="Hanya Founder yang bisa membuka rekaman. Beri akses ke akun lain bila perlu; akses bisa dicabut kapan saja.">
              <StorageAccess granted={(grants ?? []).map((g) => g.user_id)} />
            </Panel>
          </aside>
        )}
      </div>
    </div>
  );
}

function Stat({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="card-float flex items-center gap-3 rounded-[24px] p-4">
      <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">{icon}</span>
      <span>
        <span className="block text-xs font-semibold uppercase tracking-[0.15em] text-silver-500">{label}</span>
        <span className="block text-lg font-bold text-ink-900">{value}</span>
      </span>
    </div>
  );
}
