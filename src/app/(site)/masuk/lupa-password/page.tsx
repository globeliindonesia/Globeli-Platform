import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Eyebrow } from "@/components/site/ui";
import { getAccountKind } from "@/lib/customer";
import { customerAuthEnabled } from "@/lib/customer-auth";
import { verificationConfig } from "@/lib/verification";
import { ResetStartForm } from "./reset-start-form";

export const metadata: Metadata = { title: "Lupa password", robots: { index: false, follow: false } };

export default async function ForgotPasswordPage() {
  if ((await getAccountKind()) === "customer") redirect("/akun");
  const config = verificationConfig();
  const ready = customerAuthEnabled() && (config.email || config.phone);

  return (
    <div className="surface-silver">
      <div className="mx-auto max-w-xl px-5 py-14 sm:px-8 sm:py-20">
        <div data-reveal>
          <Eyebrow align="left">Lupa password</Eyebrow>
          <h1 className="font-display mt-3 text-3xl font-bold text-ink-900 sm:text-4xl">
            Buat <span className="text-gradient-brand">password baru</span>.
          </h1>
          <p className="mt-3 text-silver-600">
            Masukkan email atau nomor HP akun Anda. Kami kirim kode 6 angka untuk memastikan itu Anda, lalu Anda bisa membuat password baru.
          </p>
          <p className="mt-2 text-sm text-silver-500">Akun yang dibuat lewat Google atau Facebook tidak memakai password: masuk saja dengan tombol Google / Facebook.</p>
        </div>
        <div className="mt-10" data-reveal>
          <ResetStartForm ready={ready} />
        </div>
      </div>
    </div>
  );
}
