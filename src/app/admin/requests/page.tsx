import type { Metadata } from "next";
import Link from "next/link";
import { formatIDR } from "@/lib/money";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { REQUEST_STATUS_LABELS, REQUEST_STATUSES, STATUS_STYLES } from "@/lib/requests";
import type { RequestItem, RequestStatus } from "@/types/database";
import { AdminHeading } from "@/components/admin/ui";
import { getViewerTimeZone } from "@/lib/portal/viewer-time";

export const metadata: Metadata = { title: "Permintaan" };

export default async function RequestsPage({ searchParams }: PageProps<"/admin/requests">) {
  await requirePermission("requests");
  const tz = await getViewerTimeZone();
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

  // Requests whose latest chat message is from the customer.
  const awaiting = new Set<string>();
  if (requests && requests.length > 0) {
    const { data: msgs } = await supabase
      .from("request_messages")
      .select("request_id, sender_role")
      .in("request_id", requests.map((r) => r.id))
      .order("created_at", { ascending: false })
      .limit(1000);
    const seen = new Set<string>();
    for (const m of msgs ?? []) {
      if (seen.has(m.request_id)) continue;
      seen.add(m.request_id);
      if (m.sender_role === "customer") awaiting.add(m.request_id);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <AdminHeading
        eyebrow="Permintaan"
        title="Permintaan Minta Beliin"
        description="Permintaan dari form website. Buka permintaan untuk melihat foto barang, membalas chat, dan memperbarui status. Pesanan tamu dihubungi lewat WhatsApp atau email."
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
          return (
            <Link
              key={r.id}
              href={`/admin/requests/${r.code}`}
              className="card-float flex flex-wrap items-center gap-x-4 gap-y-1 rounded-[22px] p-5 transition hover:-translate-y-0.5"
            >
              <span className="font-mono text-sm font-bold text-ink-900">{r.code}</span>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLES[r.status]}`}>
                {REQUEST_STATUS_LABELS[r.status]}
              </span>
              {awaiting.has(r.id) && (
                <span className="rounded-full bg-brand-gradient px-2.5 py-0.5 text-xs font-bold text-ink-900">Menunggu balasan</span>
              )}
              <span className="text-sm font-medium text-ink-800">
                {r.full_name}
                {!r.user_id && <span className="ml-1.5 text-xs font-normal text-silver-500">(tamu)</span>}
              </span>
              <span className="text-sm text-silver-600">
                {r.origin_country} → {r.destination_country} · {items.length} barang ·{" "}
                {r.shipping_method === "handcarry" ? "Handcarry" : "Reguler"}
              </span>
              {r.quoted_total_idr !== null && <span className="text-sm font-semibold text-ink-900">{formatIDR(r.quoted_total_idr)}</span>}
              <span className="ml-auto text-xs text-silver-500">
                {new Date(r.created_at).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: tz })}
              </span>
            </Link>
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
