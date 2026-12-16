/** "Rp1.500.000" (no decimals). Client-safe. */
export function formatIDR(value: number | null | undefined): string {
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 })
    .format(value ?? 0)
    .replace(/\s/g, "");
}

/** "1.500.000", "Rp 1,500,000" or "1500000" → 1500000; null when not a whole positive amount. */
export function parseIDR(raw: unknown): number | null {
  if (typeof raw !== "string" && typeof raw !== "number") return null;
  const digits = String(raw).replace(/[^0-9]/g, "");
  if (!digits || digits.length > 13) return null;
  const n = Number(digits);
  return Number.isSafeInteger(n) ? n : null;
}

/** "1.234" */
export const formatNumber = (n: number) => new Intl.NumberFormat("id-ID").format(n);
