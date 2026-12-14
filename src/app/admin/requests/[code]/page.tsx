import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminHeading } from "@/components/admin/ui";
import { RequestChat } from "@/components/request-chat";
import { RequestItems } from "@/components/request-items";
import { requireStaff } from "@/lib/auth";
import { formatPhone } from "@/lib/intl-formats";
import { photoUrls } from "@/lib/request-photos";
import { REQUEST_STATUS_LABELS, STATUS_STYLES } from "@/lib/requests";
import { createClient } from "@/lib/supabase/server";
import type { RequestItem } from "@/types/database";
import { StatusForm } from "../status-form";
import { sendStaffMessage } from "./actions";

export const metadata: Metadata = { title: "Detail permintaan" };

const SHIPPING_LABEL = { forwarder: "Reguler (ekspedisi)", handcarry: "Premium (handcarry)" } as const;
const HANDOVER_LABEL = { delivery: "Diantar ke alamat", meetup: "Ketemuan langsung" } as const;

export default async function AdminRequestDetail({ params }: PageProps<"/admin/requests/[code]">) {
  await requireStaff();
  const { code } = await params;
  if (!/^BL-[A-Z0-9]{6}$/.test(code)) notFound();

  const supabase = await createClient();
  const { data: r } = await supabase.from("shopping_requests").select("*").eq("code", code).maybeSingle();
  if (!r) notFound();

  const items = (Array.isArray(r.items) ? r.items : []) as unknown as RequestItem[];
  const [urls, { data: messages }] = await Promise.all([
    photoUrls(supabase, items),
    supabase.from("request_messages").select("*").eq("request_id", r.id).order("created_at"),
  ]);
  const waNumber = r.whatsapp.replace(/[^0-9]/g, "");
  const isGuest = !r.user_id;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Link href="/admin/requests" className="text-sm font-semibold text-silver-600 hover:text-ink-900">
        ← Semua permintaan
      </Link>
      <AdminHeading
        eyebrow={isGuest ? "Permintaan tamu" : "Permintaan akun"}
        title={<span className="font-mono">{r.code}</span>}
        description={`${r.origin_country} → ${r.destination_country} · ${SHIPPING_LABEL[r.shipping_method]} · ${new Date(r.created_at).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })}`}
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
                  <dt className="text-silver-500">Lokasi ketemuan</dt>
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
