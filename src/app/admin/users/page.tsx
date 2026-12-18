import type { Metadata } from "next";
import Link from "next/link";
import { AdminHeading } from "@/components/admin/ui";
import { Avatar } from "@/components/portal/avatar";
import { ICrown, IKey, ILock, IPlus, ISearch } from "@/components/portal/icons";
import { emailMatchesDomain, getStaffEmailDomain, requireOwner } from "@/lib/auth";
import { getDepartments } from "@/lib/portal/departments";
import { avatarUrl, displayName, RANK_LABELS, timeAgo } from "@/lib/portal/shared";
import { createClient } from "@/lib/supabase/server";
import { EmailDomainForm } from "./forms";
import { StaffTabs } from "./tabs";
import { getViewerTimeZone } from "@/lib/portal/viewer-time";
import { LiveRefresh } from "@/components/portal/live-refresh";

export const metadata: Metadata = { title: "Akun & akses" };

const FILTERS = [
  { key: "", label: "Semua" },
  { key: "aktif", label: "Aktif" },
  { key: "nonaktif", label: "Nonaktif" },
  { key: "password", label: "Password awal" },
] as const;

export default async function AccountsPage({ searchParams }: PageProps<"/admin/users">) {
  const me = await requireOwner();
  const tz = await getViewerTimeZone();
  const sp = await searchParams;
  const q = (typeof sp.q === "string" ? sp.q : "").trim().toLowerCase();
  const filter = typeof sp.f === "string" ? sp.f : "";
  const deleted = sp.dihapus === "1";

  const supabase = await createClient();
  const [{ data: rows, error }, { data: status }, departments, domain] = await Promise.all([
    supabase
      .from("profiles")
      .select(
        "id, email, full_name, employee_code, avatar_path, rank, is_active, department_id, function_id, permissions_override, password_source, last_seen_at, created_at, position:positions(name, sort_order)",
      ),
    supabase.rpc("portal_account_status"),
    getDepartments(supabase),
    getStaffEmailDomain(),
  ]);
  const statusById = new Map((status ?? []).map((s) => [s.id, s]));
  const deptById = new Map(departments.map((d) => [d.id, d]));
  const fnById = new Map(departments.flatMap((d) => d.functions).map((f) => [f.id, f]));
  const rankOrder = { founder: 0, cofounder: 1, staff: 1 } as const;

  const all = (rows ?? [])
    .map((r) => ({ ...r, name: displayName(r), st: statusById.get(r.id) }))
    .sort(
      (a, b) =>
        rankOrder[a.rank] - rankOrder[b.rank] ||
        Number(b.is_active) - Number(a.is_active) ||
        (a.position?.sort_order ?? 9999) - (b.position?.sort_order ?? 9999) ||
        a.name.localeCompare(b.name, "id"),
    );
  const counts = {
    total: all.length,
    active: all.filter((a) => a.is_active).length,
    inactive: all.filter((a) => !a.is_active).length,
    assigned: all.filter((a) => a.st?.has_assigned_password).length,
  };
  const list = all.filter((a) => {
    if (filter === "aktif" && !a.is_active) return false;
    if (filter === "nonaktif" && a.is_active) return false;
    if (filter === "password" && !a.st?.has_assigned_password) return false;
    if (!q) return true;
    const dept = a.department_id ? deptById.get(a.department_id)?.name : null;
    const fn = a.function_id ? fnById.get(a.function_id)?.name : null;
    return [a.name, a.email, a.employee_code, a.position?.name, dept, fn].some((v) => v?.toLowerCase().includes(q));
  });
  const now = new Date().getTime(); // server component: rendered once per request

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <LiveRefresh tables={["profiles"]} />
      <AdminHeading
        eyebrow="Khusus Managing Director"
        title="Akun & akses"
        description="Buat akun pegawai, atur jabatan, departemen dan login. Menu kerja mengikuti departemen. Akun pembeli di website terpisah dan ada di menu Pelanggan."
        actions={
          <Link href="/admin/users/new" className="btn-accent">
            <IPlus className="h-4 w-4" />
            Tambah akun
          </Link>
        }
      />
      <StaffTabs active="/admin/users" />

      {deleted && (
        <p className="rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 ring-1 ring-emerald-100">
          Akun sudah dihapus.
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {(
          [
            ["Total akun", counts.total, ""],
            ["Aktif", counts.active, "aktif"],
            ["Nonaktif", counts.inactive, "nonaktif"],
            ["Belum ganti password", counts.assigned, "password"],
          ] as const
        ).map(([label, value, key]) => (
          <Link
            key={label}
            href={key ? `/admin/users?f=${key}` : "/admin/users"}
            className={`card-float rounded-[22px] p-4 transition hover:-translate-y-0.5 ${filter === key ? "ring-2 ring-ink-900" : ""}`}
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-silver-500">{label}</p>
            <p className="mt-1 font-display text-3xl font-bold text-ink-900">{value}</p>
          </Link>
        ))}
      </div>

      <section className="card-float overflow-hidden rounded-[24px]">
        <form className="flex flex-wrap items-center gap-3 border-b border-silver-100 p-4" action="/admin/users">
          {filter && <input type="hidden" name="f" value={filter} />}
          <div className="relative min-w-[220px] flex-1">
            <ISearch className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-silver-500" />
            <input
              name="q"
              defaultValue={q}
              className="input pl-10"
              placeholder="Cari nama, ID pegawai, email, jabatan atau departemen"
            />
          </div>
          <div className="flex flex-wrap gap-1">
            {FILTERS.map((f) => (
              <Link
                key={f.key}
                href={`/admin/users?${new URLSearchParams({ ...(q ? { q } : {}), ...(f.key ? { f: f.key } : {}) })}`}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  filter === f.key ? "bg-ink-900 text-white" : "text-ink-800 hover:bg-silver-100"
                }`}
              >
                {f.label}
              </Link>
            ))}
          </div>
        </form>

        {error && <p className="m-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">Gagal memuat akun.</p>}
        {list.length === 0 && !error && <p className="p-10 text-center text-sm text-silver-600">Tidak ada akun yang cocok.</p>}

        <ul className="divide-y divide-silver-100">
          {list.map((a) => {
            const dept = a.department_id ? deptById.get(a.department_id) : null;
            const access =
              a.rank === "founder"
                ? { label: "Semua akses", tone: "brand" }
                : dept
                  ? {
                      label: `${dept.name}${fnById.get(a.function_id ?? "") ? ` · ${fnById.get(a.function_id ?? "")!.name}` : ""}${dept.headId === a.id ? " · Kepala" : ""}${fnById.get(a.function_id ?? "")?.managerId === a.id ? " · Manager" : ""}${a.permissions_override ? " · akses khusus" : ""}`,
                      tone: "ink",
                    }
                  : a.permissions_override
                    ? { label: `Akses khusus · ${a.permissions_override.length} izin`, tone: "ink" }
                    : { label: "Tanpa departemen", tone: "muted" };
            const outside = a.rank !== "founder" && a.is_active && !emailMatchesDomain(a.email, domain);
            const lastSignIn = a.st?.last_sign_in_at;
            return (
              <li key={a.id}>
                <Link
                  href={`/admin/users/${a.id}`}
                  className={`grid gap-3 px-4 py-4 transition hover:bg-silver-50 sm:px-5 md:grid-cols-[minmax(0,2.2fr)_minmax(0,1.6fr)_minmax(0,1.3fr)_auto] md:items-center ${
                    a.is_active ? "" : "opacity-60"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <Avatar person={{ id: a.id, name: a.name, avatar: avatarUrl(a.avatar_path), lastSeen: a.last_seen_at }} showOnline />
                    <span className="min-w-0 leading-tight">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate font-semibold text-ink-900">{a.name}</span>
                        {a.rank === "founder" && <ICrown className="h-4 w-4 shrink-0 text-brand-600" />}
                        {a.id === me.id && (
                          <span className="rounded-full bg-brand-50 px-1.5 py-0.5 text-[10px] font-bold text-brand-700">Anda</span>
                        )}
                      </span>
                      <span className="block truncate text-xs text-silver-500">{a.position?.name ?? RANK_LABELS[a.rank]}</span>
                    </span>
                  </span>
                  <span className="min-w-0 text-sm leading-tight">
                    <span className="block truncate font-mono text-ink-800">
                      {a.employee_code ?? "-"}
                    </span>
                    <span className="block truncate text-xs text-silver-500">{a.email}</span>
                  </span>
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        access.tone === "brand"
                          ? "bg-brand-gradient text-ink-900"
                          : access.tone === "ink"
                            ? "bg-silver-100 text-ink-800"
                            : "bg-amber-50 text-amber-800"
                      }`}
                    >
                      {access.label}
                    </span>
                    {!a.is_active && (
                      <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700">Nonaktif</span>
                    )}
                    {outside && (
                      <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700">Di luar domain</span>
                    )}
                  </span>
                  <span className="flex items-center gap-3 text-xs text-silver-500 md:justify-end">
                    <span title={a.st?.has_assigned_password ? "Masih password awal" : "Password diganti pegawai"}>
                      {a.st?.has_assigned_password ? (
                        <IKey className="h-4 w-4 text-brand-600" />
                      ) : (
                        <ILock className="h-4 w-4" />
                      )}
                    </span>
                    <span className="whitespace-nowrap">{lastSignIn ? `Masuk ${timeAgo(lastSignIn, now, tz)}` : "Belum pernah masuk"}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="card-float rounded-[24px] p-6">
        <p className="mb-1 text-xs font-semibold uppercase tracking-[0.2em] text-silver-500">Email perusahaan</p>
        <p className="mb-4 text-sm text-silver-600">
          Jika diisi, hanya pegawai dengan email di domain ini yang bisa masuk. Isi setelah email perusahaan aktif.
        </p>
        <EmailDomainForm domain={domain} />
      </section>
    </div>
  );
}
