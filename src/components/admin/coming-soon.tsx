import Link from "next/link";
import { AdminHeading } from "./ui";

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
      <AdminHeading eyebrow="Segera hadir" title={title} description={description} />

      <div data-reveal className="mt-8 rounded-[24px] border-2 border-dashed border-silver-300 bg-white/70 p-8">
        <span className="rounded bg-silver-100 px-2 py-0.5 text-xs font-medium text-silver-600">
          Segera hadir
        </span>
        <p className="mt-4 text-sm font-medium text-ink-700">Rencana fitur:</p>
        <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-silver-600">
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
