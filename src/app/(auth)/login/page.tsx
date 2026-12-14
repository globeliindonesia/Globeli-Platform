import type { Metadata } from "next";
import Image from "next/image";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Login" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next } = await searchParams;

  return (
    <main className="flex min-h-screen items-center justify-center surface-silver px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <Image
            src="/brand/logo-full.png"
            alt="b'OrderLink"
            width={1200}
            height={218}
            priority
            className="mx-auto mb-8 h-14 w-auto"
          />
          <h1 className="text-2xl font-bold text-ink-900">Masuk ke CMS</h1>
          <p className="mt-1 text-sm text-slate-500">
            Masuk untuk mengelola konten platform
          </p>
        </div>
        <div className="rounded-3xl border border-silver-200 bg-white p-7 shadow-[0_30px_60px_-30px_rgba(22,22,23,0.3)]">
          <LoginForm next={typeof next === "string" ? next : "/admin"} />
        </div>
        <p className="mt-6 text-center text-xs text-slate-400">
          Akun dibuat oleh admin. Hubungi admin jika belum punya akses.
        </p>
      </div>
    </main>
  );
}
