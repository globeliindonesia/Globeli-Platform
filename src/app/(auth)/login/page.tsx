import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Login" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next } = await searchParams;

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-600 text-lg font-bold text-white">
            G
          </div>
          <h1 className="text-2xl font-semibold text-slate-900">Globeli CMS</h1>
          <p className="mt-1 text-sm text-slate-500">
            Masuk untuk mengelola konten platform
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <LoginForm next={typeof next === "string" ? next : "/admin"} />
        </div>
        <p className="mt-6 text-center text-xs text-slate-400">
          Akun dibuat oleh admin. Hubungi admin jika belum punya akses.
        </p>
      </div>
    </main>
  );
}
