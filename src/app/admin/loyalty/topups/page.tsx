import type { Metadata } from "next";
import Link from "next/link";
import { AdminHeading } from "@/components/admin/ui";
import { requirePermission } from "@/lib/auth";
import { TOPUP_STATUS } from "@/lib/loyalty-labels";
import { formatIDR } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { TopupReviewForm } from "../forms";
import { LoyaltyTabs, pendingCounts } from "../tabs";
import { getViewerTimeZone } from "@/lib/portal/viewer-time";

export const metadata: Metadata = { title: "Top up saldo" };

const fmt = (d: string, tz: string) => new Date(d).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: tz });

/** Queue of saldo top-ups by manual transfer: match the code in the bank statement, then confirm. */
export default async function TopupsPage({ searchParams }: PageProps<"/admin/loyalty/topups">) {
  await requirePermission("loyalty");
  const tz = await getViewerTimeZone();
  const { status } = await searchParams;
  const filter = status === "done" ? "done" : "pending";
  const supabase = await createClient();
  let query = supabase
    .from("wallet_topups")
    .select("*, customers(id, full_name, email)")
    .order("created_at", { ascending: filter === "pending" })
    .limit(200);
  query = filter === "pending" ? query.eq("status", "pending") : query.neq("status", "pending");
  const [counts, { data: rows, error }] = await Promise.all([pendingCounts(supabase), query]);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <AdminHeading
        eyebrow="Loyalty"
        title="Top up saldo"
        description="Pelanggan transfer dengan kode top up di berita transfer. Cocokkan kode dan jumlah di mutasi rekening, lalu konfirmasi. Saldo baru bertambah setelah dikonfirmasi."
      />
      <LoyaltyTabs active="/admin/loyalty/topups" counts={counts} />
      <div className="flex gap-2 text-sm">
        {(["pending", "done"] as const).map((f) => (
          <Link
            key={f}
            href={`/admin/loyalty/topups${f === "done" ? "?status=done" : ""}`}
            className={`rounded-full px-3 py-1.5 font-semibold ${filter === f ? "bg-silver-200 text-ink-900" : "text-silver-600 hover:text-ink-900"}`}
          >
            {f === "pending" ? "Menunggu transfer" : "Riwayat"}
          </Link>
        ))}
      </div>
      {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">Gagal memuat: {error.message}</p>}
      {rows?.length === 0 && (
        <p className="rounded-xl border border-dashed border-silver-300 bg-white p-6 text-sm text-silver-600">
          {filter === "pending" ? "Tidak ada top up yang menunggu." : "Belum ada riwayat."}
        </p>
      )}
      <div className="space-y-3">
        {rows?.map((t) => {
          const st = TOPUP_STATUS[t.status];
          return (
            <div key={t.id} className="card-float grid gap-4 rounded-[22px] p-5 text-sm md:grid-cols-[1fr_minmax(0,360px)]">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-lg font-bold tracking-wider text-ink-900">{t.code}</span>
                  {st && <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${st.style}`}>{st.label}</span>}
                </div>
                <p className="mt-1 font-display text-xl font-bold text-ink-900">
                  {formatIDR(t.confirmed_amount_idr ?? t.amount_idr)}
                  {t.confirmed_amount_idr !== null && t.confirmed_amount_idr !== t.amount_idr && (
                    <span className="ml-2 text-sm font-medium text-silver-500">diajukan {formatIDR(t.amount_idr)}</span>
                  )}
                </p>
                {t.customers && (
                  <p className="mt-1 text-silver-600">
                    <Link href={`/admin/customers/${t.customers.id}`} className="font-medium text-ink-900 underline">
                      {t.customers.full_name ?? t.customers.email}
                    </Link>{" "}
                    · {t.customers.email}
                  </p>
                )}
                <p className="mt-2 text-xs text-silver-500">Dibuat {fmt(t.created_at, tz)}</p>
                {t.staff_note && <p className="mt-2 whitespace-pre-line text-silver-700">Catatan: {t.staff_note}</p>}
                {t.reviewed_at && <p className="mt-1 text-xs text-silver-500">Diproses {fmt(t.reviewed_at, tz)}</p>}
              </div>
              {t.status === "pending" && <TopupReviewForm id={t.id} amount={t.amount_idr} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}
