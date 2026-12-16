import type { Metadata } from "next";
import { AdminHeading } from "@/components/admin/ui";
import { requirePermission } from "@/lib/auth";
import { REWARD_CATEGORY_LABELS } from "@/lib/loyalty-labels";
import { formatNumber } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { NewRewardForm, RewardForm } from "../forms";
import { LoyaltyTabs, pendingCounts } from "../tabs";

export const metadata: Metadata = { title: "Hadiah poin" };

export default async function RewardsPage() {
  await requirePermission("loyalty");
  const supabase = await createClient();
  const [counts, { data: rewards, error }] = await Promise.all([
    pendingCounts(supabase),
    supabase.from("rewards").select("*").order("sort_order").order("points_cost"),
  ]);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <AdminHeading eyebrow="Loyalty" title="Hadiah" description="Katalog hadiah yang bisa ditukar dengan poin di halaman akun pelanggan." />
      <LoyaltyTabs active="/admin/loyalty/rewards" counts={counts} />
      <NewRewardForm />
      {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">Gagal memuat hadiah: {error.message}</p>}
      {rewards?.length === 0 && (
        <p className="rounded-xl border border-dashed border-silver-300 bg-white p-6 text-sm text-silver-600">Belum ada hadiah.</p>
      )}
      <div className="space-y-3">
        {rewards?.map((r) => (
          <details key={r.id} className="card-float rounded-[22px]">
            <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 p-5 [&::-webkit-details-marker]:hidden">
              <span className="font-semibold text-ink-900">{r.title}</span>
              <span className="rounded-full bg-silver-100 px-2.5 py-0.5 text-xs font-semibold text-silver-700">
                {REWARD_CATEGORY_LABELS[r.category] ?? r.category}
              </span>
              {!r.is_active && <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700">Disembunyikan</span>}
              <span className="ml-auto text-sm font-semibold text-brand-700">{formatNumber(r.points_cost)} poin</span>
              <span className="text-xs text-silver-500">{r.stock === null ? "Stok tanpa batas" : `Stok ${r.stock}`}</span>
            </summary>
            <div className="border-t border-silver-200 p-5">
              <RewardForm reward={r} />
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}
