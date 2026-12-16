import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Eyebrow } from "@/components/site/ui";
import { getCustomerProfile } from "@/lib/customer";
import { formatPhone } from "@/lib/intl-formats";
import { getLoyaltySettings, getMyLoyalty } from "@/lib/loyalty";
import { POINT_KIND_LABELS, REDEMPTION_STATUS, REWARD_CATEGORY_LABELS } from "@/lib/loyalty-labels";
import { formatIDR, formatNumber } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { AccountNav } from "../account-nav";
import { RedeemForm } from "../loyalty-forms";

export const metadata: Metadata = { title: "Poin & hadiah", robots: { index: false, follow: false } };

const date = (d: string) => new Date(d).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });

export default async function PointsPage() {
  const profile = await getCustomerProfile();
  if (!profile) redirect("/masuk?next=/akun/poin");
  if (!profile.customer.profile_completed_at) redirect("/akun/lengkapi?next=/akun/poin");

  const supabase = await createClient();
  const [loyalty, settings, { data: rewards }, { data: redemptions }, { data: entries }] = await Promise.all([
    getMyLoyalty(),
    getLoyaltySettings(),
    supabase.from("rewards").select("*").eq("is_active", true).order("sort_order").order("points_cost"),
    supabase.from("reward_redemptions").select("*").order("created_at", { ascending: false }).limit(20),
    supabase.from("point_entries").select("*").order("created_at", { ascending: false }).limit(30),
  ]);
  const points = loyalty?.points ?? 0;
  const primaryPhone = profile.phones.find((p) => p.is_primary && p.phone.startsWith("+62"))?.phone;
  const defaultPhone = primaryPhone ? `0${primaryPhone.slice(3)}` : "";

  return (
    <div className="surface-silver">
      <div className="mx-auto max-w-6xl px-5 py-14 sm:px-8 sm:py-20">
        <div data-reveal>
          <Eyebrow align="left">Akun saya</Eyebrow>
          <h1 className="font-display mt-3 text-3xl font-bold text-ink-900 sm:text-4xl">
            Poin & <span className="text-gradient-brand">hadiah</span>
          </h1>
          <p className="mt-2 max-w-2xl text-silver-600">
            {settings.points_enabled
              ? `Dapat 1 poin setiap ${formatIDR(settings.idr_per_point)} belanja. Poin masuk otomatis saat pesanan selesai.`
              : "Program poin sedang dijeda. Poin yang sudah Anda miliki tetap aman."}
          </p>
        </div>
        <AccountNav active="/akun/poin" loyalty={loyalty} />

        <section className="mt-12">
          <div className="flex items-end justify-between gap-4">
            <h2 className="font-display text-2xl font-bold text-ink-900">Tukar poin</h2>
            <p className="text-sm text-silver-600">
              Poin Anda: <span className="font-bold text-ink-900">{formatNumber(points)}</span>
            </p>
          </div>
          {rewards && rewards.length > 0 ? (
            <ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {rewards.map((r, i) => (
                <li key={r.id} data-reveal style={{ "--reveal-delay": `${i * 80}ms` } as React.CSSProperties} className="card-float flex flex-col rounded-[24px] p-6">
                  <span className="self-start rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 ring-1 ring-brand-100">
                    {REWARD_CATEGORY_LABELS[r.category] ?? r.category}
                  </span>
                  <h3 className="mt-4 text-lg font-bold text-ink-900">{r.title}</h3>
                  {r.description && <p className="mt-1.5 flex-1 text-sm leading-relaxed text-silver-600">{r.description}</p>}
                  <p className="mt-4 font-display text-2xl font-bold text-ink-900">
                    {formatNumber(r.points_cost)} <span className="text-sm font-semibold text-silver-500">poin</span>
                  </p>
                  {r.stock !== null && <p className="text-xs text-silver-500">Sisa {r.stock}</p>}
                  <RedeemForm
                    rewardId={r.id}
                    cost={r.points_cost}
                    points={points}
                    needsPhone={r.needs_phone}
                    defaultPhone={defaultPhone}
                    available={r.stock === null || r.stock > 0}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-6 rounded-[22px] border-2 border-dashed border-silver-300 p-8 text-center text-silver-600">Hadiah segera tersedia.</p>
          )}
        </section>

        <div className="mt-14 grid gap-8 lg:grid-cols-2">
          <section data-reveal>
            <h2 className="font-display text-xl font-bold text-ink-900">Penukaran saya</h2>
            {redemptions && redemptions.length > 0 ? (
              <ul className="mt-4 divide-y divide-silver-200 rounded-[22px] bg-white ring-1 ring-silver-200">
                {redemptions.map((r) => (
                  <li key={r.id} className="px-5 py-4">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-semibold text-ink-900">{r.reward_title}</span>
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${REDEMPTION_STATUS[r.status]?.style}`}>
                        {REDEMPTION_STATUS[r.status]?.label ?? r.status}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-silver-600">
                      {formatNumber(r.points)} poin · {date(r.created_at)}
                      {r.target_phone ? ` · ke ${formatPhone(r.target_phone)}` : ""}
                    </p>
                    {r.staff_note && <p className="mt-2 whitespace-pre-line rounded-xl bg-silver-50 px-3 py-2 text-sm text-ink-700">{r.staff_note}</p>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-sm text-silver-600">Belum ada penukaran.</p>
            )}
          </section>
          <section data-reveal style={{ "--reveal-delay": "120ms" } as React.CSSProperties}>
            <h2 className="font-display text-xl font-bold text-ink-900">Riwayat poin</h2>
            {entries && entries.length > 0 ? (
              <ul className="mt-4 divide-y divide-silver-200 rounded-[22px] bg-white ring-1 ring-silver-200">
                {entries.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-4 px-5 py-3.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink-900">{POINT_KIND_LABELS[e.kind] ?? e.kind}</p>
                      <p className="truncate text-xs text-silver-600">
                        {e.note ? `${e.note} · ` : ""}
                        {date(e.created_at)}
                      </p>
                    </div>
                    <span className={`shrink-0 font-display font-bold ${e.points > 0 ? "text-emerald-700" : "text-ink-700"}`}>
                      {e.points > 0 ? "+" : ""}
                      {formatNumber(e.points)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-sm text-silver-600">Poin pertama Anda masuk saat pesanan selesai.</p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
