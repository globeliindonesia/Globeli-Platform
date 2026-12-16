"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type ReviewState = { error?: string; ok?: boolean };

/** Approve or reject a customer's email change (admin only; the DB function re-checks the role). */
export async function reviewEmailChange(_prev: ReviewState, formData: FormData): Promise<ReviewState> {
  await requirePermission("customers.manage");
  const id = String(formData.get("id") ?? "");
  const decision = String(formData.get("decision") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: "Pengajuan tidak valid." };
  if (decision !== "approve" && decision !== "reject") return { error: "Pilihan tidak valid." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("review_email_change", { p_request_id: id, p_approve: decision === "approve" });
  if (error) {
    console.error("review_email_change failed", error.message);
    return { error: "Gagal menyimpan. Pengajuan mungkin sudah diproses." };
  }
  revalidatePath("/admin/customers");
  return { ok: true };
}
