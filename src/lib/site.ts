/** Brand and contact details used across the public website. */
export const SITE = {
  company: "Borderlink",
  brand: "b'OrderLink",
  tagline: "Shop Beyond Borders",
  /** Open routes for static copy (metadata etc.). Live pages read public.countries. Order: SG, TW, AU. */
  routes: ["Singapura", "Taiwan", "Australia", "Hong Kong", "Jepang"],
  description:
    "Barang yang sulit dicari atau telat masuk Indonesia? Kami belikan dari Singapura, Taiwan, Australia, Hong Kong, dan Jepang lalu kirim ke rumah Anda. Diaspora di luar negeri juga bisa minta beliin produk Indonesia. Harga all-in termasuk ongkir.",
} as const;

/** "Singapura, Taiwan, Australia, Hong Kong, dan Jepang" */
export function formatList(items: readonly string[]): string {
  return new Intl.ListFormat("id", { type: "conjunction" }).format(items);
}

/** wa.me link for a WhatsApp number from CMS > Pengaturan (digits only), or null. */
export function whatsappLink(number: string | null | undefined, message?: string): string | null {
  if (!number) return null;
  const text = message ? `?text=${encodeURIComponent(message)}` : "";
  return `https://wa.me/${number}${text}`;
}
