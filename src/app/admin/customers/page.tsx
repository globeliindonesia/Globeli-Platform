import type { Metadata } from "next";
import { AdminHeading } from "@/components/admin/ui";
import { requireStaff } from "@/lib/auth";
import { formatAddress, formatPhone } from "@/lib/intl-formats";
import { createClient } from "@/lib/supabase/server";
import { ReviewForm } from "./review-form";

export const metadata: Metadata = { title: "Pelanggan" };

const fmtDate = (d: string) => new Date(d).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });

export default async function CustomersPage() {
  const profile = await requireStaff();
  const supabase = await createClient();

  const [{ data: changes }, { data: customers, error }] = await Promise.all([
    supabase.from("email_change_requests").select("*").eq("status", "pending").order("created_at"),
    supabase
      .from("customers")
      .select("*, customer_phones(*), customer_addresses(*)")
      .not("profile_completed_at", "is", null)
      .order("created_at", { ascending: false })
      .limit(200),
  ]);
  const nameOf = new Map((customers ?? []).map((c) => [c.id, c.full_name]));

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <AdminHeading
        eyebrow="Pelanggan"
        title="Akun pelanggan"
        description="Pelanggan yang sudah melengkapi profil. Email hanya bisa diganti lewat persetujuan admin di sini."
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
              <ReviewForm id={c.id} canReview={profile.role === "admin"} />
            </div>
          ))
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-ink-900">Daftar pelanggan</h2>
        {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">Gagal memuat data: {error.message}</p>}
        {customers && customers.length === 0 && (
          <p className="rounded-xl border border-dashed border-silver-300 bg-white p-6 text-sm text-silver-600">Belum ada pelanggan.</p>
        )}
        {customers?.map((c) => (
          <details key={c.id} className="card-float rounded-[22px]">
            <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 p-5 [&::-webkit-details-marker]:hidden">
              <span className="font-semibold text-ink-900">{c.full_name}</span>
              <span className="text-sm text-silver-600">{c.email}</span>
              {c.email_verified_at ? (
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">Email terverifikasi</span>
              ) : (
                <span className="rounded-full bg-silver-100 px-2 py-0.5 text-xs font-semibold text-silver-600">Email belum verifikasi</span>
              )}
              <span className="ml-auto text-xs text-silver-500">Bergabung {fmtDate(c.created_at)}</span>
            </summary>
            <div className="grid gap-5 border-t border-silver-200 p-5 text-sm md:grid-cols-2">
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-silver-500">Nomor HP</p>
                <ul className="space-y-1">
                  {c.customer_phones.map((p) => (
                    <li key={p.id}>
                      {formatPhone(p.phone)}
                      {p.is_primary && <span className="ml-2 text-xs font-semibold text-ink-900">Utama</span>}
                      <span className={`ml-2 text-xs ${p.verified_at ? "text-emerald-700" : "text-silver-500"}`}>
                        {p.verified_at ? "terverifikasi" : "belum verifikasi"}
                      </span>
                    </li>
                  ))}
                </ul>
                {(c.birth_place || c.birth_date) && (
                  <p className="mt-4 text-silver-600">
                    TTL: {c.birth_place}
                    {c.birth_date ? `, ${fmtDate(c.birth_date)}` : ""}
                  </p>
                )}
              </div>
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-silver-500">Alamat</p>
                <ul className="space-y-2">
                  {c.customer_addresses.map((a) => (
                    <li key={a.id}>
                      <span className="font-semibold text-ink-900">{a.label}</span>
                      {a.is_default && <span className="ml-2 text-xs text-silver-500">utama</span>}
                      <br />
                      <span className="text-silver-600">
                        {a.recipient_name}, {formatAddress(a.country_code, a)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </details>
        ))}
      </section>
    </div>
  );
}
