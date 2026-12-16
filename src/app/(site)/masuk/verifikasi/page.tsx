import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Eyebrow } from "@/components/site/ui";
import { getAccountKind } from "@/lib/customer";
import { getAccountContacts, readPendingStep } from "@/lib/customer-auth";
import { formatPhone } from "@/lib/intl-formats";
import { verificationConfig } from "@/lib/verification";
import { CancelStepButton, NewPasswordForm, StepOtpCard } from "./step-forms";

export const metadata: Metadata = { title: "Verifikasi", robots: { index: false, follow: false } };

/**
 * The code step of registration, password sign-in and "Lupa password". Who is verifying comes
 * only from the signed step cookie (src/lib/customer-auth.ts).
 */
export default async function StepVerifyPage() {
  if ((await getAccountKind()) === "customer") redirect("/akun");
  const step = await readPendingStep();
  if (!step) redirect("/masuk?error=expired");
  const config = verificationConfig();
  const show = (channel: "email" | "phone", target: string) => (channel === "email" ? target : formatPhone(target));

  let eyebrow = "Verifikasi";
  let title: React.ReactNode;
  let intro: string;
  let body: React.ReactNode;
  let cancel = "Batal";

  if (step.k === "signup") {
    const acc = await getAccountContacts(step.u);
    if (!acc) redirect("/masuk?error=expired");
    const phone = acc.phones[0];
    const first = acc.customer.full_name?.split(" ")[0] || "Kak";
    eyebrow = "Langkah terakhir";
    title = (
      <>
        Verifikasi akun Anda, <span className="text-gradient-brand">{first}</span>.
      </>
    );
    intro = "Masukkan kode 6 angka yang kami kirim ke email dan nomor HP Anda. Setelah keduanya terverifikasi, Anda langsung masuk.";
    cancel = "Salah email atau nomor? Daftar ulang";
    body = (
      <>
        <StepOtpCard
          channel="email"
          title="Email"
          target={acc.customer.email ?? "-"}
          verified={Boolean(acc.customer.email_verified_at)}
          available={config.email}
          autoSend
        />
        {phone && (
          <StepOtpCard
            channel="phone"
            title="Nomor HP"
            target={formatPhone(phone.phone)}
            verified={Boolean(phone.verified_at)}
            available={config.phone}
          />
        )}
      </>
    );
  } else if (step.k === "login") {
    eyebrow = "Masuk";
    title = (
      <>
        Satu langkah lagi untuk <span className="text-gradient-brand">masuk</span>.
      </>
    );
    intro =
      step.c === "email"
        ? "Kami kirim kode 6 angka ke email Anda. Masukkan kodenya untuk masuk."
        : "Pilih kirim lewat WhatsApp atau SMS, lalu masukkan kode 6 angka untuk masuk.";
    cancel = "Pakai akun lain";
    body = (
      <StepOtpCard
        channel={step.c}
        title={step.c === "email" ? "Kode masuk dikirim ke email" : "Kode masuk dikirim ke nomor HP"}
        target={show(step.c, step.t)}
        verified={false}
        available={config[step.c]}
        autoSend={step.c === "email"}
      />
    );
  } else {
    eyebrow = "Lupa password";
    title = step.v ? (
      <>
        Buat <span className="text-gradient-brand">password baru</span>.
      </>
    ) : (
      <>
        Konfirmasi bahwa ini <span className="text-gradient-brand">akun Anda</span>.
      </>
    );
    intro = step.v
      ? "Kode benar. Buat password baru, lalu Anda langsung masuk."
      : step.c === "email"
        ? "Kami kirim kode 6 angka ke email Anda."
        : "Pilih kirim lewat WhatsApp atau SMS, lalu masukkan kode 6 angka.";
    body = step.v ? (
      <NewPasswordForm />
    ) : (
      <StepOtpCard
        channel={step.c}
        title={step.c === "email" ? "Kode dikirim ke email" : "Kode dikirim ke nomor HP"}
        target={show(step.c, step.t)}
        verified={false}
        available={config[step.c]}
        autoSend={step.c === "email"}
      />
    );
  }

  return (
    <div className="surface-silver">
      <div className="mx-auto max-w-2xl px-5 py-14 sm:px-8 sm:py-20">
        <div data-reveal>
          <Eyebrow align="left">{eyebrow}</Eyebrow>
          <h1 className="font-display mt-3 text-3xl font-bold text-ink-900 sm:text-4xl">{title}</h1>
          <p className="mt-3 max-w-xl text-silver-600">{intro}</p>
        </div>
        <div className="mt-10 space-y-4" data-reveal>
          {body}
        </div>
        <p className="mt-8 text-sm text-silver-500">
          Kode berlaku 10 menit. Tidak menerima kode? Periksa folder spam, atau kirim ulang setelah 60 detik.
        </p>
        <p className="mt-4 text-sm">
          <CancelStepButton label={cancel} tab={step.k === "signup" ? "daftar" : "masuk"} />
        </p>
      </div>
    </div>
  );
}
