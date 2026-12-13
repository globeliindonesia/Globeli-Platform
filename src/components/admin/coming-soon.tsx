import Link from "next/link";

export function ComingSoon({
  title,
  description,
  planned,
}: {
  title: string;
  description: string;
  planned: string[];
}) {
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-semibold text-slate-900">{title}</h1>
      <p className="mt-1 text-sm text-slate-500">{description}</p>

      <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-white p-8">
        <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500">
          Segera hadir
        </span>
        <p className="mt-4 text-sm font-medium text-slate-700">Rencana fitur:</p>
        <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-slate-600">
          {planned.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
        <Link href="/admin" className="btn-secondary mt-6 inline-flex">
          ← Kembali ke dashboard
        </Link>
      </div>
    </div>
  );
}
