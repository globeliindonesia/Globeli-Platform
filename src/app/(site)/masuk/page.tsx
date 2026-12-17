import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Tilt } from "@/components/motion";
import { IconCheck } from "@/components/site/icons";
import { getAccountKind, safeNextPath } from "@/lib/customer";
import { customerAuthEnabled, testLoginEnabled } from "@/lib/customer-auth";
import { REFERRAL_CODE_PATTERN } from "@/lib/loyalty-labels";
import { SITE } from "@/lib/site";
import { verificationConfig } from "@/lib/verification";
import { AuthPanel } from "./auth-panel";

export const metadata: Metadata = {
  title: "Masuk atau daftar",
  description: `Masuk atau buat akun ${SITE.brand} dengan email, nomor HP, Google, atau Facebook.`,
};

const ERRORS: Record<string, string> = {
  provider: "Metode masuk tidak dikenal.",
  start: "Belum bisa membuka halaman masuk. Silakan coba lagi.",
  callback: "Proses masuk tidak selesai. Silakan coba lagi.",
  staff: "Email ini dipakai untuk akun internal. Silakan masuk dengan akun Google atau Facebook lain.",
  method_password: "Akun ini terdaftar dengan email / nomor HP dan password. Silakan masuk dengan password Anda di bawah.",
  method_google: "Akun ini terdaftar lewat Google. Silakan masuk dengan Google.",
  method_facebook: "Akun ini terdaftar lewat Facebook. Silakan masuk dengan Facebook.",
  session: "Maaf, belum bisa masuk. Silakan coba lagi.",
  expired: "Langkah verifikasi sudah kedaluwarsa. Silakan ulangi.",
};

export default async function SignInPage({ searchParams }: PageProps<"/masuk">) {
  const { next: nextParam, error, ref: refParam, tab } = await searchParams;
  const ref = typeof refParam === "string" && REFERRAL_CODE_PATTERN.test(refParam.toUpperCase()) ? refParam.toUpperCase() : "";
  const next = safeNextPath(nextParam);
  // Only a shopper session skips this page; a CMS session is ignored here (separate login at /companyportal).
  if ((await getAccountKind()) === "customer") redirect(next);
  const message = typeof error === "string" ? ERRORS[error] : undefined;

  const config = verificationConfig();
  const server = customerAuthEnabled();

  return (
    <div className="surface-silver relative overflow-hidden">
      <div aria-hidden className="dot-grid absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)]" />
      <div className="relative mx-auto grid max-w-6xl items-start gap-10 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-14">
        <div data-reveal="left" className="lg:sticky lg:top-28">
          <Tilt max={6} className="rounded-[32px]">
            <div className="bg-brand-gradient relative overflow-hidden rounded-[32px] p-8 pb-24 text-white shadow-[0_50px_90px_-40px_rgba(240,90,0,0.75)] sm:p-12 sm:pb-28">
              <span
                aria-hidden
                className="pointer-events-none absolute -bottom-6 -right-4 select-none text-[6rem] font-bold leading-none text-transparent [-webkit-text-stroke:1.5px_rgba(255,255,255,0.28)]"
              >
                b&apos;O
              </span>
              <div className="lift-md">
                <p className="text-[11px] font-semibold uppercase tracking-[0.35em] text-white/85">{SITE.tagline}</p>
                <h2 className="mt-5 text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
                  Satu akun untuk semua belanja lintas negara.
                </h2>
              </div>
              <ul className="lift-sm mt-8 space-y-3.5 text-[15px] font-medium">
                {[
                  "Form Minta Beliin terisi otomatis",
                  "Pantau status setiap permintaan",
                  "Kumpulkan poin dan saldo belanja",
                  "Email dan nomor HP terverifikasi, akun lebih aman",
                ].map((t) => (
                  <li key={t} className="flex items-center gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-brand-600">
                      <IconCheck className="h-3.5 w-3.5" strokeWidth={2.6} />
                    </span>
                    {t}
                  </li>
                ))}
              </ul>
            </div>
          </Tilt>
        </div>

        <div data-reveal="right" className="mx-auto w-full max-w-xl">
          <AuthPanel
            initialTab={tab === "daftar" ? "daftar" : "masuk"}
            next={next}
            refCode={ref}
            message={message}
            loginReady={server && (config.email || config.phone)}
            testLogin={testLoginEnabled()}
            signupReady={server && config.email && config.phone}
          />
        </div>
      </div>
    </div>
  );
}
