/** Brand and contact details used across the public website. */
export const SITE = {
  company: "Borderlink",
  brand: "b'OrderLink",
  tagline: "Shop Beyond Borders",
  /** Open routes for static copy (metadata etc.). Live pages read public.countries. Order: SG, TW, AU. */
  routes: ["Singapura", "Taiwan", "Australia"],
  description:
    "Barang yang sulit dicari atau telat masuk Indonesia? Kami belikan dari Singapura, Taiwan, dan Australia lalu kirim ke rumah Anda. Diaspora di luar negeri juga bisa titip beli produk Indonesia. Harga all-in termasuk ongkir.",
  /**
   * Contact details. Leave null until the real ones are known: the site hides
   * anything that is not set. WhatsApp in international format without "+",
   * e.g. "6281234567890".
   */
  whatsapp: null as string | null,
  email: null as string | null,
  instagram: null as string | null,
} as const;

/** "Singapura, Taiwan, dan Australia" */
export function formatList(items: readonly string[]): string {
  return new Intl.ListFormat("id", { type: "conjunction" }).format(items);
}

export function whatsappLink(message?: string): string | null {
  if (!SITE.whatsapp) return null;
  const text = message ? `?text=${encodeURIComponent(message)}` : "";
  return `https://wa.me/${SITE.whatsapp}${text}`;
}
