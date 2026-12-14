import type { RequestItem } from "@/types/database";

/** Items of a request with their photos (signed URLs by storage path). Server-friendly. */
export function RequestItems({ items, photoUrls }: { items: RequestItem[]; photoUrls: Record<string, string> }) {
  return (
    <ul className="space-y-4">
      {items.map((item, i) => (
        <li key={i} className="rounded-2xl bg-white p-5 ring-1 ring-silver-200">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-semibold text-ink-900">
                {item.quantity}× {item.name}
              </p>
              {item.variant && <p className="text-sm text-silver-600">Varian: {item.variant}</p>}
            </div>
            {item.budget && <span className="rounded-full bg-silver-100 px-2.5 py-1 text-xs font-semibold text-silver-600">Budget {item.budget}</span>}
          </div>
          {item.description && <p className="mt-2 whitespace-pre-wrap text-sm text-ink-700">{item.description}</p>}
          {item.url && (
            <a href={item.url} target="_blank" rel="noopener noreferrer nofollow" className="mt-2 block truncate text-sm font-semibold text-brand-600 hover:text-brand-700">
              {item.url}
            </a>
          )}
          {item.photos && item.photos.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {item.photos.map((p) =>
                photoUrls[p] ? (
                  <a key={p} href={photoUrls[p]} target="_blank" rel="noopener" className="block h-20 w-20 overflow-hidden rounded-xl ring-1 ring-silver-200 transition hover:ring-brand-300">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={photoUrls[p]} alt="" className="h-full w-full object-cover" />
                  </a>
                ) : (
                  <span key={p} className="block h-20 w-20 rounded-xl bg-silver-100" />
                ),
              )}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
