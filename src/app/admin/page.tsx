import Link from "next/link";
import type { CSSProperties } from "react";
import { requireStaff } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { NAV_ITEMS } from "@/components/admin/nav";
import { AdminHeading } from "@/components/admin/ui";
import { Tilt } from "@/components/motion";
import { IconArrowRight } from "@/components/site/icons";

const delay = (ms: number) => ({ "--reveal-delay": `${ms}ms` }) as CSSProperties;

export default async function AdminDashboard({ searchParams }: PageProps<"/admin">) {
  const profile = await requireStaff();
  const { error } = await searchParams;

  const supabase = await createClient();
  const canRequests = can(profile, "requests");
  const canInbox = can(profile, "inbox");
  const canCustomers = can(profile, "customers.view");
  const canLoyalty = can(profile, "loyalty");
  const count = async (enabled: boolean, query: () => PromiseLike<{ count: number | null }>) =>
    enabled ? ((await query()).count ?? 0) : null;
  const [newRequests, openRequests, customerCount, newInquiries, awaitingPayment, redemptions, withdrawals] = await Promise.all([
    count(canRequests, () => supabase.from("shopping_requests").select("id", { count: "exact", head: true }).eq("status", "new")),
    count(canRequests, () =>
      supabase.from("shopping_requests").select("id", { count: "exact", head: true }).not("status", "in", "(completed,cancelled,rejected)"),
    ),
    count(canCustomers, () => supabase.from("customers").select("id", { count: "exact", head: true })),
    count(canInbox, () => supabase.from("inquiries").select("id", { count: "exact", head: true }).eq("status", "new")),
    count(canRequests, () => supabase.from("shopping_requests").select("id", { count: "exact", head: true }).eq("status", "accepted")),
    count(canLoyalty, () => supabase.from("reward_redemptions").select("id", { count: "exact", head: true }).eq("status", "pending")),
    count(canLoyalty, () => supabase.from("withdrawal_requests").select("id", { count: "exact", head: true }).eq("status", "pending")),
  ]);
  const todo = [
    { href: "/admin/requests?status=accepted", label: "pesanan menunggu pembayaran", count: awaitingPayment ?? 0 },
    { href: "/admin/loyalty/redemptions", label: "penukaran poin", count: redemptions ?? 0 },
    { href: "/admin/loyalty/withdrawals", label: "pencairan saldo", count: withdrawals ?? 0 },
  ].filter((t) => t.count > 0);
  const stats = [
    { label: "Sedang diproses", value: openRequests, hint: "Belum selesai, batal, atau ditolak" },
    { label: "Pertanyaan baru", value: newInquiries, hint: "Belum dibalas, di Pesan masuk" },
    { label: "Akun pelanggan", value: customerCount, hint: "Masuk lewat Google / Facebook" },
  ].filter((s): s is { label: string; value: number; hint: string } => s.value !== null);

  const modules = NAV_ITEMS.filter((item) => item.href !== "/admin" && can(profile, item.permission));
  const firstName = (profile.full_name || profile.email || "").split(/[ @]/)[0];

  return (
    <div className="mx-auto max-w-6xl space-y-10">
      {(error === "forbidden" || error === "owner-only") && (
        <p className="rounded-2xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-700">
          {error === "owner-only"
            ? "Halaman itu khusus akun master."
            : "Role Anda belum punya izin untuk halaman itu. Minta akun master menambahkan izinnya."}
        </p>
      )}

      <AdminHeading
        eyebrow="Dashboard"
        title={
          <>
            Halo, <span className="text-gradient-brand">{firstName}</span>.
          </>
        }
        description={profile.isOwner ? "Akun master: semua menu, termasuk Staf & akses." : `Role: ${profile.roleName}. Menu mengikuti izin role Anda.`}
      />

      {todo.length > 0 && (
        <div data-reveal className="flex flex-wrap items-center gap-2 rounded-2xl border border-silver-200 bg-white px-4 py-3 text-sm">
          <span className="font-semibold text-ink-900">Perlu tindakan:</span>
          {todo.map((t) => (
            <Link key={t.href} href={t.href} className="rounded-full bg-brand-50 px-3 py-1 font-semibold text-brand-700 ring-1 ring-brand-200 hover:bg-brand-100">
              {t.count} {t.label}
            </Link>
          ))}
        </div>
      )}

      {(canRequests || stats.length > 0) && (
        <section className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {newRequests !== null && (
            <div data-reveal="tilt">
              <Tilt max={6} className="h-full rounded-[26px]">
                <Link
                  href="/admin/requests?status=new"
                  className="bg-brand-gradient group relative block h-full overflow-hidden rounded-[26px] p-6 text-white shadow-[0_40px_70px_-40px_rgba(240,90,0,0.85)]"
                >
                  <span aria-hidden className="font-display absolute -bottom-6 -right-2 select-none text-[7rem] font-bold leading-none text-transparent [-webkit-text-stroke:1.5px_rgba(255,255,255,0.3)]">
                    {newRequests ?? 0}
                  </span>
                  <p className="lift-sm text-[11px] font-semibold uppercase tracking-[0.3em] text-white/85">Permintaan baru</p>
                  <p className="font-display lift-md mt-3 text-5xl font-bold">{newRequests ?? 0}</p>
                  <p className="lift-sm mt-6 inline-flex items-center gap-2 text-sm font-semibold transition-all group-hover:gap-3">
                    Tinjau sekarang <IconArrowRight className="h-4 w-4" />
                  </p>
                </Link>
              </Tilt>
            </div>
          )}
          {stats.map((s, i) => (
            <Stat key={s.label} label={s.label} value={String(s.value)} hint={s.hint} style={delay((i + 1) * 100)} />
          ))}
        </section>
      )}

      <section className="space-y-4">
        <p data-reveal className="text-[11px] font-semibold uppercase tracking-[0.3em] text-silver-500">Modul</p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {modules.map((m, i) => (
            <div key={m.href} data-reveal style={delay(i * 70)}>
              <Tilt max={6} className="h-full rounded-[22px]">
                <Link href={m.href} className="card-float group block h-full rounded-[22px] p-5">
                  <div className="flex items-center justify-between">
                    <span
                      aria-hidden
                      className="lift-md flex h-10 w-10 items-center justify-center rounded-2xl bg-silver-100 text-lg text-ink-800 ring-1 ring-silver-200 transition group-hover:bg-ink-900 group-hover:text-white"
                    >
                      {m.icon}
                    </span>
                    {!m.ready && (
                      <span className="rounded-full bg-silver-100 px-2.5 py-0.5 text-xs font-medium text-silver-500">Segera hadir</span>
                    )}
                  </div>
                  <p className="lift-sm mt-4 font-bold text-ink-900 transition group-hover:text-brand-600">{m.label}</p>
                  <p className="mt-1 text-sm text-silver-600">{m.description}</p>
                </Link>
              </Tilt>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function Stat({ label, value, hint, style }: { label: string; value: string; hint: string; style?: CSSProperties }) {
  return (
    <div data-reveal="tilt" style={style}>
      <Tilt max={6} className="h-full rounded-[26px]">
        <div className="card-float h-full rounded-[26px] p-6">
          <p className="lift-sm text-[11px] font-semibold uppercase tracking-[0.3em] text-silver-500">{label}</p>
          <p className="font-display lift-md mt-3 text-5xl font-bold text-ink-900">{value}</p>
          <p className="mt-6 text-sm text-silver-600">{hint}</p>
        </div>
      </Tilt>
    </div>
  );
}
