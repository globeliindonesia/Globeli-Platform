import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { REQUEST_STATUS_LABELS, REQUEST_STATUSES, STATUS_STYLES } from "@/lib/requests";
import type { RequestItem, RequestStatus } from "@/types/database";
import { AdminHeading } from "@/components/admin/ui";
import { formatPhone } from "@/lib/intl-formats";
import { StatusForm } from "./status-form";

export const metadata: Metadata = { title: "Permintaan" };

const SHIPPING_LABEL = { forwarder: "Reguler (ekspedisi)", handcarry: "Premium (handcarry)" } as const;
const HANDOVER_LABEL = { delivery: "Diantar ke rumah", meetup: "Ketemuan (COD)" } as const;

export default async function RequestsPage({ searchParams }: PageProps<"/admin/requests">) {
  await requireStaff();
  const { status: statusParam } = await searchParams;
  const filter =
    typeof statusParam === "string" && REQUEST_STATUSES.includes(statusParam as RequestStatus)
      ? (statusParam as RequestStatus)
      : null;

  const supabase = await createClient();
  let query = supabase
    .from("shopping_requests")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);
  if (filter) query = query.eq("status", filter);
  const { data: requests, error } = await query;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <AdminHeading
        eyebrow="Permintaan"
        title="Permintaan Titip Beli"
        description="Permintaan dari form website. Hubungi pelanggan lewat WhatsApp, kirim penawaran, lalu perbarui statusnya."
      />

      <nav className="flex flex-wrap gap-2">
        <FilterLink href="/admin/requests" active={!filter} label="Semua" />
        {REQUEST_STATUSES.map((s) => (
          <FilterLink key={s} href={`/admin/requests?status=${s}`} active={filter === s} label={REQUEST_STATUS_LABELS[s]} />
        ))}
      </nav>

      {error && (
        <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">Gagal memuat data: {error.message}</p>
      )}

      {requests && requests.length === 0 && (
        <p className="rounded-xl border border-dashed border-silver-300 bg-white p-10 text-center text-sm text-silver-600">
          Belum ada permintaan{filter ? " dengan status ini" : ""}.
        </p>
      )}

      <div className="space-y-3">
        {requests?.map((r) => {
          const items = (Array.isArray(r.items) ? r.items : []) as unknown as RequestItem[];
          const waNumber = r.whatsapp.replace(/[^0-9]/g, "").replace(/^0/, "62");
          return (
            <details key={r.id} className="group card-float rounded-[22px]">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 p-5 [&::-webkit-details-marker]:hidden">
                <span className="font-mono text-sm font-bold text-ink-900">{r.code}</span>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLES[r.status]}`}>
                  {REQUEST_STATUS_LABELS[r.status]}
                </span>
                <span className="text-sm font-medium text-ink-800">{r.full_name}</span>
                <span className="text-sm text-silver-600">
                  {r.origin_country} → {r.destination_country} · {items.length} barang ·{" "}
                  {r.shipping_method === "handcarry" ? "Handcarry" : "Reguler"}
                </span>
                <span className="ml-auto text-xs text-silver-500">
                  {new Date(r.created_at).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })}
                </span>
              </summary>

              <div className="grid gap-6 border-t border-silver-200 p-5 md:grid-cols-[1.5fr_1fr]">
                <div className="space-y-5 text-sm">
                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-silver-500">Barang</p>
                    <ol className="space-y-3">
                      {items.map((it, i) => (
                        <li key={i} className="rounded-xl bg-silver-50 p-3">
                          <p className="font-semibold text-ink-900">
                            {it.quantity}× {it.name}
                          </p>
                          {it.url && (
                            <a href={it.url} target="_blank" rel="noopener noreferrer" className="break-all text-brand-700 underline">
                              {it.url}
                            </a>
                          )}
                          {it.description && <p className="mt-1 whitespace-pre-line text-silver-600">{it.description}</p>}
                          {it.budget && <p className="mt-1 text-silver-600">Budget: {it.budget}</p>}
                        </li>
                      ))}
                    </ol>
                  </div>
                  <dl className="grid grid-cols-[140px_1fr] gap-x-4 gap-y-2">
                    <dt className="text-silver-500">WhatsApp</dt>
                    <dd>
                      <a href={`https://wa.me/${waNumber}`} target="_blank" rel="noopener noreferrer" className="font-medium text-brand-700 underline">
                        {formatPhone(r.whatsapp)}
                      </a>
                    </dd>
                    {r.email && (
                      <>
                        <dt className="text-silver-500">Email</dt>
                        <dd>{r.email}</dd>
                      </>
                    )}
                    <dt className="text-silver-500">Domisili</dt>
                    <dd>{r.domicile_city}</dd>
                    <dt className="text-silver-500">Pengiriman</dt>
                    <dd>{SHIPPING_LABEL[r.shipping_method]}</dd>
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
                </div>
                <div className="rounded-xl bg-silver-50 p-4">
                  <StatusForm id={r.id} status={r.status} staffNotes={r.staff_notes} />
                </div>
              </div>
            </details>
          );
        })}
      </div>
    </div>
  );
}

function FilterLink({ href, active, label }: { href: string; active: boolean; label: string }) {
  return (
    <Link
      href={href}
      className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
        active ? "bg-ink-900 text-white" : "bg-white text-ink-700 ring-1 ring-silver-200 hover:bg-silver-100"
      }`}
    >
      {label}
    </Link>
  );
}
