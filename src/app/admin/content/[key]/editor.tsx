"use client";

import { useEffect, useState, useTransition, type ReactNode } from "react";
import { IconCheck } from "@/components/site/icons";
import { Paragraphs, Rich } from "@/components/site/rich-text";
import type { Field, ItemsField, StringsField, TextField } from "@/lib/content/schema";
import { resetContent, restoreVersion, saveContent, type ContentResult } from "../actions";

type Row = Record<string, string>;
type Values = Record<string, string | string[] | Row[]>;

const DEFAULT_MAX = { text: 160, textarea: 1500 } as const;

const TOKEN_HELP: Record<string, string> = {
  "{negara}": "Negara rute yang buka",
  "{negara_berikutnya}": "Negara yang segera hadir",
  "{nama}": "Nama negara di setiap kartu rute",
  "{brand}": "Nama brand",
  "{perusahaan}": "Nama perusahaan",
  "{poin_daftar}": "Poin bonus daftar",
  "{poin_ajak}": "Poin untuk pengajak",
  "{nilai_poin}": "Nilai 1 poin",
  "{belanja_per_poin}": "Belanja per 1 poin",
  "{min_tukar}": "Minimal poin ditukar",
};

// Client-only keys for list rows: stable React keys and "open the row just added".
let seq = 0;
const rowId = () => `r${++seq}`;

function toValues(data: Record<string, unknown>, fields: Field[]): Values {
  const out: Values = {};
  for (const f of fields) {
    const v = data[f.name];
    if (f.type === "items") out[f.name] = (Array.isArray(v) ? (v as Row[]) : []).map((r) => ({ ...r, __id: rowId() }));
    else if (f.type === "strings") out[f.name] = Array.isArray(v) ? (v as string[]) : [];
    else out[f.name] = typeof v === "string" ? v : "";
  }
  return out;
}

function toData(values: Values, fields: Field[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    const v = values[f.name];
    out[f.name] =
      f.type === "items"
        ? (v as Row[]).map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => !k.startsWith("__"))))
        : v;
  }
  return out;
}

/** "Kartu Katalog: judul" → group "Kartu Katalog", label "Judul". */
function splitLabel(label: string): [string | null, string] {
  const i = label.indexOf(": ");
  if (i < 0) return [null, label];
  const rest = label.slice(i + 2);
  return [label.slice(0, i), rest.charAt(0).toUpperCase() + rest.slice(1)];
}

function groupFields(fields: Field[]): { title: string | null; fields: { field: Field; label: string }[] }[] {
  const groups: { title: string | null; fields: { field: Field; label: string }[] }[] = [];
  for (const field of fields) {
    const [title, label] = splitLabel(field.label);
    let group = groups.find((g) => g.title === title);
    if (!group) {
      group = { title, fields: [] };
      groups.push(group);
    }
    group.fields.push({ field, label });
  }
  return groups;
}

function move<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function ContentEditor({
  contentKey,
  fields,
  initial,
  defaults,
  sectionTokens,
  tokenValues,
  status,
  isCustom,
  history,
}: {
  contentKey: string;
  fields: Field[];
  initial: Record<string, unknown>;
  defaults: Record<string, unknown>;
  sectionTokens: readonly string[];
  tokenValues: Record<string, string>;
  status: string;
  isCustom: boolean;
  history: { id: string; label: string }[];
}) {
  const [values, setValues] = useState<Values>(() => toValues(initial, fields));
  const [savedJson, setSavedJson] = useState(() => JSON.stringify(toData(toValues(initial, fields), fields)));
  const [result, setResult] = useState<ContentResult | null>(null);
  const [pending, startTransition] = useTransition();
  const dirty = JSON.stringify(toData(values, fields)) !== savedJson;

  // Warn before leaving the page with unsaved edits.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function set(name: string, value: Values[string]) {
    setValues((v) => ({ ...v, [name]: value }));
    setResult(null);
  }

  function run(action: () => Promise<ContentResult>) {
    setResult(null);
    startTransition(async () => {
      const res = await action();
      if (res.data) {
        const next = toValues(res.data, fields);
        setValues(next);
        setSavedJson(JSON.stringify(toData(next, fields)));
      }
      setResult(res);
    });
  }

  const save = () => run(() => saveContent(contentKey, toData(values, fields)));
  const discard = () => {
    setValues(toValues(JSON.parse(savedJson), fields));
    setResult(null);
  };
  const reset = () => {
    if (confirm("Kembalikan semua teks di bagian ini ke teks bawaan? Versi sekarang tetap tersimpan di riwayat.")) {
      run(() => resetContent(contentKey));
    }
  };
  const restore = (id: string) => {
    const lose = dirty ? " Perubahan yang belum disimpan akan hilang." : "";
    if (confirm(`Pulihkan versi ini? Teks yang tampil sekarang tetap tersimpan di riwayat.${lose}`)) {
      run(() => restoreVersion(contentKey, id));
    }
  };

  const tokens = [...sectionTokens, ...["{brand}", "{perusahaan}"].filter((t) => !sectionTokens.includes(t))];
  const groups = groupFields(fields);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (dirty && !pending) save();
      }}
      className="space-y-6"
    >
      <Help tokens={tokens} tokenValues={tokenValues} />

      {groups.map((group, gi) => (
        <section key={gi} className="card-float rounded-[24px] p-6 sm:p-8">
          {(group.title || groups.length > 1) && (
            <h2 className="mb-6 text-lg font-bold text-ink-900">{group.title ?? "Teks utama"}</h2>
          )}
          <div className="space-y-6">
            {group.fields.map(({ field, label }) =>
              field.type === "items" ? (
                <ItemsEditor
                  key={field.name}
                  field={field}
                  label={label}
                  rows={values[field.name] as Row[]}
                  onChange={(rows) => set(field.name, rows)}
                  tokenValues={tokenValues}
                />
              ) : field.type === "strings" ? (
                <StringsEditor
                  key={field.name}
                  field={field}
                  label={label}
                  list={values[field.name] as string[]}
                  onChange={(list) => set(field.name, list)}
                />
              ) : (
                <TextEditor
                  key={field.name}
                  field={field}
                  label={label}
                  value={values[field.name] as string}
                  defaultValue={defaults[field.name] as string}
                  onChange={(v) => set(field.name, v)}
                  tokenValues={tokenValues}
                />
              ),
            )}
          </div>
        </section>
      ))}

      {/* Save bar stays in view while scrolling long sections. */}
      <div className="sticky bottom-4 z-20 flex flex-wrap items-center gap-3 rounded-[22px] bg-white/95 p-3 pl-5 shadow-[0_24px_60px_-28px_rgba(22,22,23,0.45)] ring-1 ring-silver-200 backdrop-blur">
        <p role="status" className="min-w-[12rem] flex-1 text-sm">
          {pending ? (
            <span className="text-silver-600">Menyimpan…</span>
          ) : result?.error ? (
            <span className="font-medium text-red-600">{result.error}</span>
          ) : dirty ? (
            <span className="font-semibold text-brand-700">Ada perubahan yang belum disimpan.</span>
          ) : result?.ok ? (
            <span className="page-enter flex items-center gap-2 font-semibold text-emerald-700">
              <IconCheck className="h-4 w-4" strokeWidth={2.4} />
              {result.ok}
            </span>
          ) : (
            <span className="text-silver-500">{status}</span>
          )}
        </p>
        {dirty && (
          <button type="button" onClick={discard} disabled={pending} className="btn-secondary">
            Batalkan
          </button>
        )}
        <button type="submit" disabled={pending || !dirty} className="btn-accent px-7">
          {pending ? "Menyimpan…" : "Simpan"}
        </button>
      </div>

      <section className="card-float rounded-[24px] p-6 sm:p-8">
        <h2 className="text-lg font-bold text-ink-900">Riwayat versi</h2>
        <p className="mt-1 text-sm text-silver-600">
          Setiap kali disimpan, versi sebelumnya disimpan di sini (30 terakhir). Pulihkan jika ada yang salah.
        </p>
        {history.length === 0 ? (
          <p className="mt-5 rounded-xl border border-dashed border-silver-300 px-4 py-3 text-sm text-silver-500">Belum ada riwayat.</p>
        ) : (
          <ul className="mt-5 divide-y divide-silver-100 border-y border-silver-100">
            {history.map((h) => (
              <li key={h.id} className="flex items-center justify-between gap-4 py-3 text-sm">
                <span className="text-ink-800">{h.label}</span>
                <button
                  type="button"
                  onClick={() => restore(h.id)}
                  disabled={pending}
                  className="font-semibold text-brand-700 hover:text-brand-600 disabled:opacity-40"
                >
                  Pulihkan
                </button>
              </li>
            ))}
          </ul>
        )}
        {isCustom && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-silver-50 px-4 py-3">
            <p className="text-sm text-silver-600">Ingin kembali ke teks awal dari tim pengembang?</p>
            <button type="button" onClick={reset} disabled={pending} className="text-sm font-semibold text-red-600 hover:text-red-700 disabled:opacity-40">
              Kembalikan ke teks bawaan
            </button>
          </div>
        )}
      </section>
    </form>
  );
}

/* ------------------------------------------------------------------ Help */

function Help({ tokens, tokenValues }: { tokens: string[]; tokenValues: Record<string, string> }) {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = (token: string) => {
    void navigator.clipboard?.writeText(token).then(() => {
      setCopied(token);
      setTimeout(() => setCopied((c) => (c === token ? null : c)), 1500);
    });
  };
  return (
    <section className="rounded-[24px] bg-silver-50 p-5 text-sm text-silver-700 ring-1 ring-silver-200 sm:p-6">
      <p className="font-semibold text-ink-900">Cara menulis</p>
      <ul className="mt-2 space-y-1">
        <li>
          <code className="rounded bg-white px-1.5 py-0.5 text-xs ring-1 ring-silver-200">**kata**</code> menjadi{" "}
          <strong className="text-ink-900">kata</strong> (tebal).
        </li>
        <li>Di kotak teks besar, baris kosong memulai paragraf baru.</li>
        <li>Kode di bawah otomatis diganti di website. Klik untuk menyalin.</li>
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        {tokens.map((t) => {
          const value = tokenValues[t.slice(1, -1)];
          return (
            <button
              key={t}
              type="button"
              onClick={() => copy(t)}
              title={value ? `Sekarang: ${value}` : TOKEN_HELP[t]}
              className="rounded-full bg-white px-3 py-1.5 text-left text-xs ring-1 ring-silver-200 transition hover:ring-brand-300"
            >
              <code className="font-semibold text-brand-700">{t}</code>
              <span className="ml-2 text-silver-600">{copied === t ? "Disalin" : (TOKEN_HELP[t] ?? "")}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- Fields */

function Counter({ length, max }: { length: number; max: number }) {
  return <span className={`text-xs tabular-nums ${length >= max ? "text-red-600" : "text-silver-400"}`}>{length}/{max}</span>;
}

function TextEditor({
  field,
  label,
  value,
  defaultValue,
  onChange,
  tokenValues,
}: {
  field: TextField;
  label: string;
  value: string;
  defaultValue?: string;
  onChange: (value: string) => void;
  tokenValues: Record<string, string>;
}) {
  const max = field.max ?? DEFAULT_MAX[field.type];
  const rows = max > 1000 ? 8 : max > 300 ? 4 : 3;
  const preview = /\*\*|\{[a-z_]+\}|\n/.test(value);
  return (
    <div>
      <label className="block">
        <span className="flex items-baseline justify-between gap-3">
          <span className="label">
            {label}
            {field.optional && <span className="font-normal text-silver-500"> (boleh kosong)</span>}
          </span>
          <Counter length={value.length} max={max} />
        </span>
        {field.type === "textarea" ? (
          <textarea value={value} onChange={(e) => onChange(e.target.value)} maxLength={max} rows={rows} className="input leading-relaxed" />
        ) : (
          <input value={value} onChange={(e) => onChange(e.target.value)} maxLength={max} className="input" />
        )}
      </label>
      {field.hint && <p className="hint">{field.hint}</p>}
      {preview && (
        <div className="mt-2 rounded-xl bg-silver-50 px-3.5 py-2.5 text-sm leading-relaxed text-silver-700 ring-1 ring-silver-200">
          <span className="mb-1 block text-[10px] font-bold uppercase tracking-[0.2em] text-silver-400">Pratinjau</span>
          <div className="space-y-2">
            <Paragraphs text={value} tokens={{ ...tokenValues, nama: "Taiwan" }} />
          </div>
        </div>
      )}
      {defaultValue !== undefined && value.trim() !== defaultValue && (
        <button type="button" onClick={() => onChange(defaultValue)} className="mt-1.5 text-xs font-semibold text-silver-500 hover:text-ink-900">
          Pakai teks bawaan
        </button>
      )}
    </div>
  );
}

function RowButtons({
  index,
  count,
  min,
  onMove,
  onRemove,
  noun,
}: {
  index: number;
  count: number;
  min: number;
  onMove: (to: number) => void;
  onRemove: () => void;
  noun: string;
}) {
  const btn =
    "flex h-8 w-8 items-center justify-center rounded-full text-silver-600 ring-1 ring-silver-200 transition hover:bg-silver-100 hover:text-ink-900 disabled:pointer-events-none disabled:opacity-30";
  // Buttons may sit inside <summary>: stop the click from toggling it.
  const click = (fn: () => void) => (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    fn();
  };
  return (
    <span className="flex shrink-0 items-center gap-1.5">
      <button type="button" aria-label={`Naikkan ${noun}`} title="Naikkan" disabled={index === 0} onClick={click(() => onMove(index - 1))} className={btn}>
        <Chevron up />
      </button>
      <button type="button" aria-label={`Turunkan ${noun}`} title="Turunkan" disabled={index === count - 1} onClick={click(() => onMove(index + 1))} className={btn}>
        <Chevron />
      </button>
      <button
        type="button"
        aria-label={`Hapus ${noun}`}
        title={count <= min ? `Minimal ${min}` : "Hapus"}
        disabled={count <= min}
        onClick={click(onRemove)}
        className={`${btn} hover:bg-red-50 hover:text-red-600`}
      >
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden>
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
    </span>
  );
}

function Chevron({ up = false }: { up?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={`h-3.5 w-3.5 ${up ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden>
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

function ListHeader({ label, count, maxItems, hint }: { label: string; count: number; maxItems: number; hint?: string }) {
  return (
    <div className="mb-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="label mb-0">{label}</span>
        <span className="text-xs tabular-nums text-silver-400">
          {count}/{maxItems}
        </span>
      </div>
      {hint && <p className="hint mt-1">{hint}</p>}
    </div>
  );
}

function AddButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="mt-3 inline-flex items-center gap-2 rounded-full border border-dashed border-silver-300 px-4 py-2 text-sm font-semibold text-ink-800 transition hover:border-brand-400 hover:text-brand-700"
    >
      <span className="text-base leading-none">+</span>
      {children}
    </button>
  );
}

function StringsEditor({
  field,
  label,
  list,
  onChange,
}: {
  field: StringsField;
  label: string;
  list: string[];
  onChange: (list: string[]) => void;
}) {
  const max = field.max ?? DEFAULT_MAX.text;
  const noun = field.itemLabel.toLowerCase();
  return (
    <div>
      <ListHeader label={label} count={list.length} maxItems={field.maxItems} hint={field.hint} />
      <ul className="space-y-2">
        {list.map((value, i) => (
          <li key={i} className="flex items-center gap-2">
            <span className="w-5 shrink-0 text-right text-xs font-semibold tabular-nums text-silver-400">{i + 1}</span>
            <input
              value={value}
              maxLength={max}
              aria-label={`${field.itemLabel} ${i + 1}`}
              onChange={(e) => onChange(list.map((v, j) => (j === i ? e.target.value : v)))}
              className="input flex-1"
            />
            <RowButtons
              index={i}
              count={list.length}
              min={field.min}
              noun={noun}
              onMove={(to) => onChange(move(list, i, to))}
              onRemove={() => onChange(list.filter((_, j) => j !== i))}
            />
          </li>
        ))}
      </ul>
      {list.length < field.maxItems && <AddButton onClick={() => onChange([...list, ""])}>Tambah {noun}</AddButton>}
    </div>
  );
}

function ItemsEditor({
  field,
  label,
  rows,
  onChange,
  tokenValues,
}: {
  field: ItemsField;
  label: string;
  rows: Row[];
  onChange: (rows: Row[]) => void;
  tokenValues: Record<string, string>;
}) {
  // Short lists start open; long ones (FAQ, terms) start folded so the page stays scannable.
  const [startOpen] = useState(rows.length <= 5);
  const noun = field.itemLabel.toLowerCase();
  const first = field.fields[0].name;
  const update = (i: number, name: string, value: string) => onChange(rows.map((r, j) => (j === i ? { ...r, [name]: value } : r)));
  const add = () => onChange([...rows, { ...Object.fromEntries(field.fields.map((f) => [f.name, ""])), __id: rowId(), __new: "1" }]);

  return (
    <div>
      <ListHeader label={label} count={rows.length} maxItems={field.maxItems} hint={field.hint} />
      <div className="space-y-3">
        {rows.map((row, i) => (
          <details key={row.__id} open={startOpen || row.__new === "1"} className="group/item rounded-2xl bg-white ring-1 ring-silver-200 open:ring-silver-300">
            <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
              <span className="flex -rotate-90 text-silver-400 transition duration-300 group-open/item:rotate-0">
                <Chevron />
              </span>
              <span className="shrink-0 text-[11px] font-bold uppercase tracking-[0.15em] text-silver-500">
                {field.itemLabel} {i + 1}
              </span>
              <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink-900">
                {row[first] ? <Rich text={row[first]} tokens={tokenValues} /> : <span className="font-normal text-silver-400">(kosong)</span>}
              </span>
              <RowButtons
                index={i}
                count={rows.length}
                min={field.min}
                noun={noun}
                onMove={(to) => onChange(move(rows, i, to))}
                onRemove={() => onChange(rows.filter((_, j) => j !== i))}
              />
            </summary>
            <div className="space-y-5 border-t border-silver-100 p-4 sm:p-5">
              {field.fields.map((sub) => (
                <TextEditor
                  key={sub.name}
                  field={sub}
                  label={sub.label}
                  value={row[sub.name] ?? ""}
                  onChange={(v) => update(i, sub.name, v)}
                  tokenValues={tokenValues}
                />
              ))}
            </div>
          </details>
        ))}
      </div>
      {rows.length < field.maxItems && <AddButton onClick={add}>Tambah {noun}</AddButton>}
    </div>
  );
}
