import Link from "next/link";

export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center">
      <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-600 text-2xl font-bold text-white">
        G
      </div>
      <h1 className="text-3xl font-semibold text-slate-900">Globeli Indonesia</h1>
      <p className="mt-2 max-w-md text-slate-500">
        Website sedang disiapkan. Konten halaman ini nanti dikelola dari CMS.
      </p>
      <Link href="/admin" className="btn-primary mt-8">
        Masuk ke CMS
      </Link>
    </main>
  );
}
