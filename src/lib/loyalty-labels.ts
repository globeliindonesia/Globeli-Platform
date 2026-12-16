/** Labels for the loyalty ledgers and statuses. Client-safe (no server imports). */

export const WALLET_KIND_LABELS: Record<string, string> = {
  referral_signup: "Bonus referral (daftar)",
  referral_purchase: "Bonus referral (belanja pertama)",
  order_payment: "Dipakai untuk pesanan",
  order_refund: "Pengembalian saldo",
  withdrawal: "Pencairan",
  withdrawal_refund: "Pencairan dibatalkan",
  adjustment: "Penyesuaian oleh tim",
};

export const POINT_KIND_LABELS: Record<string, string> = {
  purchase: "Poin pesanan",
  redemption: "Tukar hadiah",
  redemption_refund: "Poin dikembalikan",
  adjustment: "Penyesuaian oleh tim",
};

export const REWARD_CATEGORIES = ["voucher", "pulsa", "paket_data", "lainnya"] as const;
export type RewardCategory = (typeof REWARD_CATEGORIES)[number];
export const REWARD_CATEGORY_LABELS: Record<string, string> = {
  voucher: "Voucher",
  pulsa: "Pulsa",
  paket_data: "Paket data",
  lainnya: "Lainnya",
};

export const REDEMPTION_STATUS: Record<string, { label: string; style: string }> = {
  pending: { label: "Diproses", style: "bg-amber-100 text-amber-800" },
  fulfilled: { label: "Terkirim", style: "bg-emerald-100 text-emerald-800" },
  rejected: { label: "Dibatalkan", style: "bg-silver-100 text-silver-600" },
};

export const WITHDRAWAL_STATUS: Record<string, { label: string; style: string }> = {
  pending: { label: "Diproses", style: "bg-amber-100 text-amber-800" },
  paid: { label: "Sudah ditransfer", style: "bg-emerald-100 text-emerald-800" },
  rejected: { label: "Ditolak", style: "bg-red-100 text-red-700" },
};

export const WITHDRAWAL_METHODS = { bank: "Rekening bank", ewallet: "E-wallet" } as const;

/** Messages for errors raised by the loyalty database functions (raise exception '<key>'). */
export const LOYALTY_ERRORS: Record<string, string> = {
  not_customer: "Silakan masuk dengan akun pembeli.",
  disabled: "Program referral sedang tidak aktif.",
  already_referred: "Anda sudah memakai kode referral.",
  not_new: "Kode referral hanya untuk akun baru (maksimal 30 hari dan belum pernah belanja).",
  invalid_code: "Kode referral tidak ditemukan.",
  own_code: "Itu kode Anda sendiri. Pakai kode dari teman.",
  reward_unavailable: "Hadiah ini sedang tidak tersedia.",
  out_of_stock: "Stok hadiah habis.",
  phone_required: "Isi nomor HP tujuan dengan benar.",
  not_enough_points: "Poin Anda belum cukup.",
  no_purchase_yet: "Saldo bisa dicairkan setelah Anda menyelesaikan pembelian pertama.",
  below_minimum: "Jumlah di bawah minimum pencairan.",
  not_enough_balance: "Saldo tidak cukup.",
  pending_exists: "Masih ada pencairan yang sedang diproses.",
  not_found: "Pesanan tidak ditemukan.",
  not_quoted: "Penawaran ini sudah tidak bisa diubah.",
  quote_expired: "Penawaran sudah kedaluwarsa. Minta penawaran baru lewat chat.",
  not_pending: "Sudah diproses sebelumnya.",
  negative_balance: "Saldo atau poin tidak boleh minus.",
  invalid: "Isi jumlah dan catatan.",
  forbidden: "Anda tidak punya akses untuk ini.",
};

/** Maps a Supabase RPC error to an Indonesian message. */
export function loyaltyError(message: string | undefined, fallback = "Gagal. Silakan coba lagi."): string {
  if (!message) return fallback;
  const key = Object.keys(LOYALTY_ERRORS).find((k) => message.includes(k));
  return key ? LOYALTY_ERRORS[key] : fallback;
}

export const REFERRAL_CODE_PATTERN = /^BL[A-Z0-9]{6}$/;
export const REFERRAL_COOKIE = "bl_ref";
