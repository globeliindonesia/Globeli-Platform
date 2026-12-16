import type { Metadata } from "next";
import Link from "next/link";
import { AdminHeading } from "@/components/admin/ui";
import { requirePermission } from "@/lib/auth";
import { formatPhone } from "@/lib/intl-formats";
import { REDEMPTION_STATUS } from "@/lib/loyalty-labels";
import { formatNumber } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { ReviewForm } from "../forms";
import { LoyaltyTabs, pendingCounts } from "../tabs";

export const metadata: Metadata = { title: "Penukaran poin" };

const FILTERS = [
  { value: "pending", label: "Perlu diproses" },
  { value: "done", label: "Riwayat" },
] as const;

const fmt = (d: string) => new Date(d).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });

export default async function RedemptionsPage({ searchParams }: PageProps<"/admin/loyalty/redemptions">) {
  await requirePermission("loyalty");
  const { status } = await searchParams;
  const filter = status === "done" ? "done" : "pending";
  const supabase = await createClient();
  let query = supabase
    .from("reward_redemptions")
    .select("*, customers(id, full_name, email)")
    .order("created_at", { ascending: filter === "pending" })
    .limit(200);
  query = filter === "pending" ? query.eq("status", "pending") : query.neq("status", "pending");
  const [counts, { data: rows, error }] = await Promise.all([pendingCounts(supabase), query]);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <AdminHeading
        eyebrow="Loyalty"
        title="Penukaran poin"
        description="Kirim hadiahnya (voucher, pulsa, paket data), lalu tandai terkirim. Pelanggan menerima email beserta catatan Anda."
      />
      <LoyaltyTabs active="/admin/loyalty/redemptions" counts={counts} />
      <div className="flex gap-2 text-sm">
        {FILTERS.map((f) => (
          <Link
            key={f.value}
            href={`/admin/loyalty/redemptions${f.value === "done" ? "?status=done" : ""}`}
            className={`rounded-full px-3 py-1.5 font-semibold ${filter === f.value ? "bg-silver-200 text-ink-900" : "text-silver-600 hover:text-ink-900"}`}
          >
            {f.label}
          </Link>
        ))}
      </div>
      {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">Gagal memuat: {error.message}</p>}
      {rows?.length === 0 && (
        <p className="rounded-xl border border-dashed border-silver-300 bg-white p-6 text-sm text-silver-600">
          {filter === "pending" ? "Tidak ada penukaran yang menunggu." : "Belum ada riwayat."}
        </p>
      )}
      <div className="space-y-3">
        {rows?.map((r) => {
          const st = REDEMPTION_STATUS[r.status];
          return (
            <div key={r.id} className="card-float grid gap-4 rounded-[22px] p-5 text-sm md:grid-cols-[1fr_minmax(0,360px)]">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-ink-900">{r.reward_title}</span>
                  <span className="text-brand-700">{formatNumber(r.points)} poin</span>
                  {st && <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${st.style}`}>{st.label}</span>}
                </div>
                {r.customers && (
                  <p className="mt-1 text-silver-600">
                    <Link href={`/admin/customers/${r.customers.id}`} className="font-medium text-ink-900 underline">
                      {r.customers.full_name}
                    </Link>{" "}
                    · {r.customers.email}
                  </p>
                )}
                {r.target_phone && (
                  <p className="mt-2">
                    Nomor tujuan: <span className="font-mono font-semibold text-ink-900">{formatPhone(r.target_phone)}</span>
                  </p>
                )}
                <p className="mt-2 text-xs text-silver-500">Diajukan {fmt(r.created_at)}</p>
                {r.staff_note && <p className="mt-2 whitespace-pre-line text-silver-700">Catatan: {r.staff_note}</p>}
                {r.reviewed_at && <p className="mt-1 text-xs text-silver-500">Diproses {fmt(r.reviewed_at)}</p>}
              </div>
              {r.status === "pending" && <ReviewForm id={r.id} kind="redemption" />}
            </div>
          );
        })}
      </div>
    </div>
  );
}
