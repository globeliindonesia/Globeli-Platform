import type { Metadata } from "next";
import { signOut } from "@/app/actions/auth";

export const metadata: Metadata = { title: "Tidak ada akses" };

export default function NoAccessPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="max-w-sm rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <h1 className="text-xl font-semibold text-slate-900">Belum ada akses</h1>
        <p className="mt-2 text-sm text-slate-500">
          Akunmu sudah terdaftar, tapi belum diberi role untuk mengelola CMS.
          Minta admin Borderlink mengubah role-mu menjadi editor atau admin.
        </p>
        <form action={signOut} className="mt-6">
          <button type="submit" className="btn-secondary">
            Keluar
          </button>
        </form>
      </div>
    </main>
  );
}
