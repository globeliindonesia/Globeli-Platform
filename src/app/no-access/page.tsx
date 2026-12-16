import type { Metadata } from "next";
import { signOut } from "@/app/actions/auth";

export const metadata: Metadata = { title: "Tidak ada akses" };

export default function NoAccessPage() {
  return (
    <main className="surface-silver flex min-h-screen items-center justify-center px-4">
      <div className="card-float page-enter max-w-sm rounded-[28px] p-8 text-center">
        <h1 className="text-xl font-bold text-ink-900">Belum ada akses</h1>
        <p className="mt-2 text-sm leading-relaxed text-silver-600">
          Akun Anda sudah terdaftar, tetapi belum diberi role, aksesnya dicabut, atau emailnya bukan email perusahaan.
          Minta pemilik akun master mengaturnya di CMS → Staf &amp; akses.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <form action={signOut}>
            <button type="submit" className="btn-secondary">
              Keluar
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
