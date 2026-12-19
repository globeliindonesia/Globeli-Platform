import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { AdminHeading } from "@/components/admin/ui";
import { Avatar } from "@/components/portal/avatar";
import { Panel } from "@/components/portal/form-ui";
import { IChevronRight, ICrown, IUserPlus } from "@/components/portal/icons";
import { LiveRefresh } from "@/components/portal/live-refresh";
import { getStaffEmailDomain, requireLeader } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { getDepartments } from "@/lib/portal/departments";
import { avatarUrl, displayName, formatDate, timeAgo } from "@/lib/portal/shared";
import { getViewerTimeZone } from "@/lib/portal/viewer-time";
import { createClient } from "@/lib/supabase/server";
import { PasswordPanel, StatusForm } from "../users/forms";
import { StaffTabs } from "../users/tabs";
import {
  CancelRequestButton,
  DeleteDepartmentButton,
  DeleteFunctionButton,
  DepartmentForm,
  FunctionForm,
  MemberAccessForm,
  RequestAccountForm,
  type HeadCandidate,
} from "./forms";

export const metadata: Metadata = { title: "Struktur organisasi" };

const PERMISSION_LABEL = new Map<string, string>(PERMISSIONS.map((p) => [p.key, p.label]));

const REQUEST_STATUS = {
  pending: { label: "Menunggu Executive Lead", className: "bg-amber-50 text-amber-700" },
  approved: { label: "Disetujui", className: "bg-emerald-50 text-emerald-700" },
  rejected: { label: "Ditolak", className: "bg-red-50 text-red-700" },
  cancelled: { label: "Dibatalkan", className: "bg-silver-100 text-silver-600" },
} as const;

function AccessChips({ permissions }: { permissions: string[] }) {
  if (permissions.length === 0) return <span className="text-xs text-silver-500">Tanpa akses bisnis (hanya portal: beranda, chat, pegawai, meet)</span>;
  return (
    <span className="flex flex-wrap gap-1.5">
      {permissions.map((p) => (
        <span key={p} className="rounded-full bg-silver-100 px-2.5 py-0.5 text-xs font-medium text-ink-800">
          {PERMISSION_LABEL.get(p) ?? p}
        </span>
      ))}
    </span>
  );
}

export default async function DepartmentsPage() {
  const me = await requireLeader();
  const tz = await getViewerTimeZone();
  const supabase = await createClient();
  const [departments, { data: people }, { data: requests }, { data: status }, domain, h] = await Promise.all([
    getDepartments(supabase),
    supabase
      .from("profiles")
      .select("id, full_name, email, employee_code, avatar_path, last_seen_at, department_id, function_id, rank, is_active, permissions_override, join_date, position:positions(name)")
      .order("employee_code"),
    supabase
      .from("portal_account_requests")
      .select("id, full_name, email, position_name, status, review_note, created_at, reviewed_at, profile_id, department:portal_departments(name), function:portal_department_functions(name), requester:profiles!portal_account_requests_requested_by_fkey(full_name, email)")
      .order("created_at", { ascending: false })
      .limit(40),
    me.isOwner ? Promise.resolve({ data: null }) : supabase.rpc("portal_account_status"),
    getStaffEmailDomain(),
    headers(),
  ]);
  const all = people ?? [];
  const reqs = requests ?? [];
  const now = new Date().getTime(); // server component: rendered once per request
  const fnName = new Map(departments.flatMap((d) => d.functions).map((f) => [f.id, f.name]));

  // Department head or function manager ------------------------------------------------------------------------------
  if (!me.isOwner) {
    const dept = departments.find((d) => d.id === (me.headOf?.id ?? me.manages?.departmentId));
    const fn = me.headOf ? null : dept?.functions.find((f) => f.id === me.manages?.id) ?? null;
    if (!dept || (!me.headOf && !fn)) {
      return (
        <div className="mx-auto max-w-3xl">
          <AdminHeading eyebrow="Struktur organisasi" title="Struktur organisasi" description="Anda tidak lagi memimpin departemen atau fungsi." />
        </div>
      );
    }
    const members = all.filter((p) => (fn ? p.function_id === fn.id : p.department_id === dept.id) && p.id !== me.id);
    const memberFn = (id: string | null) => (id ? dept.functions.find((f) => f.id === id) ?? null : null);
    const team = fn ? `${fn.name} (${dept.name})` : dept.name;
    const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
    const loginUrl = `${h.get("x-forwarded-proto") ?? "https"}://${host}/companyportal`;
    const statusById = new Map((status ?? []).map((s) => [s.id, s]));
    return (
      <div className="mx-auto max-w-5xl space-y-6">
        <LiveRefresh tables={["profiles", "portal_departments", "portal_department_functions", "portal_account_requests"]} />
        <AdminHeading
          eyebrow={fn ? `Manager ${fn.name} · ${dept.name}` : `Kepala departemen ${dept.name}`}
          title={fn ? `Fungsi ${fn.name}` : `Departemen ${dept.name}`}
          description={`Pimpin tim ${team}: atur akses kerja anggota, bantu reset password atau nonaktifkan akun, dan ajukan pegawai baru. Akses tim diatur oleh Executive Lead; Anda bisa membagikan akses yang Anda miliki ke anggota.`}
        />

        <Panel title={fn ? "Tugas & akses fungsi" : "Tugas & akses departemen"}>
          {(fn ?? dept).description && <p className="mb-3 text-sm text-ink-800">{(fn ?? dept).description}</p>}
          <AccessChips permissions={(fn ?? dept).permissions} />
          {!fn && dept.functions.length > 0 && (
            <ul className="mt-4 grid gap-2 sm:grid-cols-2">
              {dept.functions.map((f) => (
                <li key={f.id} className="rounded-2xl bg-silver-50 p-3 text-sm">
                  <span className="font-semibold text-ink-900">Fungsi {f.name}</span>
                  <span className="block text-xs text-silver-600">{f.managerName ? `Manager: ${f.managerName}` : "Belum ada manager"}</span>
                  <span className="mt-2 block">
                    <AccessChips permissions={f.permissions} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title={`Anggota (${members.length})`} description="Data pegawai diubah oleh Executive Lead. Anda bisa mengatur akses kerja, melihat password awal, mengatur ulang password dan menonaktifkan akun.">
          {members.length === 0 ? (
            <p className="text-sm text-silver-600">Belum ada anggota. Ajukan pegawai baru di bawah.</p>
          ) : (
            <ul className="divide-y divide-silver-100">
              {members.map((p) => {
                const name = displayName(p);
                const st = statusById.get(p.id);
                return (
                  <li key={p.id} className="py-3">
                    <details className="group">
                      <summary className="flex cursor-pointer list-none items-center gap-3">
                        <Avatar person={{ id: p.id, name, avatar: avatarUrl(p.avatar_path), lastSeen: p.last_seen_at }} showOnline />
                        <span className="min-w-0 flex-1 leading-tight">
                          <span className="block truncate font-semibold text-ink-900">
                            {name}
                            {!p.is_active && <span className="ml-2 rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700">Nonaktif</span>}
                          </span>
                          <span className="block truncate text-xs text-silver-500">
                            {[
                              p.employee_code,
                              p.position?.name,
                              !fn && p.function_id ? fnName.get(p.function_id) : null,
                              p.join_date ? `Bergabung ${formatDate(p.join_date)}` : null,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        </span>
                        <span className="text-xs font-semibold text-silver-600 group-open:text-ink-900">Kelola</span>
                        <IChevronRight className="h-4 w-4 text-silver-400 transition group-open:rotate-90" />
                      </summary>
                      <div className="mt-4 grid gap-4 pl-0 sm:pl-12 lg:grid-cols-[2fr_1fr]">
                        <div className="rounded-2xl bg-white p-4 ring-1 ring-silver-200 lg:col-span-2">
                          <p className="mb-1 font-semibold text-ink-900">Akses kerja</p>
                          <p className="mb-3 text-xs text-silver-600">Tentukan menu kerja yang bisa dibuka {name}. Anda hanya bisa memberi akses yang Anda miliki.</p>
                          <MemberAccessForm
                            id={p.id}
                            name={name}
                            custom={p.permissions_override}
                            teamLabel={memberFn(p.function_id) ? `fungsi ${memberFn(p.function_id)!.name}` : `departemen ${dept.name}`}
                            teamPermissions={memberFn(p.function_id)?.permissions ?? dept.permissions}
                            mine={me.permissions}
                          />
                        </div>
                        <PasswordPanel account={p} hasAssigned={Boolean(st?.has_assigned_password)} isSelf={false} loginUrl={loginUrl} />
                        <div className="space-y-2">
                          <p className="text-sm text-silver-600">
                            {st?.last_sign_in_at ? `Terakhir masuk ${timeAgo(st.last_sign_in_at, now, tz)} lalu.` : "Belum pernah masuk."}
                          </p>
                          <StatusForm id={p.id} active={p.is_active} name={name} />
                          <Link href={`/admin/people/${p.id}`} className="block text-sm font-semibold text-ink-900 hover:underline">
                            Lihat profil
                          </Link>
                        </div>
                      </div>
                    </details>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <Panel
          title="Ajukan pegawai baru"
          description={`Akun dibuat setelah disetujui Executive Lead, langsung masuk ke ${team}. Anda mendapat notifikasi dan bisa melihat password awalnya di sini.`}
        >
          <RequestAccountForm domain={domain} departmentName={team} />
        </Panel>

        {reqs.length > 0 && (
          <Panel title="Pengajuan saya">
            <ul className="divide-y divide-silver-100">
              {reqs.map((r) => {
                const s = REQUEST_STATUS[r.status as keyof typeof REQUEST_STATUS] ?? REQUEST_STATUS.cancelled;
                return (
                  <li key={r.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.className}`}>{s.label}</span>
                    <span className="min-w-0 flex-1">
                      <span className="font-semibold text-ink-900">{r.full_name}</span>
                      <span className="text-silver-600"> · {r.position_name} · {r.email}</span>
                      {r.review_note && <span className="block text-xs text-silver-500">“{r.review_note}”</span>}
                    </span>
                    <span className="text-xs text-silver-500">{formatDate(r.created_at, {}, tz)}</span>
                    {r.status === "pending" && <CancelRequestButton id={r.id} />}
                  </li>
                );
              })}
            </ul>
          </Panel>
        )}
      </div>
    );
  }

  // Executive Lead ------------------------------------------------------------------------------------------------
  const active = all.filter((p) => p.is_active);
  const deptName = new Map(departments.map((d) => [d.id, d.name]));
  const toCandidate = (p: (typeof all)[number]): HeadCandidate => ({
    id: p.id,
    name: p.rank === "founder" ? `${displayName(p)} (Executive Lead)` : displayName(p),
    code: p.employee_code,
    departmentName: p.department_id ? deptName.get(p.department_id) ?? null : null,
  });
  // Function managers are staff; a department (e.g. Business) can also be headed by the Executive Lead.
  const candidates: HeadCandidate[] = active.filter((p) => p.rank !== "founder").map(toCandidate);
  const headCandidates: HeadCandidate[] = [...active.filter((p) => p.rank === "founder").map(toCandidate), ...candidates];
  const unassigned = all.filter((p) => !p.department_id && p.rank !== "founder");
  const pendingRequests = reqs.filter((r) => r.status === "pending");

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <LiveRefresh tables={["profiles", "portal_departments", "portal_department_functions", "portal_account_requests"]} />
      <AdminHeading
        eyebrow="Khusus Executive Lead"
        title="Departemen & akses"
        description="Buat departemen, pilih kepalanya (Anda sendiri memimpin Business) dan tentukan akses bisnis anggotanya. Departemen bisa dibagi menjadi beberapa fungsi, masing-masing dengan manager dan akses sendiri (mis. IT: Platform dan Software). Kepala departemen dan manager memimpin timnya (menyetujui perubahan profil dan rapat, reset password, nonaktifkan akun) dan mengajukan pegawai baru, yang baru dibuat setelah Anda setujui."
      />
      <StaffTabs active="/admin/departments" />

      {pendingRequests.length > 0 && (
        <Link
          href="/admin/approvals"
          className="card-float flex items-center gap-3 rounded-[24px] px-5 py-4 transition hover:ring-1 hover:ring-brand-300"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-50 text-brand-700">
            <IUserPlus className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold text-ink-900">{pendingRequests.length} pengajuan pegawai baru menunggu</span>
            <span className="block truncate text-sm text-silver-600">
              {pendingRequests
                .map((r) => `${r.full_name} (${[r.department?.name, r.function?.name].filter(Boolean).join(" · ") || "-"})`)
                .join(", ")}
            </span>
          </span>
          <IChevronRight className="h-5 w-5 text-silver-400" />
        </Link>
      )}

      <div className="space-y-4">
        {departments.map((d) => {
          const members = all.filter((p) => p.department_id === d.id);
          return (
            <section key={d.id} className="card-float overflow-hidden rounded-[24px]">
              <div className="flex flex-wrap items-start gap-4 px-6 py-5">
                <div className="min-w-0 flex-1 space-y-2">
                  <h2 className="text-lg font-bold text-ink-900">{d.name}</h2>
                  {d.description && <p className="text-sm text-silver-600">{d.description}</p>}
                  <p className="flex items-center gap-1.5 text-sm text-ink-800">
                    <ICrown className="h-4 w-4 text-brand-600" />
                    {d.headName ? (
                      <span>
                        Kepala: <span className="font-semibold">{d.headName}</span>
                      </span>
                    ) : d.functions.length > 0 ? (
                      <span>Dipimpin manager tiap fungsi</span>
                    ) : (
                      <span className="text-amber-700">Belum ada kepala departemen</span>
                    )}
                  </p>
                  <AccessChips permissions={d.permissions} />
                </div>
                <div className="flex -space-x-2">
                  {members.slice(0, 6).map((p) => (
                    <Avatar key={p.id} person={{ id: p.id, name: displayName(p), avatar: avatarUrl(p.avatar_path) }} size="sm" />
                  ))}
                </div>
              </div>
              <ul className="divide-y divide-silver-100 border-t border-silver-100">
                {members.length === 0 && <li className="px-6 py-3 text-sm text-silver-500">Belum ada anggota.</li>}
                {members.map((p) => (
                  <li key={p.id}>
                    <Link href={`/admin/users/${p.id}`} className="flex items-center gap-3 px-6 py-2.5 text-sm hover:bg-silver-50">
                      <span className="min-w-0 flex-1 truncate">
                        <span className="font-semibold text-ink-900">{displayName(p)}</span>
                        <span className="text-silver-600">
                          {" "}
                          · {[p.employee_code, p.position?.name].filter(Boolean).join(" · ")}
                          {p.function_id ? ` · ${fnName.get(p.function_id) ?? "Fungsi"}` : ""}
                          {p.id === d.headId ? " · Kepala" : ""}
                          {d.functions.some((f) => f.managerId === p.id) ? " · Manager" : ""}
                          {p.permissions_override ? " · akses khusus" : ""}
                          {!p.is_active ? " · nonaktif" : ""}
                        </span>
                      </span>
                      <IChevronRight className="h-4 w-4 text-silver-400" />
                    </Link>
                  </li>
                ))}
              </ul>
              {d.functions.length > 0 && (
                <div className="grid gap-3 border-t border-silver-100 bg-silver-50/60 px-6 py-4 md:grid-cols-2">
                  {d.functions.map((f) => {
                    const count = members.filter((p) => p.function_id === f.id).length;
                    return (
                      <div key={f.id} className="rounded-2xl bg-white p-4 ring-1 ring-silver-200">
                        <p className="font-semibold text-ink-900">Fungsi {f.name}</p>
                        <p className="text-sm text-ink-800">
                          {f.managerName ? (
                            <>
                              Manager: <span className="font-semibold">{f.managerName}</span>
                            </>
                          ) : (
                            <span className="text-amber-700">Belum ada manager</span>
                          )}
                          <span className="text-silver-500"> · {count} anggota</span>
                        </p>
                        {f.description && <p className="mt-1 text-xs text-silver-600">{f.description}</p>}
                        <span className="mt-2 block">
                          <AccessChips permissions={f.permissions} />
                        </span>
                        <details className="group/fn mt-3">
                          <summary className="cursor-pointer list-none text-sm font-semibold text-ink-900 hover:underline">
                            Ubah fungsi, manager & akses
                          </summary>
                          <div className="mt-4 space-y-4">
                            <FunctionForm
                              departmentId={d.id}
                              departmentName={d.name}
                              fn={{ id: f.id, name: f.name, description: f.description, permissions: f.permissions, managerId: f.managerId }}
                              candidates={candidates}
                            />
                            <DeleteFunctionButton id={f.id} name={f.name} members={count} />
                          </div>
                        </details>
                      </div>
                    );
                  })}
                </div>
              )}
              <details className="group border-t border-silver-100">
                <summary className="flex cursor-pointer list-none items-center justify-between px-6 py-3 text-sm font-semibold text-ink-900 hover:bg-silver-50">
                  Tambah fungsi di {d.name}
                  <IChevronRight className="h-4 w-4 text-silver-400 transition group-open:rotate-90" />
                </summary>
                <div className="px-6 pb-6">
                  <FunctionForm departmentId={d.id} departmentName={d.name} candidates={candidates} />
                </div>
              </details>
              <details className="group border-t border-silver-100">
                <summary className="flex cursor-pointer list-none items-center justify-between px-6 py-3 text-sm font-semibold text-ink-900 hover:bg-silver-50">
                  Ubah departemen, kepala & akses
                  <IChevronRight className="h-4 w-4 text-silver-400 transition group-open:rotate-90" />
                </summary>
                <div className="space-y-4 px-6 pb-6">
                  <DepartmentForm
                    department={{ id: d.id, name: d.name, description: d.description, permissions: d.permissions, headId: d.headId }}
                    candidates={headCandidates}
                  />
                  <DeleteDepartmentButton id={d.id} name={d.name} members={members.length} />
                </div>
              </details>
            </section>
          );
        })}
      </div>

      {unassigned.length > 0 && (
        <Panel
          title={`Tanpa departemen (${unassigned.length})`}
          description="Masukkan ke departemen lewat halaman akunnya (Departemen & akses) atau jadikan kepala departemen di atas."
        >
          <ul className="flex flex-wrap gap-2">
            {unassigned.map((p) => (
              <li key={p.id}>
                <Link href={`/admin/users/${p.id}`} className="inline-flex rounded-full bg-silver-100 px-3 py-1 text-sm font-medium text-ink-800 hover:bg-silver-200">
                  {displayName(p)}
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel title="Departemen baru" description="Kepala departemen otomatis pindah ke departemen ini.">
        <DepartmentForm candidates={headCandidates} />
      </Panel>

      {reqs.some((r) => r.status !== "pending") && (
        <Panel title="Riwayat pengajuan pegawai">
          <ul className="divide-y divide-silver-100">
            {reqs
              .filter((r) => r.status !== "pending")
              .map((r) => {
                const s = REQUEST_STATUS[r.status as keyof typeof REQUEST_STATUS] ?? REQUEST_STATUS.cancelled;
                return (
                  <li key={r.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.className}`}>{s.label}</span>
                    <span className="min-w-0 flex-1">
                      <span className="font-semibold text-ink-900">{r.full_name}</span>
                      <span className="text-silver-600">
                        {" "}
                        · {r.position_name} · {r.department?.name ?? "-"}
                        {r.function?.name ? ` · ${r.function.name}` : ""} · diajukan {r.requester?.full_name || r.requester?.email || "-"}
                      </span>
                    </span>
                    <span className="text-xs text-silver-500">{formatDate(r.reviewed_at ?? r.created_at, {}, tz)}</span>
                    {r.profile_id && (
                      <Link href={`/admin/users/${r.profile_id}`} className="text-xs font-semibold text-ink-900 hover:underline">
                        Akun
                      </Link>
                    )}
                  </li>
                );
              })}
          </ul>
        </Panel>
      )}
    </div>
  );
}
