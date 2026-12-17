import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getStaff } from "@/lib/auth";
import { IChat, IShield, IUsers } from "@/components/portal/icons";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Masuk · Company Portal", robots: { index: false, follow: false } };

const POINTS = [
  { icon: IUsers, title: "Satu tempat untuk tim", text: "Kabar kantor, story, dan daftar pegawai per posisi." },
  { icon: IChat, title: "Chat kerja", text: "Pesan pribadi dan grup, balas pesan, mention, kirim file." },
  { icon: IShield, title: "Akses sesuai peran", text: "Setiap akun hanya membuka bagian yang diizinkan pimpinan." },
];

export default async function LoginPage({ searchParams }: PageProps<"/companyportal">) {
  const { next } = await searchParams;
  if (await getStaff()) redirect("/admin");

  return (
    <main className="surface-silver relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-10">
      <div aria-hidden className="dot-grid pointer-events-none absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)]" />
      <div className="page-enter relative grid w-full max-w-4xl items-center gap-10 lg:grid-cols-[1.1fr_1fr]">
        <section className="hidden lg:block">
          <Image src="/brand/logo-wordmark-header.png" alt="b'OrderLink" width={1200} height={193} priority className="h-8 w-auto" />
          <p className="mt-8 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.35em] text-silver-500">
            <span className="h-px w-8 bg-gradient-to-r from-brand-400 to-brand-600" />
            Company Portal
          </p>
          <h1 className="mt-4 text-4xl font-bold leading-tight text-ink-900">
            Ruang kerja internal <span className="text-gradient-brand">b&apos;OrderLink</span>.
          </h1>
          <ul className="mt-8 space-y-4">
            {POINTS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white text-brand-600 ring-1 ring-silver-200">
                  <Icon className="h-5 w-5" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-ink-900">{title}</span>
                  <span className="block text-sm text-silver-600">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="mx-auto w-full max-w-sm">
          <div className="mb-8 text-center lg:hidden">
            <Image src="/brand/logo-wordmark-header.png" alt="b'OrderLink" width={1200} height={193} priority className="mx-auto h-8 w-auto" />
            <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.35em] text-silver-500">Company Portal</p>
          </div>
          <div className="card-float rounded-[28px] p-7">
            <h2 className="text-xl font-bold text-ink-900">Masuk ke Company Portal</h2>
            <p className="mt-1 mb-6 text-sm text-silver-600">Pakai ID pegawai (mis. BL-0001) atau email kantor, lalu password Anda.</p>
            <LoginForm next={typeof next === "string" ? next : "/admin"} />
          </div>
          <p className="mt-6 text-center text-xs leading-relaxed text-silver-500">
            Khusus pegawai. Akun dibuat oleh Founder / Co-Founder.
            <br />
            Lupa password? Minta pimpinan mengatur ulang.{" "}
            <Link href="/masuk" className="font-semibold text-ink-800 underline underline-offset-4">
              Pelanggan masuk di sini
            </Link>
          </p>
        </section>
      </div>
    </main>
  );
}
