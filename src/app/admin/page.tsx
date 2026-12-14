import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { NAV_ITEMS } from "@/components/admin/nav";

export default async function AdminDashboard({ searchParams }: PageProps<"/admin">) {
  const profile = await requireStaff();
  const { error } = await searchParams;

  const supabase = await createClient();
  const { count: newRequests } = await supabase
    .from("shopping_requests")
    .select("id", { count: "exact", head: true })
    .eq("status", "new");

  let userCount: number | null = null;
  if (profile.role === "admin") {
    const { count } = await supabase
      .from("profiles")
      .select("id", { count: "exact", head: true });
    userCount = count ?? 0;
  }

  const modules = NAV_ITEMS.filter(
    (item) => item.href !== "/admin" && item.roles.includes(profile.role),
  );

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      {error === "admin-only" && (
        <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Halaman itu hanya untuk admin.
        </p>
      )}

      <div>
        <h1 className="text-2xl font-semibold text-slate-900">
          Halo, {profile.full_name || profile.email}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Kelola b&apos;OrderLink dari sini: permintaan titip beli, katalog, dan pengguna.
        </p>
      </div>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link href="/admin/requests?status=new" className="rounded-xl border border-brand-200 bg-brand-50 p-5 transition hover:border-brand-300">
          <p className="text-sm text-brand-700">Permintaan baru</p>
          <p className="mt-1 text-2xl font-semibold text-ink-900">{newRequests ?? 0}</p>
        </Link>
        <Stat label="Role kamu" value={profile.role} />
        {userCount !== null && <Stat label="Pengguna CMS" value={String(userCount)} />}
        <Stat
          label="Modul aktif"
          value={`${modules.filter((m) => m.ready).length} / ${modules.length}`}
        />
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">
          Modul
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {modules.map((m) => (
            <Link
              key={m.href}
              href={m.href}
              className="group rounded-xl border border-slate-200 bg-white p-5 transition hover:border-brand-300 hover:shadow-sm"
            >
              <div className="flex items-center justify-between">
                <span className="text-lg" aria-hidden>
                  {m.icon}
                </span>
                {!m.ready && (
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-500">
                    Segera hadir
                  </span>
                )}
              </div>
              <p className="mt-3 font-medium text-slate-900 group-hover:text-brand-700">
                {m.label}
              </p>
              <p className="mt-1 text-sm text-slate-500">{m.description}</p>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold capitalize text-slate-900">{value}</p>
    </div>
  );
}
