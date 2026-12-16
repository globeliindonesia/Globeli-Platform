"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { REQUEST_STATUSES } from "@/lib/requests";
import type { RequestStatus } from "@/types/database";

export type StatusFormState = { error?: string; ok?: boolean };

export async function updateRequestStatus(
  _prev: StatusFormState,
  formData: FormData,
): Promise<StatusFormState> {
  await requirePermission("requests");

  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "") as RequestStatus;
  const staffNotes = String(formData.get("staff_notes") ?? "").trim();

  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: "Permintaan tidak valid." };
  if (!REQUEST_STATUSES.includes(status)) return { error: "Status tidak valid." };
  if (staffNotes.length > 2000) return { error: "Catatan terlalu panjang." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("shopping_requests")
    .update({ status, staff_notes: staffNotes || null })
    .eq("id", id);

  if (error) return { error: "Gagal menyimpan. Coba lagi." };

  revalidatePath("/admin/requests", "layout");
  revalidatePath("/admin");
  return { ok: true };
}
