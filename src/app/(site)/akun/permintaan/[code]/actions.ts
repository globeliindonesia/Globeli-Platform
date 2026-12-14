"use server";

import { createClient } from "@/lib/supabase/server";
import { getCustomerId } from "@/lib/customer";
import type { RequestMessage } from "@/types/database";

/** Customer writes in the chat of their own request (RLS checks ownership). */
export async function sendCustomerMessage(requestId: string, body: string): Promise<{ error?: string; message?: RequestMessage }> {
  const userId = await getCustomerId();
  if (!userId) return { error: "Sesi Anda berakhir. Silakan masuk lagi." };
  const text = typeof body === "string" ? body.trim() : "";
  if (!text || text.length > 2000) return { error: "Pesan 1–2000 karakter." };
  if (typeof requestId !== "string") return { error: "Permintaan tidak ditemukan." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("request_messages")
    .insert({ request_id: requestId, sender_role: "customer", sender_id: userId, body: text })
    .select("*")
    .single();
  if (error) {
    console.error("sendCustomerMessage failed", error.message);
    return { error: "Pesan belum terkirim. Silakan coba lagi." };
  }
  return { message: data };
}
