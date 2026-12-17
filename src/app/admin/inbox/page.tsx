import type { Metadata } from "next";
import Link from "next/link";
import { AdminHeading } from "@/components/admin/ui";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { INQUIRY_STATUSES, INQUIRY_STATUS_LABELS, INQUIRY_STATUS_STYLES, contactText } from "./labels";
import { getViewerTimeZone } from "@/lib/portal/viewer-time";

export const metadata: Metadata = { title: "Pesan masuk" };

export default async function InboxPage({ searchParams }: PageProps<"/admin/inbox">) {
  await requirePermission("inbox");
  const tz = await getViewerTimeZone();
  const { status: statusParam } = await searchParams;
  const filter = INQUIRY_STATUSES.find((s) => s === statusParam) ?? null;

  const supabase = await createClient();
  let query = supabase.from("inquiries").select("*").order("created_at", { ascending: false }).limit(200);
  if (filter) query = query.eq("status", filter);
  const { data: inquiries, error } = await query;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <AdminHeading
        eyebrow="Customer service"
        title="Pesan masuk"
        description="Pertanyaan dari tombol “Tanya kami” di website. Balas lewat email atau WhatsApp sesuai kontak yang diisi pengunjung."
      />

      <nav className="flex flex-wrap gap-2">
        <Filter href="/admin/inbox" active={!filter} label="Semua" />
        {INQUIRY_STATUSES.map((s) => (
          <Filter key={s} href={`/admin/inbox?status=${s}`} active={filter === s} label={INQUIRY_STATUS_LABELS[s]} />
        ))}
      </nav>

      {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">Gagal memuat data: {error.message}</p>}
      {inquiries && inquiries.length === 0 && (
        <p className="rounded-xl border border-dashed border-silver-300 bg-white p-10 text-center text-sm text-silver-600">
          Belum ada pesan{filter ? " dengan status ini" : ""}.
        </p>
      )}

      <div className="space-y-3">
        {inquiries?.map((q) => (
          <Link
            key={q.id}
            href={`/admin/inbox/${q.id}`}
            className="card-float block rounded-[22px] p-5 transition hover:-translate-y-0.5"
          >
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${INQUIRY_STATUS_STYLES[q.status]}`}>
                {INQUIRY_STATUS_LABELS[q.status]}
              </span>
              <span className="text-sm font-semibold text-ink-900">{q.full_name}</span>
              <span className="text-sm text-silver-600">{contactText(q)}</span>
              <span className="ml-auto text-xs text-silver-500">
                {new Date(q.created_at).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: tz })}
              </span>
            </div>
            <p className="mt-2 line-clamp-2 text-sm text-ink-700">{q.message}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}

function Filter({ href, active, label }: { href: string; active: boolean; label: string }) {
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
