import type { Metadata } from "next";
import { AdminHeading } from "@/components/admin/ui";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import Link from "next/link";
import { formatPhone } from "@/lib/intl-formats";
import { createClient } from "@/lib/supabase/server";
import { ReviewForm } from "./review-form";

export const metadata: Metadata = { title: "Pelanggan" };

const PROVIDERS: Record<string, string> = { google: "Google", facebook: "Facebook" };
const fmtDate = (d: string) => new Date(d).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });

export default async function CustomersPage({ searchParams }: PageProps<"/admin/customers">) {
  const profile = await requirePermission("customers.view");
  const { q: rawQ } = await searchParams;
  const q = typeof rawQ === "string" ? rawQ.trim().slice(0, 80) : "";
  // Strip characters that have meaning in PostgREST filter syntax.
  const term = q.replace(/[%_,()*\\:."']/g, " ").trim();
  const supabase = await createClient();
  let customerQuery = supabase
    .from("customers")
    .select("id, full_name, email, signup_email, signup_provider, email_verified_at, profile_completed_at, created_at, customer_phones(phone, is_primary)")
    .order("created_at", { ascending: false })
    .limit(200);
  if (term) {
    customerQuery = customerQuery.or(`full_name.ilike.%${term}%,email.ilike.%${term}%,signup_email.ilike.%${term}%,referral_code.ilike.%${term}%`);
  }

  const [{ data: changes }, { data: customers, error }] = await Promise.all([
    supabase.from("email_change_requests").select("*").eq("status", "pending").order("created_at"),
    customerQuery,
  ]);
  const ids = (changes ?? []).map((c) => c.customer_id);
  const { data: changeNames } = ids.length
    ? await supabase.from("customers").select("id, full_name").in("id", ids)
    : { data: [] as { id: string; full_name: string }[] };
  const nameOf = new Map((changeNames ?? []).map((c) => [c.id, c.full_name]));

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <AdminHeading
        eyebrow="Pelanggan"
        title="Akun pelanggan"
        description="Semua akun pembeli (daftar lewat Google / Facebook). Klik untuk melihat profil, riwayat pesanan, poin, saldo dan referral."
      />

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-ink-900">Pengajuan ganti email {changes && changes.length > 0 && `(${changes.length})`}</h2>
        {!changes || changes.length === 0 ? (
          <p className="rounded-xl border border-dashed border-silver-300 bg-white p-6 text-sm text-silver-600">Tidak ada pengajuan.</p>
        ) : (
          changes.map((c) => (
            <div key={c.id} className="card-float flex flex-wrap items-center gap-4 rounded-[22px] p-5 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-ink-900">{nameOf.get(c.customer_id) ?? "Pelanggan"}</p>
                <p className="mt-1 break-all text-silver-600">
                  {c.old_email ?? "-"} → <span className="font-semibold text-ink-900">{c.new_email}</span>
                </p>
                {c.reason && <p className="mt-1 text-silver-600">Alasan: {c.reason}</p>}
                <p className="mt-1 text-xs text-silver-500">Diajukan {fmtDate(c.created_at)}. Setelah disetujui, email baru perlu diverifikasi ulang.</p>
              </div>
              <ReviewForm id={c.id} canReview={can(profile, "customers.manage")} />
            </div>
          ))
        )}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-ink-900">Daftar pelanggan</h2>
          <form className="flex gap-2" action="/admin/customers">
            <input name="q" defaultValue={q} placeholder="Cari nama, email, kode referral" className="input w-64 py-2 text-sm" />
            <button type="submit" className="btn-secondary py-2 text-sm">
              Cari
            </button>
          </form>
        </div>
        {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">Gagal memuat data: {error.message}</p>}
        {customers && customers.length === 0 && (
          <p className="rounded-xl border border-dashed border-silver-300 bg-white p-6 text-sm text-silver-600">
            {q ? "Tidak ada yang cocok." : "Belum ada pelanggan."}
          </p>
        )}
        <div className="card-float divide-y divide-silver-100 overflow-hidden rounded-[22px]">
          {customers?.map((c) => {
            const primary = c.customer_phones.find((p) => p.is_primary);
            return (
              <Link
                key={c.id}
                href={`/admin/customers/${c.id}`}
                className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-4 text-sm transition hover:bg-silver-50"
              >
                <span className="min-w-0">
                  <span className="block font-semibold text-ink-900">{c.full_name || "Tanpa nama"}</span>
                  <span className="block truncate text-silver-600">
                    {c.email ?? c.signup_email ?? "-"}
                    {primary && ` · ${formatPhone(primary.phone)}`}
                  </span>
                </span>
                <span className="ml-auto flex flex-wrap items-center gap-2">
                  {!c.profile_completed_at && (
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">Profil belum lengkap</span>
                  )}
                  {c.profile_completed_at && !c.email_verified_at && (
                    <span className="rounded-full bg-silver-100 px-2 py-0.5 text-xs font-semibold text-silver-600">Email belum verifikasi</span>
                  )}
                  {c.signup_provider && <span className="text-xs text-silver-500">{PROVIDERS[c.signup_provider] ?? c.signup_provider}</span>}
                  <span className="text-xs text-silver-500">{fmtDate(c.created_at)}</span>
                  <span aria-hidden className="text-silver-400">→</span>
                </span>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
