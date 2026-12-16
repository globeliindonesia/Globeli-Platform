"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type ReviewState = { error?: string; ok?: boolean };

const PHONE_ERRORS: Record<string, string> = {
  not_pending: "Pengajuan sudah diproses atau dibatalkan pelanggan.",
  not_verified: "Nomor baru belum diverifikasi pelanggan.",
  phone_taken: "Nomor baru sudah terverifikasi di akun lain. Tolak pengajuan ini.",
};

/**
 * Approve or reject a customer's email or phone change (permission customers.manage; the DB
 * functions re-check it). Both requests were OTP-verified by the customer before they reached us.
 */
export async function reviewContactChange(_prev: ReviewState, formData: FormData): Promise<ReviewState> {
  await requirePermission("customers.manage");
  const id = String(formData.get("id") ?? "");
  const kind = String(formData.get("kind") ?? "");
  const decision = String(formData.get("decision") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: "Pengajuan tidak valid." };
  if (kind !== "email" && kind !== "phone") return { error: "Pengajuan tidak valid." };
  if (decision !== "approve" && decision !== "reject") return { error: "Pilihan tidak valid." };

  const supabase = await createClient();
  const args = { p_request_id: id, p_approve: decision === "approve" };
  const { error } =
    kind === "email" ? await supabase.rpc("review_email_change", args) : await supabase.rpc("review_phone_change", args);
  if (error) {
    const known = Object.keys(PHONE_ERRORS).find((k) => error.message.includes(k));
    if (known) return { error: PHONE_ERRORS[known] };
    console.error(`review_${kind}_change failed`, error.message);
    return { error: "Gagal menyimpan. Pengajuan mungkin sudah diproses." };
  }
  revalidatePath("/admin/customers");
  return { ok: true };
}
