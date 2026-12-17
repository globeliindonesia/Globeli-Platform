import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminHeading } from "@/components/admin/ui";
import { requirePermission } from "@/lib/auth";
import { formatPhone } from "@/lib/intl-formats";
import { createClient } from "@/lib/supabase/server";
import { INQUIRY_STATUS_LABELS, INQUIRY_STATUS_STYLES } from "../labels";
import { InquiryStatusForm, ReplyForm } from "./forms";
import { getViewerTimeZone } from "@/lib/portal/viewer-time";

export const metadata: Metadata = { title: "Pesan masuk" };

const CHANNEL_LABEL = { email: "Email terkirim", whatsapp: "Dibalas di WhatsApp", note: "Catatan internal" } as const;
const when = (d: string, tz: string) => new Date(d).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: tz });

export default async function InquiryPage({ params }: PageProps<"/admin/inbox/[id]">) {
  await requirePermission("inbox");
  const tz = await getViewerTimeZone();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await createClient();
  const [{ data: q }, { data: replies }] = await Promise.all([
    supabase.from("inquiries").select("*").eq("id", id).maybeSingle(),
    supabase.from("inquiry_replies").select("*").eq("inquiry_id", id).order("created_at"),
  ]);
  if (!q) notFound();

  const staffIds = [...new Set((replies ?? []).map((r) => r.staff_id).filter(Boolean))] as string[];
  const { data: staff } = staffIds.length
    ? await supabase.from("profiles").select("id, full_name, email").in("id", staffIds)
    : { data: [] };
  const staffName = (sid: string | null) => {
    const p = staff?.find((s) => s.id === sid);
    return p?.full_name || p?.email || "Tim";
  };

  const isWa = q.contact_channel === "whatsapp";
  const contactHref = isWa ? `https://wa.me/${q.contact.replace(/\D/g, "")}` : `mailto:${q.contact}`;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Link href="/admin/inbox" className="text-sm font-semibold text-silver-600 hover:text-ink-900">
        ← Pesan masuk
      </Link>
      <AdminHeading
        eyebrow="Pertanyaan"
        title={q.full_name}
        description={`Masuk ${when(q.created_at, tz)}${q.page_path ? ` dari halaman ${q.page_path}` : ""}`}
        actions={
          <span className={`rounded-full px-3 py-1.5 text-sm font-semibold ${INQUIRY_STATUS_STYLES[q.status]}`}>
            {INQUIRY_STATUS_LABELS[q.status]}
          </span>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <section className="card-float rounded-[22px] p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-silver-500">Pertanyaan</p>
            <p className="mt-3 whitespace-pre-wrap text-ink-900">{q.message}</p>
          </section>

          <section className="card-float rounded-[22px] p-5">
            <p className="mb-4 text-xs font-semibold uppercase tracking-wider text-silver-500">Riwayat balasan</p>
            {(replies ?? []).length === 0 ? (
              <p className="text-sm text-silver-500">Belum ada balasan.</p>
            ) : (
              <ol className="space-y-3">
                {replies!.map((r) => (
                  <li key={r.id} className={`rounded-xl p-3 text-sm ${r.channel === "note" ? "bg-amber-50" : "bg-silver-50"}`}>
                    <p className="text-xs text-silver-500">
                      <span className="font-semibold text-ink-800">{CHANNEL_LABEL[r.channel]}</span> · {staffName(r.staff_id)} ·{" "}
                      {when(r.created_at, tz)}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-ink-800">{r.body}</p>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section className="card-float rounded-[22px] p-5">
            <p className="mb-4 text-xs font-semibold uppercase tracking-wider text-silver-500">Balas</p>
            <ReplyForm inquiry={q} />
          </section>
        </div>

        <div className="space-y-6">
          <section className="card-float rounded-[22px] p-5 text-sm">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-silver-500">Kontak</p>
            <dl className="grid grid-cols-[90px_1fr] gap-x-3 gap-y-2">
              <dt className="text-silver-500">Nama</dt>
              <dd className="font-medium text-ink-900">{q.full_name}</dd>
              <dt className="text-silver-500">{isWa ? "WhatsApp" : "Email"}</dt>
              <dd>
                <a href={contactHref} target={isWa ? "_blank" : undefined} rel="noopener noreferrer" className="break-all font-medium text-brand-700 underline">
                  {isWa ? formatPhone(q.contact) : q.contact}
                </a>
              </dd>
              <dt className="text-silver-500">Akun</dt>
              <dd>{q.user_id ? "Pelanggan terdaftar" : "Pengunjung (tanpa akun)"}</dd>
            </dl>
          </section>
          <section className="card-float rounded-[22px] p-5">
            <InquiryStatusForm inquiry={q} />
          </section>
        </div>
      </div>
    </div>
  );
}
