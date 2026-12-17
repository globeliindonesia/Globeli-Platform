"use client";

/* eslint-disable @next/next/no-img-element -- GIPHY previews */
import { useEffect, useRef, useState, useTransition } from "react";
import { searchGifs, type GifResult } from "@/app/admin/gif-actions";
import { IGif, ISearch } from "./icons";
import type { Attachment } from "./media";
import { Popover } from "./popover";

function GifPanel({ onPick, onUpload }: { onPick: (a: Attachment) => void; onUpload: (file: File) => void }) {
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<GifResult[]>([]);
  const [enabled, setEnabled] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loading, start] = useTransition();
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = setTimeout(
      () =>
        start(async () => {
          const r = await searchGifs(query);
          setEnabled(r.enabled);
          setItems(r.items);
          setError(r.error ?? null);
        }),
      query ? 350 : 0,
    );
    return () => clearTimeout(t);
  }, [query]);

  return (
    <div className="w-[320px] p-2">
      {enabled && (
        <div className="relative mb-2">
          <ISearch className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-silver-500" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari GIF"
            className="h-9 w-full rounded-xl bg-silver-100 pr-3 pl-8 text-sm text-ink-800 outline-none placeholder:text-silver-500 focus:ring-2 focus:ring-brand-200"
            autoFocus
          />
        </div>
      )}
      <div className="h-64 overflow-y-auto" data-lenis-prevent>
        {!enabled ? (
          <p className="px-3 py-8 text-center text-xs leading-relaxed text-silver-600">
            Pencarian GIF belum diaktifkan. Anda tetap bisa mengunggah file GIF sendiri.
          </p>
        ) : error ? (
          <p className="px-3 py-8 text-center text-xs text-red-600">{error}</p>
        ) : items.length === 0 && loading ? (
          <div className="grid grid-cols-2 gap-1.5">
            {Array.from({ length: 6 }, (_, i) => (
              <span key={i} className="h-24 animate-pulse rounded-lg bg-silver-100" />
            ))}
          </div>
        ) : (
          <div className="columns-2 gap-1.5">
            {items.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => onPick({ kind: "gif", url: g.url, w: g.w, h: g.h, name: g.title })}
                className="mb-1.5 block w-full overflow-hidden rounded-lg bg-silver-100 transition hover:opacity-80"
              >
                <img src={g.preview} alt={g.title} className="w-full" loading="lazy" />
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="mt-2 flex items-center justify-between gap-2 border-t border-silver-100 pt-2">
        <button
          type="button"
          onClick={() => file.current?.click()}
          className="rounded-full px-3 py-1.5 text-xs font-semibold text-ink-800 ring-1 ring-silver-200 hover:bg-silver-50"
        >
          Unggah GIF
        </button>
        {enabled && <span className="text-[10px] font-semibold tracking-wide text-silver-500">Powered by GIPHY</span>}
        <input
          ref={file}
          type="file"
          accept="image/gif"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onUpload(f);
            e.target.value = "";
          }}
        />
      </div>
    </div>
  );
}

export function GifButton({
  onPick,
  onUpload,
  className,
}: {
  onPick: (a: Attachment) => void;
  onUpload: (file: File) => void;
  className?: string;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        ref={ref}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="GIF"
        title="GIF"
        className={
          className ??
          "flex h-9 w-9 items-center justify-center rounded-full text-silver-600 transition hover:bg-silver-100 hover:text-ink-900"
        }
      >
        <IGif className="h-5 w-5" />
      </button>
      <Popover anchor={ref} open={open} onClose={() => setOpen(false)}>
        {open && (
          <GifPanel
            onPick={(a) => {
              onPick(a);
              setOpen(false);
            }}
            onUpload={(f) => {
              onUpload(f);
              setOpen(false);
            }}
          />
        )}
      </Popover>
    </>
  );
}
