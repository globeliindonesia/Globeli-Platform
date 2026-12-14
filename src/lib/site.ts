/** Brand and contact details used across the public website. */
export const SITE = {
  company: "Borderlink",
  brand: "b'OrderLink",
  tagline: "Shop Beyond Borders",
  description:
    "Belanja dari Taiwan dan Singapura ke Indonesia, atau kirim barang Indonesia ke diaspora di luar negeri. Harga all-in termasuk ongkir, dibelikan dan dikirim oleh tim Borderlink.",
  /**
   * Contact details. Leave null until the real ones are known: the site hides
   * anything that is not set. WhatsApp in international format without "+",
   * e.g. "6281234567890".
   */
  whatsapp: null as string | null,
  email: null as string | null,
  instagram: null as string | null,
} as const;

export function whatsappLink(message?: string): string | null {
  if (!SITE.whatsapp) return null;
  const text = message ? `?text=${encodeURIComponent(message)}` : "";
  return `https://wa.me/${SITE.whatsapp}${text}`;
}
