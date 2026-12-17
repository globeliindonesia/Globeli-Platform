import type { Metadata } from "next";
import { AdminHeading } from "@/components/admin/ui";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import Link from "next/link";
import { formatPhone } from "@/lib/intl-formats";
import { createClient } from "@/lib/supabase/server";
import { ReviewForm } from "./review-form";
import { getViewerTimeZone } from "@/lib/portal/viewer-time";

export const metadata: Metadata = { title: "Pelanggan" };

const PROVIDERS: Record<string, string> = { google: "Google", facebook: "Facebook", email: "Email / HP" };
const fmtDate = (d: string, tz: string) =>
  new Date(d).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: /^\d{4}-\d{2}-\d{2}$/.test(d) ? "UTC" : tz });

export default async function CustomersPage({ searchParams }: PageProps<"/admin/customers">) {
  const profile = await requirePermission("customers.view");
  const tz = await getViewerTimeZone();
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

  const [{ data: emailChanges }, { data: phoneChanges }, { data: customers, error }] = await Promise.all([
    supabase.from("email_change_requests").select("*").eq("status", "pending").order("created_at"),
    supabase.from("phone_change_requests").select("*").eq("status", "pending").order("created_at"),
    customerQuery,
  ]);
  const ids = [...(emailChanges ?? []), ...(phoneChanges ?? [])].map((c) => c.customer_id);
  const { data: changeNames } = ids.length
    ? await supabase.from("customers").select("id, full_name").in("id", ids)
    : { data: [] as { id: string; full_name: string }[] };
  const nameOf = new Map((changeNames ?? []).map((c) => [c.id, c.full_name]));
  const pendingTotal = (emailChanges?.length ?? 0) + (phoneChanges?.length ?? 0);
  const canReview = can(profile, "customers.manage");

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <AdminHeading
        eyebrow="Pelanggan"
        title="Akun pelanggan"
        description="Semua akun pembeli (daftar dengan email / nomor HP, Google, atau Facebook). Klik untuk melihat profil, riwayat pesanan, poin, saldo dan referral."
      />

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-bold text-ink-900">
            Pengajuan ganti email & nomor HP {pendingTotal > 0 && `(${pendingTotal})`}
          </h2>
          <p className="mt-1 text-sm text-silver-600">
            Email / nomor baru sudah diverifikasi pelanggan dengan kode OTP. Ganti nomor lewat admin hanya untuk akun yang
            punya satu nomor HP.
          </p>
        </div>
        {pendingTotal === 0 ? (
          <p className="rounded-xl border border-dashed border-silver-300 bg-white p-6 text-sm text-silver-600">Tidak ada pengajuan.</p>
        ) : (
          <>
            {(emailChanges ?? []).map((c) => (
              <ChangeCard
                tz={tz}
                key={c.id}
                label="Email"
                name={nameOf.get(c.customer_id)}
                customerId={c.customer_id}
                from={c.old_email ?? "-"}
                to={c.new_email}
                reason={c.reason}
                createdAt={c.created_at}
                verified={Boolean(c.verified_at)}
              >
                <ReviewForm id={c.id} kind="email" canReview={canReview} />
              </ChangeCard>
            ))}
            {(phoneChanges ?? []).map((c) => (
              <ChangeCard
                tz={tz}
                key={c.id}
                label="Nomor HP"
                name={nameOf.get(c.customer_id)}
                customerId={c.customer_id}
                from={formatPhone(c.old_phone)}
                to={formatPhone(c.new_phone)}
                reason={c.reason}
                createdAt={c.created_at}
                verified={Boolean(c.verified_at)}
              >
                <ReviewForm id={c.id} kind="phone" canReview={canReview} />
              </ChangeCard>
            ))}
          </>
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
                  <span className="text-xs text-silver-500">{fmtDate(c.created_at, tz)}</span>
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

function ChangeCard({
  label,
  name,
  customerId,
  from,
  to,
  reason,
  createdAt,
  verified,
  tz,
  children,
}: {
  label: string;
  name: string | null | undefined;
  customerId: string;
  from: string;
  to: string;
  reason: string | null;
  createdAt: string;
  verified: boolean;
  tz: string;
  children: React.ReactNode;
}) {
  return (
    <div className="card-float flex flex-wrap items-center gap-4 rounded-[22px] p-5 text-sm">
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-ink-900 px-2.5 py-0.5 text-[11px] font-bold text-white">{label}</span>
          <Link href={`/admin/customers/${customerId}`} className="font-semibold text-ink-900 hover:text-brand-700">
            {name || "Pelanggan"}
          </Link>
          {verified ? (
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">OTP terverifikasi</span>
          ) : (
            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700">Belum verifikasi OTP</span>
          )}
        </p>
        <p className="mt-1.5 break-all text-silver-600">
          {from} → <span className="font-semibold text-ink-900">{to}</span>
        </p>
        {reason && <p className="mt-1 text-silver-600">Alasan: {reason}</p>}
        <p className="mt-1 text-xs text-silver-500">Diajukan {fmtDate(createdAt, tz)}</p>
      </div>
      {children}
    </div>
  );
}
