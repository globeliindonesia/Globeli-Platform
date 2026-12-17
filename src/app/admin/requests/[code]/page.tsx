import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminHeading } from "@/components/admin/ui";
import { RequestChat } from "@/components/request-chat";
import { RequestItems } from "@/components/request-items";
import { requirePermission } from "@/lib/auth";
import { formatPhone } from "@/lib/intl-formats";
import { formatIDR, formatNumber } from "@/lib/money";
import { photoUrls } from "@/lib/request-photos";
import { REQUEST_STATUS_LABELS, STATUS_STYLES } from "@/lib/requests";
import { createClient } from "@/lib/supabase/server";
import type { RequestItem } from "@/types/database";
import { StatusForm } from "../status-form";
import { sendStaffMessage } from "./actions";
import { PaymentForm, QuoteForm } from "./money-forms";
import { getViewerTimeZone } from "@/lib/portal/viewer-time";

export const metadata: Metadata = { title: "Detail permintaan" };

const SHIPPING_LABEL = { forwarder: "Reguler (ekspedisi)", handcarry: "Premium (handcarry)" } as const;
const HANDOVER_LABEL = { delivery: "Diantar ke alamat", meetup: "Ambil di bandara" } as const;

export default async function AdminRequestDetail({ params }: PageProps<"/admin/requests/[code]">) {
  await requirePermission("requests");
  const tz = await getViewerTimeZone();
  const { code } = await params;
  if (!/^BL-[A-Z0-9]{6}$/.test(code)) notFound();

  const supabase = await createClient();
  const { data: r } = await supabase.from("shopping_requests").select("*").eq("code", code).maybeSingle();
  if (!r) notFound();

  const items = (Array.isArray(r.items) ? r.items : []) as unknown as RequestItem[];
  const [urls, { data: messages }, { data: pointEntry }] = await Promise.all([
    photoUrls(supabase, items),
    supabase.from("request_messages").select("*").eq("request_id", r.id).order("created_at"),
    supabase.from("point_entries").select("points").eq("request_id", r.id).eq("kind", "purchase").maybeSingle(),
  ]);
  const waNumber = r.whatsapp.replace(/[^0-9]/g, "");
  const isGuest = !r.user_id;
  const canQuote = ["new", "discussing", "quoted"].includes(r.status);
  const canRecordPayment = ["quoted", "accepted"].includes(r.status) && r.quoted_total_idr !== null;
  const due = Math.max(0, (r.quoted_total_idr ?? 0) - r.points_discount_idr - r.wallet_used_idr);
  const expired = r.status === "quoted" && r.quote_valid_until !== null && new Date(r.quote_valid_until) < new Date();
  const fmtDate = (d: string | null) => (d ? new Date(d).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: tz }) : null);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Link href="/admin/requests" className="text-sm font-semibold text-silver-600 hover:text-ink-900">
        ← Semua permintaan
      </Link>
      <AdminHeading
        eyebrow={isGuest ? "Permintaan tamu" : "Permintaan akun"}
        title={<span className="font-mono">{r.code}</span>}
        description={`${r.origin_country} → ${r.destination_country} · ${SHIPPING_LABEL[r.shipping_method]} · ${new Date(r.created_at).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: tz })}`}
        actions={<span className={`rounded-full px-3 py-1.5 text-sm font-semibold ${STATUS_STYLES[r.status]}`}>{REQUEST_STATUS_LABELS[r.status]}</span>}
      />

      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <div className="space-y-6">
          <section className="card-float rounded-[22px] p-5">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-silver-500">Barang ({items.length})</p>
            <RequestItems items={items} photoUrls={urls} />
          </section>

          <section className="card-float rounded-[22px] p-5 text-sm">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-silver-500">Pelanggan & pengiriman</p>
            <dl className="grid grid-cols-[140px_1fr] gap-x-4 gap-y-2">
              <dt className="text-silver-500">Nama</dt>
              <dd className="font-medium text-ink-900">{r.full_name}</dd>
              <dt className="text-silver-500">WhatsApp</dt>
              <dd>
                <a href={`https://wa.me/${waNumber}`} target="_blank" rel="noopener noreferrer" className="font-medium text-brand-700 underline">
                  {formatPhone(r.whatsapp)}
                </a>
              </dd>
              {r.email && (
                <>
                  <dt className="text-silver-500">Email</dt>
                  <dd>
                    <a href={`mailto:${r.email}?subject=${encodeURIComponent(`Permintaan ${r.code}`)}`} className="text-brand-700 underline">
                      {r.email}
                    </a>
                  </dd>
                </>
              )}
              <dt className="text-silver-500">Kota</dt>
              <dd>{r.domicile_city}</dd>
              <dt className="text-silver-500">Serah terima</dt>
              <dd>{HANDOVER_LABEL[r.handover_method]}</dd>
              {r.delivery_address && (
                <>
                  <dt className="text-silver-500">Alamat</dt>
                  <dd className="whitespace-pre-line">{r.delivery_address}</dd>
                </>
              )}
              {r.meetup_location && (
                <>
                  <dt className="text-silver-500">Bandara</dt>
                  <dd>{r.meetup_location}</dd>
                </>
              )}
              {r.notes && (
                <>
                  <dt className="text-silver-500">Catatan pelanggan</dt>
                  <dd className="whitespace-pre-line">{r.notes}</dd>
                </>
              )}
            </dl>
          </section>

          <section className="card-float rounded-[22px] p-5">
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-silver-500">Penawaran & pembayaran</p>
              {expired && <span className="rounded-full bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-700">Penawaran kedaluwarsa</span>}
            </div>
            {r.quoted_total_idr !== null && (
              <dl className="mb-5 grid grid-cols-[160px_1fr] gap-x-4 gap-y-2 text-sm">
                <dt className="text-silver-500">Total all-in</dt>
                <dd className="font-semibold text-ink-900">{formatIDR(r.quoted_total_idr)}</dd>
                {r.quote_valid_until && (
                  <>
                    <dt className="text-silver-500">Berlaku sampai</dt>
                    <dd>{fmtDate(r.quote_valid_until)}</dd>
                  </>
                )}
                {r.points_used > 0 && (
                  <>
                    <dt className="text-silver-500">Potongan poin</dt>
                    <dd className="text-emerald-700">
                      −{formatIDR(r.points_discount_idr)} <span className="text-silver-500">({formatNumber(r.points_used)} poin)</span>
                    </dd>
                  </>
                )}
                {r.wallet_used_idr > 0 && (
                  <>
                    <dt className="text-silver-500">Dipotong saldo</dt>
                    <dd className="text-emerald-700">−{formatIDR(r.wallet_used_idr)}</dd>
                  </>
                )}
                <dt className="text-silver-500">Harus ditransfer</dt>
                <dd className="font-semibold text-ink-900">{formatIDR(due)}</dd>
                {r.accepted_at && (
                  <>
                    <dt className="text-silver-500">Disetujui</dt>
                    <dd>{fmtDate(r.accepted_at)}</dd>
                  </>
                )}
                {r.paid_amount_idr !== null && (
                  <>
                    <dt className="text-silver-500">Diterima</dt>
                    <dd>
                      {formatIDR(r.paid_amount_idr)}
                      {r.paid_at && <span className="text-silver-500"> · {fmtDate(r.paid_at)}</span>}
                    </dd>
                  </>
                )}
                {pointEntry && (
                  <>
                    <dt className="text-silver-500">Poin diberikan</dt>
                    <dd>{formatNumber(pointEntry.points)} poin</dd>
                  </>
                )}
              </dl>
            )}
            {canQuote && <QuoteForm id={r.id} total={r.quoted_total_idr} hasEmail={Boolean(r.email)} isGuest={isGuest} />}
            {canRecordPayment && (
              <div className={canQuote ? "mt-5 border-t border-silver-200 pt-5" : ""}>
                <PaymentForm id={r.id} due={due} />
              </div>
            )}
            {!canQuote && !canRecordPayment && r.quoted_total_idr === null && (
              <p className="text-sm text-silver-600">Belum ada penawaran.</p>
            )}
            <p className="mt-4 text-xs leading-relaxed text-silver-500">
              Poin diberikan otomatis saat status menjadi &quot;Selesai&quot;. Pembatalan / penolakan mengembalikan saldo yang dipakai.
            </p>
          </section>

          <section className="card-float rounded-[22px] p-5">
            <StatusForm id={r.id} status={r.status} staffNotes={r.staff_notes} />
          </section>
        </div>

        <section className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-silver-500">Chat dengan pelanggan</p>
          {isGuest ? (
            <p className="rounded-[22px] border border-dashed border-silver-300 bg-white p-6 text-sm text-silver-600">
              Pesanan tamu: chat di platform belum tersedia. Hubungi lewat WhatsApp atau email. Jika pelanggan membuat akun dan
              memverifikasi nomor utama yang sama, pesanan ini masuk ke akunnya dan chat aktif.
            </p>
          ) : (
            <RequestChat requestId={r.id} initial={messages ?? []} viewer="staff" send={sendStaffMessage} placeholder="Balas pelanggan…" />
          )}
        </section>
      </div>
    </div>
  );
}
