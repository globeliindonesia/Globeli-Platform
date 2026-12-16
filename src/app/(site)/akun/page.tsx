import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { IconArrowRight } from "@/components/site/icons";
import { Eyebrow } from "@/components/site/ui";
import { createClient } from "@/lib/supabase/server";
import { getCountries } from "@/lib/countries";
import { getCustomerProfile } from "@/lib/customer";
import { REQUEST_STATUS_LABELS, STATUS_STYLES } from "@/lib/requests";
import type { RequestItem } from "@/types/database";
import { signOutCustomer } from "../masuk/actions";
import { verificationConfig } from "@/lib/verification";
import { getLoyaltySettings, getMyLoyalty } from "@/lib/loyalty";
import { formatIDR } from "@/lib/money";
import { AccountNav } from "./account-nav";
import { ContactSettings } from "./contact-settings";
import { ProfileEditor, VerifiedBadge } from "./profile-editor";

export const metadata: Metadata = { title: "Akun saya", robots: { index: false, follow: false } };

export default async function AccountPage() {
  const profile = await getCustomerProfile();
  if (!profile) redirect("/masuk?next=/akun");
  const { customer, phones, addresses } = profile;
  if (!customer.profile_completed_at) redirect("/akun/lengkapi");

  const supabase = await createClient();
  const [loyalty, loyaltySettings, countries, { data: pendingEmail }, { data: pendingPhone }, { data: requests }] = await Promise.all([
    getMyLoyalty(),
    getLoyaltySettings(),
    getCountries(),
    supabase
      .from("email_change_requests")
      .select("new_email, created_at")
      .eq("customer_id", customer.id)
      .eq("status", "pending")
      .maybeSingle(),
    supabase
      .from("phone_change_requests")
      .select("new_phone, created_at")
      .eq("customer_id", customer.id)
      .eq("status", "pending")
      .maybeSingle(),
    supabase
      .from("shopping_requests")
      .select("code, status, created_at, origin_country, destination_country, items, shipping_method, quoted_total_idr")
      .eq("user_id", customer.id)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const countryName = (code: string) => countries.find((c) => c.code === code)?.name ?? code;
  const initial = (customer.full_name || customer.email || "?").trim().charAt(0).toUpperCase();
  const unverified = !customer.email_verified_at || phones.some((p) => !p.verified_at);

  return (
    <div className="surface-silver">
      <div className="mx-auto max-w-6xl px-5 py-14 sm:px-8 sm:py-20">
        <div data-reveal className="flex flex-wrap items-center justify-between gap-6">
          <div className="flex min-w-0 items-center gap-5">
            <span className="relative h-20 w-20 shrink-0 overflow-hidden rounded-full ring-4 ring-white shadow-[0_20px_40px_-18px_rgba(22,22,23,0.55)]">
              {customer.avatar_url ? (
                <Image src={customer.avatar_url} alt="" fill unoptimized sizes="80px" className="object-cover" />
              ) : (
                <span className="bg-brand-gradient font-display flex h-full w-full items-center justify-center text-3xl font-bold text-white">
                  {initial}
                </span>
              )}
            </span>
            <div className="min-w-0">
              <Eyebrow align="left">Akun saya</Eyebrow>
              <h1 className="font-display mt-2 text-3xl font-bold text-ink-900 sm:text-4xl">
                Halo, <span className="text-gradient-brand">{customer.full_name?.split(" ")[0] || "Kak"}</span>.
              </h1>
              {customer.bio && <p className="mt-1 max-w-xl text-sm text-silver-600">{customer.bio}</p>}
            </div>
          </div>
          <form action={signOutCustomer}>
            <button className="btn-secondary">Keluar</button>
          </form>
        </div>

        <div data-reveal className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-[22px] bg-white/80 px-5 py-4 ring-1 ring-silver-200 backdrop-blur">
          <span className="flex items-center gap-2 text-sm text-ink-700">
            Email <VerifiedBadge verified={Boolean(customer.email_verified_at)} />
          </span>
          {phones.map((p) => (
            <span key={p.id} className="flex items-center gap-2 text-sm text-ink-700">
              {p.is_primary ? "HP utama" : "HP cadangan"} <VerifiedBadge verified={Boolean(p.verified_at)} />
            </span>
          ))}
          <span className="text-sm text-silver-600">{addresses.length} alamat tersimpan</span>
          {unverified && (
            <Link href="/akun/verifikasi?next=/akun" className="btn-accent ml-auto">
              Verifikasi sekarang
              <IconArrowRight className="h-4 w-4" />
            </Link>
          )}
        </div>

        <AccountNav active="/akun" loyalty={loyalty} pointValue={loyaltySettings.point_value_idr} />

        <div className="mt-10 grid gap-8 lg:grid-cols-[1.35fr_1fr]">
          <div className="space-y-8">
            <section data-reveal className="card-float rounded-[28px] p-6 sm:p-9">
              <h2 className="font-display mb-8 text-2xl font-bold text-ink-900">Kontak & keamanan</h2>
              <ContactSettings
                email={customer.email ?? ""}
                emailVerified={Boolean(customer.email_verified_at)}
                pendingEmail={pendingEmail && { value: pendingEmail.new_email, created_at: pendingEmail.created_at }}
                pendingPhone={pendingPhone && { value: pendingPhone.new_phone, created_at: pendingPhone.created_at }}
                provider={customer.signup_provider ?? "email"}
                phones={phones.map((p) => ({ id: p.id, phone: p.phone, primary: p.is_primary, verified: Boolean(p.verified_at) }))}
                config={verificationConfig()}
              />
            </section>
            <section data-reveal className="card-float rounded-[28px] p-6 sm:p-9">
              <h2 className="font-display mb-8 text-2xl font-bold text-ink-900">Profil & alamat</h2>
              <ProfileEditor mode="edit" customer={customer} phones={phones} addresses={addresses} />
            </section>
          </div>

          <section data-reveal style={{ "--reveal-delay": "120ms" } as React.CSSProperties} className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold tracking-tight text-ink-900">Riwayat pesanan</h2>
              <Link href="/minta-beliin" className="text-sm font-semibold text-brand-600 hover:text-brand-700">
                + Baru
              </Link>
            </div>
            {requests && requests.length > 0 ? (
              <ul className="space-y-3">
                {requests.map((r) => {
                  const items = (r.items as unknown as RequestItem[]) ?? [];
                  return (
                    <li key={r.code}>
                      <Link
                        href={`/akun/permintaan/${r.code}`}
                        className="card-float block rounded-[22px] p-5 transition duration-500 ease-premium hover:-translate-y-0.5 hover:shadow-[0_30px_60px_-36px_rgba(22,22,23,0.45)]"
                      >
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-mono text-sm font-semibold text-ink-900">{r.code}</span>
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_STYLES[r.status]}`}>
                          {REQUEST_STATUS_LABELS[r.status]}
                        </span>
                      </div>
                      <p className="mt-3 line-clamp-1 font-semibold text-ink-800">
                        {items.map((i) => i.name).join(", ") || "Barang"}
                      </p>
                      <p className="mt-1 text-xs text-silver-600">
                        {countryName(r.origin_country)} → {countryName(r.destination_country)} ·{" "}
                        {r.shipping_method === "handcarry" ? "Handcarry" : "Ekspedisi"} ·{" "}
                        {new Date(r.created_at).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })}
                      </p>
                      {r.status === "quoted" ? (
                        <p className="mt-3 text-xs font-semibold text-amber-700">
                          Penawaran {formatIDR(r.quoted_total_idr)} menunggu persetujuan Anda →
                        </p>
                      ) : (
                        <p className="mt-3 text-xs font-semibold text-brand-600">
                          {r.quoted_total_idr ? `${formatIDR(r.quoted_total_idr)} · ` : ""}Lihat detail & chat →
                        </p>
                      )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="rounded-[22px] border-2 border-dashed border-silver-300 p-8 text-center">
                <p className="font-semibold text-ink-800">Belum ada pesanan.</p>
                <p className="mt-1 text-sm text-silver-600">
                  Pesanan dari akun ini muncul di sini, termasuk pesanan tamu dengan email atau nomor HP utama yang sudah
                  terverifikasi.
                </p>
                <Link href="/minta-beliin" className="btn-accent mt-5">
                  Mau Beli Apa?
                  <IconArrowRight className="h-4 w-4" />
                </Link>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
