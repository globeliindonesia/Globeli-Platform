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
import { sendCustomerMessage } from "./actions";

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
  const [countries, urls, { data: messages }] = await Promise.all([
    getCountries(),
    photoUrls(supabase, items),
    supabase.from("request_messages").select("*").eq("request_id", r.id).order("created_at"),
  ]);
  const countryName = (c: string) => countries.find((x) => x.code === c)?.name ?? c;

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
            <RequestItems items={items} photoUrls={urls} />
            <div className="rounded-2xl bg-white p-5 text-sm ring-1 ring-silver-200">
              <p className="font-semibold text-ink-900">{r.handover_method === "meetup" ? "Ketemuan langsung" : "Dikirim ke"}</p>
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
