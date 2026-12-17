import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminHeading } from "@/components/admin/ui";
import { requirePermission } from "@/lib/auth";
import { getContentTokens } from "@/lib/content";
import { CONTENT, isContentKey, mergeContent } from "@/lib/content/schema";
import { createClient } from "@/lib/supabase/server";
import { formatEditedAt, staffNames } from "../names";
import { ContentEditor } from "./editor";
import { getViewerTimeZone } from "@/lib/portal/viewer-time";

export const metadata: Metadata = { title: "Ubah konten" };

export default async function ContentSectionPage({ params }: PageProps<"/admin/content/[key]">) {
  await requirePermission("content");
  const tz = await getViewerTimeZone();
  const { key } = await params;
  if (!isContentKey(key)) notFound();
  const def = CONTENT[key];

  const supabase = await createClient();
  const [{ data: row }, { data: history }, tokens] = await Promise.all([
    supabase.from("site_content").select("data, updated_at, updated_by").eq("key", key).maybeSingle(),
    supabase.from("site_content_history").select("id, saved_at, saved_by").eq("key", key).order("saved_at", { ascending: false }).limit(30),
    getContentTokens(),
  ]);
  const names = await staffNames(supabase, [row?.updated_by ?? null, ...(history ?? []).map((h) => h.saved_by)]);
  const who = (id: string | null) => (id ? names.get(id) : undefined);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link href="/admin/content" className="text-sm font-semibold text-silver-600 hover:text-ink-900">
        ← Semua konten
      </Link>
      <AdminHeading
        eyebrow={`Konten · ${def.page}`}
        title={def.label}
        description={def.description}
        actions={
          <a href={def.href} target="_blank" rel="noopener noreferrer" className="btn-secondary">
            Lihat di website ↗
          </a>
        }
      />
      <ContentEditor
        contentKey={key}
        fields={def.fields}
        initial={mergeContent(key, row?.data) as Record<string, unknown>}
        defaults={def.defaults as Record<string, unknown>}
        sectionTokens={def.tokens ?? []}
        tokenValues={tokens}
        status={
          row
            ? `Terakhir diubah ${formatEditedAt(row.updated_at, tz)}${who(row.updated_by) ? ` oleh ${who(row.updated_by)}` : ""}.`
            : "Masih memakai teks bawaan."
        }
        isCustom={Boolean(row)}
        history={(history ?? []).map((h) => ({
          id: h.id,
          label: `${formatEditedAt(h.saved_at, tz)}${who(h.saved_by) ? ` · ${who(h.saved_by)}` : ""}`,
        }))}
      />
    </div>
  );
}
