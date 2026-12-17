"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth";
import { CONTENT, isContentKey, mergeContent, validateContent } from "@/lib/content/schema";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database";

export type ContentResult = { ok?: string; error?: string; data?: Record<string, unknown> };

const MAX_BYTES = 90_000;

/** Every public page can show content (footer, SEO), so refresh the whole site. */
function refreshSite() {
  revalidatePath("/", "layout");
}

export async function saveContent(key: string, raw: unknown): Promise<ContentResult> {
  await requirePermission("content");
  if (!isContentKey(key)) return { error: "Bagian tidak dikenal." };
  const result = validateContent(key, raw);
  if ("error" in result) return { error: result.error };
  if (JSON.stringify(result.data).length > MAX_BYTES) return { error: "Teks terlalu panjang untuk disimpan." };

  const supabase = await createClient();
  const { error } = await supabase.from("site_content").upsert({ key, data: result.data as NonNullable<Json> });
  if (error) {
    console.error("saveContent", error.message);
    return { error: "Gagal menyimpan. Coba lagi." };
  }
  refreshSite();
  return { ok: "Tersimpan. Website sudah diperbarui.", data: result.data };
}

/** Back to the default copy from schema.ts: delete the row (the trigger keeps the old version in history). */
export async function resetContent(key: string): Promise<ContentResult> {
  await requirePermission("content");
  if (!isContentKey(key)) return { error: "Bagian tidak dikenal." };
  const supabase = await createClient();
  const { error } = await supabase.from("site_content").delete().eq("key", key);
  if (error) {
    console.error("resetContent", error.message);
    return { error: "Gagal mengembalikan teks bawaan. Coba lagi." };
  }
  refreshSite();
  return { ok: "Teks bawaan dipakai lagi. Versi sebelumnya tersimpan di riwayat.", data: CONTENT[key].defaults };
}

export async function restoreVersion(key: string, versionId: string): Promise<ContentResult> {
  await requirePermission("content");
  if (!isContentKey(key)) return { error: "Bagian tidak dikenal." };
  if (!/^[0-9a-f-]{36}$/i.test(versionId)) return { error: "Versi tidak ditemukan." };
  const supabase = await createClient();
  const { data: version } = await supabase
    .from("site_content_history")
    .select("data")
    .eq("id", versionId)
    .eq("key", key)
    .maybeSingle();
  if (!version) return { error: "Versi tidak ditemukan." };

  // Fields added to the schema after this version was saved get their default.
  const data = mergeContent(key, version.data) as Record<string, unknown>;
  const { error } = await supabase.from("site_content").upsert({ key, data: data as NonNullable<Json> });
  if (error) {
    console.error("restoreVersion", error.message);
    return { error: "Gagal memulihkan versi. Coba lagi." };
  }
  refreshSite();
  return { ok: "Versi dipulihkan. Website sudah diperbarui.", data };
}
