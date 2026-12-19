import type { Metadata } from "next";
import Link from "next/link";
import { AdminHeading } from "@/components/admin/ui";
import { IFolder, IPlus } from "@/components/portal/icons";
import { LiveRefresh } from "@/components/portal/live-refresh";
import { requireStaff } from "@/lib/auth";
import { dayKey } from "@/lib/portal/shared";
import { getViewerTimeZone } from "@/lib/portal/viewer-time";
import { createClient } from "@/lib/supabase/server";
import { MeetCalendar, MeetingList, type MeetingRow } from "./meet-ui";

export const metadata: Metadata = { title: "Public Meeting" };

const TABS = [
  { key: "mendatang", label: "Mendatang" },
  { key: "menunggu", label: "Menunggu persetujuan" },
  { key: "riwayat", label: "Riwayat" },
  { key: "kalender", label: "Kalender" },
] as const;
type Tab = (typeof TABS)[number]["key"];

const SELECT = "id, title, agenda, status, starts_at, ends_at, host_id, started_at, members:portal_meeting_members(user_id, role, rsvp, in_room)";

/** ISO time `hours` ago (module-level so the page body stays pure for the React lint rules). */
function hoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 3600 * 1000).toISOString();
}

export default async function MeetPage({ searchParams }: PageProps<"/admin/meet">) {
  const staff = await requireStaff();
  const sp = await searchParams;
  const tab: Tab = TABS.some((t) => t.key === sp.tab) ? (sp.tab as Tab) : "mendatang";
  const tz = await getViewerTimeZone();
  const supabase = await createClient();
  // Closes rooms everyone left without ending them, so lists and badges stay true.
  await supabase.rpc("portal_meet_sweep");

  const month = typeof sp.bulan === "string" && /^\d{4}-\d{2}$/.test(sp.bulan) ? sp.bulan : dayKey(new Date(), tz).slice(0, 7);

  let query = supabase.from("portal_meetings").select(SELECT);
  if (tab === "mendatang") query = query.in("status", ["approved", "live"]).gte("ends_at", hoursAgo(12)).order("starts_at");
  else if (tab === "menunggu") query = query.eq("status", "pending").order("starts_at");
  else if (tab === "riwayat") query = query.in("status", ["ended", "cancelled", "rejected"]).order("starts_at", { ascending: false }).limit(60);
  else {
    const [y, m] = month.split("-").map(Number);
    query = query
      .gte("starts_at", new Date(Date.UTC(y, m - 1, 1) - 24 * 3600 * 1000).toISOString())
      .lt("starts_at", new Date(Date.UTC(y, m, 1) + 24 * 3600 * 1000).toISOString())
      .order("starts_at");
  }

  const [{ data }, { count: pendingCount }, { data: access }] = await Promise.all([
    query,
    supabase.from("portal_meetings").select("id", { count: "exact", head: true }).eq("status", "pending"),
    staff.isFounder
      ? Promise.resolve({ data: { user_id: staff.id } })
      : supabase.from("portal_meet_storage_access").select("user_id").eq("user_id", staff.id).maybeSingle(),
  ]);
  // Approved meetings whose time passed without being started stay in "Mendatang" for 12 hours, then drop off.
  const meetings = (data ?? []) as MeetingRow[];
  const live = tab === "mendatang" ? meetings.filter((m) => m.status === "live") : [];
  const rest = tab === "mendatang" ? meetings.filter((m) => m.status !== "live") : meetings;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <LiveRefresh tables={["portal_meetings", "portal_meeting_members"]} />
      <AdminHeading
        eyebrow="Kantor"
        title="Public Meeting"
        description={
          staff.isOwner
            ? "Ruang rapat video di luar kerja harian departemen, mis. interview calon pegawai (2-20 orang). Rapat yang Anda buat langsung terjadwal; pengajuan pegawai lain menunggu persetujuan Anda."
            : "Ruang rapat video di luar kerja harian departemen, mis. interview calon pegawai (2-20 orang). Ajukan ruang rapat; Executive Lead menyetujuinya sebelum undangan terkirim. Kerja harian ada di menu Departemen."
        }
        actions={
          <div className="flex flex-wrap gap-2">
            {access && (
              <Link href="/admin/meet/storage" className="btn-secondary">
                <IFolder className="h-4 w-4" />
                Meeting Storage
              </Link>
            )}
            <Link href="/admin/meet/new" className="btn-accent">
              <IPlus className="h-4 w-4" />
              {staff.isOwner ? "Buat rapat" : "Ajukan rapat"}
            </Link>
          </div>
        }
      />

      <nav className="flex gap-1 overflow-x-auto rounded-full bg-white/70 p-1 ring-1 ring-silver-200" aria-label="Tampilan">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/admin/meet?tab=${t.key}`}
            className={`flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition ${
              tab === t.key ? "bg-ink-900 text-white" : "text-silver-600 hover:bg-silver-100 hover:text-ink-900"
            }`}
          >
            {t.label}
            {t.key === "menunggu" && (pendingCount ?? 0) > 0 && (
              <span className={`rounded-full px-1.5 text-[11px] ${tab === t.key ? "bg-white/20" : "bg-amber-100 text-amber-800"}`}>{pendingCount}</span>
            )}
          </Link>
        ))}
      </nav>

      {live.length > 0 && (
        <section>
          <h2 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-red-600">
            <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
            Sedang berlangsung
          </h2>
          <MeetingList meetings={live} empty="" />
        </section>
      )}

      {tab === "kalender" ? (
        <MeetCalendar meetings={meetings} month={month} />
      ) : (
        <MeetingList
          meetings={rest}
          empty={
            tab === "mendatang"
              ? live.length
                ? "Tidak ada rapat lain yang terjadwal"
                : "Belum ada rapat terjadwal"
              : tab === "menunggu"
                ? "Tidak ada pengajuan yang menunggu"
                : "Belum ada riwayat rapat"
          }
        />
      )}
    </div>
  );
}
