import type { Metadata } from "next";
import Link from "next/link";
import { AdminHeading } from "@/components/admin/ui";
import { requirePermission } from "@/lib/auth";
import { CONTENT, CONTENT_KEYS, CONTENT_PAGES } from "@/lib/content/schema";
import { createClient } from "@/lib/supabase/server";
import { formatEditedAt, staffNames } from "./names";
import { getViewerTimeZone } from "@/lib/portal/viewer-time";

export const metadata: Metadata = { title: "Konten" };

export default async function ContentPage() {
  await requirePermission("content");
  const tz = await getViewerTimeZone();
  const supabase = await createClient();
  const { data: rows, error } = await supabase.from("site_content").select("key, updated_at, updated_by");
  const saved = new Map((rows ?? []).map((r) => [r.key, r]));
  const names = await staffNames(supabase, (rows ?? []).map((r) => r.updated_by));

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <AdminHeading
        eyebrow="Konten"
        title="Teks website"
        description="Ubah teks di setiap bagian website. Perubahan langsung tampil setelah disimpan, dan versi lama selalu bisa dipulihkan."
      />
      {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">Gagal memuat konten: {error.message}</p>}

      {CONTENT_PAGES.map((page) => (
        <section key={page} data-reveal>
          <h2 className="text-xs font-bold uppercase tracking-[0.25em] text-silver-500">{page}</h2>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {CONTENT_KEYS.filter((k) => CONTENT[k].page === page).map((key) => {
              const def = CONTENT[key];
              const row = saved.get(key);
              return (
                <li key={key}>
                  <Link
                    href={`/admin/content/${key}`}
                    className="card-float group flex h-full flex-col rounded-[22px] p-5 transition duration-500 ease-premium hover:-translate-y-0.5"
                  >
                    <span className="flex items-start justify-between gap-3">
                      <span className="font-semibold text-ink-900">{def.label}</span>
                      <span className="text-sm font-semibold text-brand-700 transition group-hover:translate-x-0.5">Ubah →</span>
                    </span>
                    <span className="mt-1 flex-1 text-sm text-silver-600">{def.description}</span>
                    <span className="mt-4 text-xs">
                      {row ? (
                        <span className="font-medium text-emerald-700">
                          Diubah {formatEditedAt(row.updated_at, tz)}
                          {row.updated_by && names.get(row.updated_by) ? ` oleh ${names.get(row.updated_by)}` : ""}
                        </span>
                      ) : (
                        <span className="text-silver-500">Teks bawaan</span>
                      )}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <p className="text-sm text-silver-500">
        Kontak, link sosial media, dan negara rute diatur di <Link href="/admin/settings" className="font-semibold text-ink-800 underline-offset-4 hover:underline">Pengaturan</Link>.
      </p>
    </div>
  );
}
