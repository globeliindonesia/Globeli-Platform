import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { RequestChat } from "@/components/request-chat";
import { RequestItems } from "@/components/request-items";
import { Eyebrow } from "@/components/site/ui";
import { getCountries } from "@/lib/countries";
import { getCustomerId } from "@/lib/customer";
import { formatPhone } from "@/lib/intl-formats";
import { photoUrls } from "@/lib/request-photos";
import { REQUEST_STATUS_LABELS, STATUS_STYLES } from "@/lib/requests";
import { createClient } from "@/lib/supabase/server";
import type { RequestItem } from "@/types/database";
import { getLoyaltySettings, getMyLoyalty } from "@/lib/loyalty";
import { formatIDR, formatNumber } from "@/lib/money";
import { getSiteSettings } from "@/lib/settings";
import { sendCustomerMessage } from "./actions";
import { QuoteDecision } from "./quote-card";

export const metadata: Metadata = { title: "Detail permintaan", robots: { index: false, follow: false } };

export default async function RequestDetailPage({ params }: PageProps<"/akun/permintaan/[code]">) {
  const { code } = await params;
  const userId = await getCustomerId();
  if (!userId) redirect(`/masuk?next=/akun/permintaan/${code}`);
  if (!/^BL-[A-Z0-9]{6}$/.test(code)) notFound();

  const supabase = await createClient();
  const { data: r } = await supabase.from("shopping_requests").select("*").eq("code", code).eq("user_id", userId).maybeSingle();
  if (!r) notFound();

  const items = (r.items as unknown as RequestItem[]) ?? [];
  const [countries, urls, { data: messages }, loyalty, loyaltySettings, settings, { data: points }] = await Promise.all([
    getCountries(),
    photoUrls(supabase, items),
    supabase.from("request_messages").select("*").eq("request_id", r.id).order("created_at"),
    getMyLoyalty(),
    getLoyaltySettings(),
    getSiteSettings(),
    supabase.from("point_entries").select("points").eq("request_id", r.id).eq("kind", "purchase").maybeSingle(),
  ]);
  const expired = r.quote_valid_until ? new Date(r.quote_valid_until) < new Date() : false;
  const afterAccept = ["accepted", "paid", "purchased", "in_transit", "arrived", "completed"].includes(r.status);
  const countryName = (c: string) => countries.find((x) => x.code === c)?.name ?? c;
  const toTransfer = (r.quoted_total_idr ?? 0) - r.points_discount_idr - r.wallet_used_idr;

  return (
    <div className="surface-silver">
      <div className="mx-auto max-w-6xl px-5 py-14 sm:px-8 sm:py-20">
        <Link href="/akun" className="text-sm font-semibold text-silver-600 hover:text-ink-900">
          ← Akun saya
        </Link>
        <div data-reveal className="mt-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <Eyebrow align="left">Permintaan</Eyebrow>
            <h1 className="font-display mt-3 font-mono text-3xl font-bold text-ink-900 sm:text-4xl">{r.code}</h1>
            <p className="mt-2 text-sm text-silver-600">
              {countryName(r.origin_country)} → {countryName(r.destination_country)} ·{" "}
              {r.shipping_method === "handcarry" ? "Handcarry" : "Ekspedisi"} ·{" "}
              {new Date(r.created_at).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}
            </p>
          </div>
          <span className={`rounded-full px-3 py-1.5 text-sm font-semibold ${STATUS_STYLES[r.status]}`}>{REQUEST_STATUS_LABELS[r.status]}</span>
        </div>

        <div className="mt-10 grid gap-8 lg:grid-cols-[1.2fr_1fr]">
          <section data-reveal className="space-y-6">
            {r.quoted_total_idr !== null && (r.status === "quoted" || afterAccept) && (
              <div className={`rounded-[24px] p-6 ${r.status === "quoted" ? "card-float ring-2 ring-brand-300" : "bg-white ring-1 ring-silver-200"}`}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="font-display text-xl font-bold text-ink-900">Penawaran all-in</h2>
                  <span className="font-display text-2xl font-bold text-ink-900">{formatIDR(r.quoted_total_idr)}</span>
                </div>
                <p className="mt-1 text-sm text-silver-600">Harga barang, jasa, dan ongkir sampai tujuan. Tidak ada biaya tambahan.</p>
                {r.status === "quoted" ? (
                  expired ? (
                    <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
                      Penawaran ini kedaluwarsa. Minta penawaran baru lewat chat di samping.
                    </p>
                  ) : (
                    <div className="mt-5">
                      {r.quote_valid_until && (
                        <p className="mb-4 text-sm text-silver-600">
                          Berlaku sampai {new Date(r.quote_valid_until).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}.
                        </p>
                      )}
                      <QuoteDecision
                        requestId={r.id}
                        total={r.quoted_total_idr}
                        balance={loyalty?.wallet_idr ?? 0}
                        points={loyalty?.points ?? 0}
                        pointValue={loyaltySettings.point_value_idr}
                      />
                    </div>
                  )
                ) : (
                  <dl className="mt-4 space-y-1.5 text-sm">
                    {r.points_used > 0 && (
                      <div className="flex justify-between">
                        <dt className="text-silver-600">Potongan {formatNumber(r.points_used)} poin</dt>
                        <dd className="font-semibold text-emerald-700">−{formatIDR(r.points_discount_idr)}</dd>
                      </div>
                    )}
                    {r.wallet_used_idr > 0 && (
                      <div className="flex justify-between">
                        <dt className="text-silver-600">Dibayar dengan saldo</dt>
                        <dd className="font-semibold text-emerald-700">−{formatIDR(r.wallet_used_idr)}</dd>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <dt className="text-silver-600">{r.status === "accepted" ? "Perlu ditransfer" : "Dibayar dengan transfer"}</dt>
                      <dd className="font-semibold text-ink-900">{formatIDR(toTransfer)}</dd>
                    </div>
                    {points && (
                      <div className="flex justify-between">
                        <dt className="text-silver-600">Poin didapat</dt>
                        <dd className="font-semibold text-brand-700">+{points.points} poin</dd>
                      </div>
                    )}
                  </dl>
                )}
                {r.status === "accepted" && (
                  <div className="mt-5 rounded-2xl bg-ink-900 p-5 text-sm text-white">
                    <p className="font-semibold">Langkah berikutnya: transfer {formatIDR(toTransfer)}</p>
                    <p className="mt-2 whitespace-pre-line text-white/80">
                      {settings.payment_instructions ?? "Tim kami mengirim detail rekening lewat chat dan WhatsApp."}
                    </p>
                    <p className="mt-3 text-white/60">Cantumkan kode {r.code} dan kirim bukti transfer lewat chat. Status berubah menjadi Lunas setelah kami cek.</p>
                  </div>
                )}
              </div>
            )}
            <RequestItems items={items} photoUrls={urls} />
            <div className="rounded-2xl bg-white p-5 text-sm ring-1 ring-silver-200">
              <p className="font-semibold text-ink-900">{r.handover_method === "meetup" ? "Ambil di bandara" : "Dikirim ke"}</p>
              <p className="mt-1 text-silver-600">{r.handover_method === "meetup" ? r.meetup_location : r.delivery_address}</p>
              <p className="mt-3 text-silver-600">
                Kontak: {formatPhone(r.whatsapp)}
                {r.email ? ` · ${r.email}` : ""}
              </p>
              {r.notes && <p className="mt-3 whitespace-pre-wrap text-ink-700">Catatan: {r.notes}</p>}
            </div>
          </section>
          <section data-reveal style={{ "--reveal-delay": "120ms" } as React.CSSProperties}>
            <h2 className="font-display mb-3 text-xl font-bold text-ink-900">Chat dengan tim kami</h2>
            <p className="mb-4 text-sm text-silver-600">Kami membalas di sini, lewat WhatsApp, atau email, paling lama 1 hari kerja.</p>
            <RequestChat requestId={r.id} initial={messages ?? []} viewer="customer" send={sendCustomerMessage} />
          </section>
        </div>
      </div>
    </div>
  );
}
