/* eslint-disable @next/next/no-img-element -- requested profile photo from Supabase Storage */
import type { Metadata } from "next";
import Link from "next/link";
import { AdminHeading } from "@/components/admin/ui";
import { Panel } from "@/components/portal/form-ui";
import { IChevronRight, IClock, ICrown, ILock } from "@/components/portal/icons";
import { requireStaff } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import {
  avatarUrl,
  displayName,
  formatDate,
  GENDER_LABELS,
  PROFILE_FIELD_LABELS,
  profileFieldValue,
  RANK_LABELS,
  timeAgo,
} from "@/lib/portal/shared";
import { createClient } from "@/lib/supabase/server";
import { CancelRequestButton, MyAvatar, PasswordForm, ProfileForm } from "./forms";
import { getViewerTimeZone } from "@/lib/portal/viewer-time";
import { LiveRefresh } from "@/components/portal/live-refresh";

export const metadata: Metadata = { title: "Profil saya" };

const STATUS = {
  approved: { label: "Disetujui", className: "bg-emerald-50 text-emerald-700" },
  rejected: { label: "Ditolak", className: "bg-red-50 text-red-700" },
  cancelled: { label: "Dibatalkan", className: "bg-silver-100 text-silver-600" },
  pending: { label: "Menunggu", className: "bg-amber-50 text-amber-800" },
} as const;

export default async function MyProfilePage() {
  const me = await requireStaff();
  const tz = await getViewerTimeZone();
  const supabase = await createClient();
  const { data: requests } = await supabase
    .from("profile_change_requests")
    .select("id, changes, note, status, review_note, reviewed_at, created_at, reviewer:profiles!profile_change_requests_reviewed_by_fkey(full_name)")
    .eq("profile_id", me.id)
    .order("created_at", { ascending: false })
    .limit(6);
  const pending = requests?.find((r) => r.status === "pending") ?? null;
  const history = (requests ?? []).filter((r) => r.status !== "pending").slice(0, 5);
  const changes = (pending?.changes ?? {}) as Record<string, string | null>;
  const has = (k: string) => Object.prototype.hasOwnProperty.call(changes, k);

  const name = displayName(me);
  // The form starts from what is waiting for approval, so a new submission adds to it.
  const values = {
    full_name: (has("full_name") ? changes.full_name : me.full_name) ?? "",
    gender: (has("gender") ? changes.gender : me.gender) ?? "",
    email: (has("email") ? changes.email : me.email) ?? "",
    birth_place: (has("birth_place") ? changes.birth_place : me.birth_place) ?? "",
    birth_date: (has("birth_date") ? changes.birth_date : me.birth_date) ?? "",
    phone: (has("phone") ? changes.phone : me.phone) ?? "",
    bio: (has("bio") ? changes.bio : me.bio) ?? "",
  };
  const allowed = me.isOwner ? PERMISSIONS : PERMISSIONS.filter((p) => me.permissions.includes(p.key));
  const now = new Date().getTime(); // server component: rendered once per request

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <LiveRefresh tables={["profiles"]} filter={`id=eq.${me.id}`} />
      <LiveRefresh tables={["profile_change_requests"]} filter={`profile_id=eq.${me.id}`} />
      <AdminHeading
        eyebrow="Profil saya"
        title={name}
        description={
          me.isOwner
            ? "Perubahan profil Anda langsung tersimpan."
            : "Setiap perubahan data (nama, jenis kelamin, email, foto, tempat dan tanggal lahir, nomor HP, bio) berlaku setelah disetujui Managing Director atau kepala departemen Anda."
        }
        actions={
          <Link href={`/admin/people/${me.id}`} className="btn-secondary">
            Lihat profil saya
            <IChevronRight className="h-4 w-4" />
          </Link>
        }
      />

      {pending && (
        <section className="rounded-[24px] bg-amber-50/80 p-5 ring-1 ring-amber-100 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <IClock className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <div>
                <p className="font-semibold text-amber-950">Menunggu persetujuan</p>
                <p className="text-sm text-amber-900/80">Dikirim {timeAgo(pending.created_at, now, tz)} lalu. Anda bisa menambah atau mengubahnya.</p>
              </div>
            </div>
            <CancelRequestButton id={pending.id} />
          </div>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2">
            {Object.entries(changes).map(([k, v]) => (
              <li key={k} className="rounded-2xl bg-white/80 px-4 py-3 text-sm ring-1 ring-amber-100">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-amber-800/70">{PROFILE_FIELD_LABELS[k] ?? k}</p>
                {k === "avatar_path" ? (
                  v ? (
                    <img src={avatarUrl(v) ?? ""} alt="Foto baru" className="mt-2 h-14 w-14 rounded-full object-cover" />
                  ) : (
                    <p className="mt-0.5 text-ink-900">Hapus foto</p>
                  )
                ) : (
                  <p className="mt-0.5 break-words text-ink-900">{profileFieldValue(k, v)}</p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <Panel title="Foto profil">
            <MyAvatar person={{ id: me.id, name, avatar: avatarUrl(me.avatar_path) }} isOwner={me.isOwner} />
          </Panel>
          <Panel title="Data pribadi">
            <ProfileForm values={values} isOwner={me.isOwner} />
          </Panel>
          {history.length > 0 && (
            <Panel title="Riwayat pengajuan">
              <ul className="divide-y divide-silver-100">
                {history.map((r) => {
                  const s = STATUS[r.status as keyof typeof STATUS] ?? STATUS.cancelled;
                  return (
                    <li key={r.id} className="flex flex-wrap items-start gap-3 py-3 text-sm">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.className}`}>{s.label}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-ink-900">
                          {Object.keys((r.changes ?? {}) as object)
                            .map((k) => PROFILE_FIELD_LABELS[k] ?? k)
                            .join(", ")}
                        </span>
                        {r.review_note && (
                          <span className="mt-0.5 block text-silver-600">
                            “{r.review_note}”{r.reviewer?.full_name ? ` · ${r.reviewer.full_name}` : ""}
                          </span>
                        )}
                      </span>
                      <span className="text-xs text-silver-500">{timeAgo(r.reviewed_at ?? r.created_at, now, tz)}</span>
                    </li>
                  );
                })}
              </ul>
            </Panel>
          )}
        </div>

        <div className="space-y-6">
          <Panel title="Data kepegawaian" description="Diatur oleh Managing Director.">
            <dl className="space-y-3 text-sm">
              {(
                [
                  ["Jabatan", me.positionName ?? (me.isOwner ? RANK_LABELS[me.rank] : "-")],
                  ["Departemen", me.headOf ? `${me.headOf.name} (kepala)` : (me.departmentName ?? "-")],
                  ["Fungsi", me.manages ? `${me.manages.name} (manager)` : (me.functionName ?? "-")],
                  ["ID pegawai", me.employee_code ?? "-"],
                  ["Tanggal masuk", me.join_date ? formatDate(me.join_date) : "-"],
                  ["Email perusahaan", me.email ?? "-"],
                  ["Jenis kelamin", me.gender ? GENDER_LABELS[me.gender] : "-"],
                ] as const
              ).map(([k, v]) => (
                <div key={k} className="flex items-start justify-between gap-4">
                  <dt className="text-silver-500">{k}</dt>
                  <dd className="text-right font-medium break-all text-ink-900">{v}</dd>
                </div>
              ))}
            </dl>
          </Panel>

          <Panel title="Akses saya">
            {me.isOwner ? (
              <p className="flex items-start gap-2 text-sm text-ink-800">
                <ICrown className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                Semua akses, termasuk Akun &amp; akses, Departemen dan Persetujuan.
              </p>
            ) : (
              <>
                <p className="text-sm font-semibold text-ink-900">
                  {me.permissions_override
                    ? "Akses khusus dari Managing Director"
                    : me.functionName
                      ? `Akses fungsi ${me.functionName} (${me.departmentName ?? "-"})`
                      : me.departmentName
                        ? `Akses departemen ${me.departmentName}`
                        : "Tanpa akses bisnis"}
                </p>
                <ul className="mt-3 flex flex-wrap gap-1.5">
                  {["Beranda", "Chat", "Notifikasi", "Pegawai"].map((x) => (
                    <li key={x} className="rounded-full bg-silver-100 px-2.5 py-0.5 text-xs font-medium text-ink-800">
                      {x}
                    </li>
                  ))}
                  {allowed.map((p) => (
                    <li key={p.key} className="rounded-full bg-ink-900 px-2.5 py-0.5 text-xs font-medium text-white">
                      {p.label}
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-xs text-silver-500">Akses diatur per departemen oleh Managing Director.</p>
              </>
            )}
          </Panel>

          <Panel title="Ganti password">
            {me.password_source === "assigned" && (
              <p className="mb-4 flex items-start gap-2 rounded-2xl bg-brand-50/70 p-3 text-xs text-ink-800 ring-1 ring-brand-100">
                <ILock className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                Anda masih memakai password awal dari Managing Director atau kepala departemen. Sebaiknya ganti dengan password pribadi.
              </p>
            )}
            <PasswordForm />
          </Panel>
        </div>
      </div>
    </div>
  );
}
