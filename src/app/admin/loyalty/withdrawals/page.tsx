import type { Metadata } from "next";
import Link from "next/link";
import { AdminHeading } from "@/components/admin/ui";
import { requirePermission } from "@/lib/auth";
import { WITHDRAWAL_METHODS, WITHDRAWAL_STATUS } from "@/lib/loyalty-labels";
import { formatIDR } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { WithdrawalReviewForm } from "../forms";
import { LoyaltyTabs, pendingCounts } from "../tabs";
import { getViewerTimeZone } from "@/lib/portal/viewer-time";

export const metadata: Metadata = { title: "Pencairan saldo" };

const fmt = (d: string, tz: string) => new Date(d).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: tz });

export default async function WithdrawalsPage({ searchParams }: PageProps<"/admin/loyalty/withdrawals">) {
  await requirePermission("loyalty");
  const tz = await getViewerTimeZone();
  const { status } = await searchParams;
  const filter = status === "done" ? "done" : "pending";
  const supabase = await createClient();
  let query = supabase
    .from("withdrawal_requests")
    .select("*, customers(id, full_name, email)")
    .order("created_at", { ascending: filter === "pending" })
    .limit(200);
  query = filter === "pending" ? query.eq("status", "pending") : query.neq("status", "pending");
  const [counts, { data: rows, error }] = await Promise.all([pendingCounts(supabase), query]);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <AdminHeading
        eyebrow="Loyalty"
        title="Pencairan saldo"
        description="Transfer ke rekening / e-wallet pelanggan, lalu tandai sudah ditransfer. Saldo sudah dipotong saat pengajuan; menolak akan mengembalikannya."
      />
      <LoyaltyTabs active="/admin/loyalty/withdrawals" counts={counts} />
      <div className="flex gap-2 text-sm">
        {(["pending", "done"] as const).map((f) => (
          <Link
            key={f}
            href={`/admin/loyalty/withdrawals${f === "done" ? "?status=done" : ""}`}
            className={`rounded-full px-3 py-1.5 font-semibold ${filter === f ? "bg-silver-200 text-ink-900" : "text-silver-600 hover:text-ink-900"}`}
          >
            {f === "pending" ? "Perlu diproses" : "Riwayat"}
          </Link>
        ))}
      </div>
      {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">Gagal memuat: {error.message}</p>}
      {rows?.length === 0 && (
        <p className="rounded-xl border border-dashed border-silver-300 bg-white p-6 text-sm text-silver-600">
          {filter === "pending" ? "Tidak ada pencairan yang menunggu." : "Belum ada riwayat."}
        </p>
      )}
      <div className="space-y-3">
        {rows?.map((w) => {
          const st = WITHDRAWAL_STATUS[w.status];
          return (
            <div key={w.id} className="card-float grid gap-4 rounded-[22px] p-5 text-sm md:grid-cols-[1fr_minmax(0,360px)]">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-xl font-bold text-ink-900">{formatIDR(w.amount_idr)}</span>
                  {st && <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${st.style}`}>{st.label}</span>}
                </div>
                {w.customers && (
                  <p className="mt-1 text-silver-600">
                    <Link href={`/admin/customers/${w.customers.id}`} className="font-medium text-ink-900 underline">
                      {w.customers.full_name}
                    </Link>{" "}
                    · {w.customers.email}
                  </p>
                )}
                <dl className="mt-3 grid grid-cols-[120px_1fr] gap-x-3 gap-y-1 rounded-xl bg-silver-50 p-3">
                  <dt className="text-silver-500">Metode</dt>
                  <dd>{WITHDRAWAL_METHODS[w.method as keyof typeof WITHDRAWAL_METHODS] ?? w.method}</dd>
                  <dt className="text-silver-500">Bank / e-wallet</dt>
                  <dd className="font-semibold text-ink-900">{w.provider}</dd>
                  <dt className="text-silver-500">Nomor</dt>
                  <dd className="font-mono font-semibold text-ink-900">{w.account_number}</dd>
                  <dt className="text-silver-500">Atas nama</dt>
                  <dd className="font-semibold text-ink-900">{w.account_name}</dd>
                </dl>
                <p className="mt-2 text-xs text-silver-500">Diajukan {fmt(w.created_at, tz)}</p>
                {w.staff_note && <p className="mt-2 whitespace-pre-line text-silver-700">Catatan: {w.staff_note}</p>}
                {w.reviewed_at && <p className="mt-1 text-xs text-silver-500">Diproses {fmt(w.reviewed_at, tz)}</p>}
              </div>
              {w.status === "pending" && <WithdrawalReviewForm id={w.id} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}
