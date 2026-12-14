import { formatPhone } from "@/lib/intl-formats";
import type { Inquiry } from "@/types/database";

export const INQUIRY_STATUSES = ["new", "in_progress", "closed"] as const satisfies readonly Inquiry["status"][];

export const INQUIRY_STATUS_LABELS: Record<Inquiry["status"], string> = {
  new: "Baru",
  in_progress: "Sedang ditangani",
  closed: "Selesai",
};

export const INQUIRY_STATUS_STYLES: Record<Inquiry["status"], string> = {
  new: "bg-brand-100 text-brand-700",
  in_progress: "bg-sky-100 text-sky-800",
  closed: "bg-silver-200 text-ink-800",
};

export function contactText(q: Pick<Inquiry, "contact" | "contact_channel">) {
  return q.contact_channel === "whatsapp" ? `WhatsApp ${formatPhone(q.contact)}` : q.contact;
}
