import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Tilt } from "@/components/motion";
import { IconCheck } from "@/components/site/icons";
import { Eyebrow } from "@/components/site/ui";
import { getAccountKind, safeNextPath } from "@/lib/customer";
import { SITE } from "@/lib/site";
import { signInWithProvider, signOutCustomer } from "./actions";

export const metadata: Metadata = {
  title: "Masuk",
  description: `Masuk ke akun ${SITE.brand} dengan Google atau Facebook.`,
};

const ERRORS: Record<string, string> = {
  provider: "Metode masuk tidak dikenal.",
  start: "Belum bisa membuka halaman masuk. Silakan coba lagi.",
  callback: "Proses masuk tidak selesai. Silakan coba lagi.",
};

export default async function SignInPage({ searchParams }: PageProps<"/masuk">) {
  const { next: nextParam, error } = await searchParams;
  const next = safeNextPath(nextParam);
  const kind = await getAccountKind();
  if (kind === "customer") redirect(next);
  if (kind === "staff") return <StaffSession />;
  const message = typeof error === "string" ? ERRORS[error] : undefined;

  return (
    <div className="surface-silver relative overflow-hidden">
      <div aria-hidden className="dot-grid absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)]" />
      <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 py-16 sm:px-8 sm:py-24 lg:grid-cols-2">
        <div data-reveal="left">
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
                  "Form titip beli terisi otomatis",
                  "Pantau status setiap permintaan",
                  "Alamat dan nomor HP tersimpan aman",
                ].map((t) => (
                  <li key={t} className="flex items-center gap-3">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-brand-600">
                      <IconCheck className="h-3.5 w-3.5" strokeWidth={2.6} />
                    </span>
                    {t}
                  </li>
                ))}
              </ul>
            </div>
          </Tilt>
        </div>

        <div data-reveal="right" className="card-float mx-auto w-full max-w-md rounded-[32px] p-8 sm:p-10">
          <Eyebrow align="left">Akun</Eyebrow>
          <h1 className="mt-5 text-3xl font-bold tracking-tight text-ink-900">Masuk atau daftar</h1>
          <p className="mt-2 text-silver-600">Cukup satu klik. Akun dibuat otomatis saat pertama kali masuk.</p>

          {message && (
            <p role="alert" className="mt-6 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
              {message}
            </p>
          )}

          <form action={signInWithProvider} className="mt-8 space-y-3">
            <input type="hidden" name="next" value={next} />
            <button
              name="provider"
              value="google"
              className="group flex w-full items-center justify-center gap-3 rounded-2xl border border-silver-300 bg-white px-5 py-4 text-[15px] font-semibold text-ink-900 transition duration-500 ease-premium hover:-translate-y-0.5 hover:border-silver-400 hover:shadow-[0_18px_40px_-22px_rgba(22,22,23,0.45)] active:scale-[0.99]"
            >
              <GoogleLogo />
              Lanjutkan dengan Google
            </button>
            <button
              name="provider"
              value="facebook"
              className="flex w-full items-center justify-center gap-3 rounded-2xl bg-[#1877F2] px-5 py-4 text-[15px] font-semibold text-white transition duration-500 ease-premium hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-20px_rgba(24,119,242,0.8)] active:scale-[0.99]"
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden>
                <path d="M13.5 21.9v-7.7h2.6l.4-3h-3V9.3c0-.9.3-1.5 1.5-1.5h1.6V5.1c-.3 0-1.2-.1-2.3-.1-2.3 0-3.9 1.4-3.9 4v2.2H7.8v3h2.6v7.7C5.7 21.2 2 17.1 2 12.1 2 6.5 6.5 2 12 2s10 4.5 10 10.1c0 5-3.7 9.1-8.5 9.8Z" />
              </svg>
              Lanjutkan dengan Facebook
            </button>
          </form>

          <p className="mt-8 text-xs leading-relaxed text-silver-500">
            Dengan masuk, Anda menyetujui{" "}
            <Link href="/syarat-ketentuan" className="font-semibold text-ink-800 underline underline-offset-4">
              syarat &amp; ketentuan
            </Link>{" "}
            {SITE.company}. Kami hanya memakai nama dan email dari akun Anda.
          </p>
        </div>
      </div>
    </div>
  );
}

function GoogleLogo() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
      <path fill="#4285F4" d="M22.6 12.2c0-.8-.1-1.5-.2-2.2H12v4.2h5.9a5 5 0 0 1-2.2 3.3v2.7h3.6c2.1-1.9 3.3-4.8 3.3-8Z" />
      <path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.7c-1 .7-2.2 1-3.7 1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.8A11 11 0 0 0 12 23Z" />
      <path fill="#FBBC05" d="M5.8 14.1a6.6 6.6 0 0 1 0-4.2V7.1H2.1a11 11 0 0 0 0 9.8l3.7-2.8Z" />
      <path fill="#EA4335" d="M12 5.4c1.6 0 3 .6 4.2 1.6l3.1-3.1A11 11 0 0 0 2.1 7.1l3.7 2.8C6.7 7.3 9.1 5.4 12 5.4Z" />
    </svg>
  );
}

/** A CMS staff session is open: shopper accounts are separate, so offer the CMS or signing out. */
function StaffSession() {
  return (
    <div className="surface-silver">
      <div className="mx-auto max-w-lg px-5 py-20 sm:py-28">
        <div data-reveal className="card-float rounded-[32px] p-8 text-center sm:p-10">
          <Eyebrow>Akun staf</Eyebrow>
          <h1 className="mt-5 text-2xl font-bold text-ink-900">Anda sedang masuk sebagai staf CMS.</h1>
          <p className="mt-3 text-sm leading-relaxed text-silver-600">
            Akun staf hanya untuk mengelola website. Untuk belanja, keluar dulu lalu masuk dengan akun pembeli (Google atau
            Facebook), atau pesan sebagai tamu.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/admin" className="btn-primary">
              Buka CMS
            </Link>
            <form action={signOutCustomer}>
              <button className="btn-secondary">Keluar dari akun staf</button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
