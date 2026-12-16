import Link from "next/link";
import type { createClient } from "@/lib/supabase/server";

const TABS = [
  { href: "/admin/loyalty", label: "Pengaturan" },
  { href: "/admin/loyalty/rewards", label: "Hadiah" },
  { href: "/admin/loyalty/redemptions", label: "Penukaran poin" },
  { href: "/admin/loyalty/withdrawals", label: "Pencairan saldo" },
] as const;

export function LoyaltyTabs({ active, counts }: { active: (typeof TABS)[number]["href"]; counts?: Partial<Record<string, number>> }) {
  return (
    <nav className="flex flex-wrap gap-2">
      {TABS.map((t) => {
        const count = counts?.[t.href] ?? 0;
        return (
          <Link
            key={t.href}
            href={t.href}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition ${
              active === t.href ? "bg-ink-900 text-white" : "bg-white text-ink-800 ring-1 ring-silver-200 hover:ring-silver-400"
            }`}
          >
            {t.label}
            {count > 0 && (
              <span className={`rounded-full px-2 py-0.5 text-xs ${active === t.href ? "bg-white/20" : "bg-brand-100 text-brand-700"}`}>{count}</span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

/** Pending counts for the tab badges. */
export async function pendingCounts(supabase: Awaited<ReturnType<typeof createClient>>) {
  const [{ count: redemptions }, { count: withdrawals }] = await Promise.all([
    supabase.from("reward_redemptions").select("id", { count: "exact", head: true }).eq("status", "pending"),
    supabase.from("withdrawal_requests").select("id", { count: "exact", head: true }).eq("status", "pending"),
  ]);
  return { "/admin/loyalty/redemptions": redemptions ?? 0, "/admin/loyalty/withdrawals": withdrawals ?? 0 };
}
