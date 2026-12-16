"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { sendInquiry, type InquiryState } from "@/app/actions/support";
import { IconChat, IconClose, IconMail, IconWhatsapp } from "./icons";
import { PhoneField } from "./phone-field";

/**
 * Floating customer-service form: visitors leave their name, a contact (WhatsApp or email)
 * and a question. It lands in CMS > Pesan masuk; the team answers via that contact.
 */
export function SupportWidget() {
  const [open, setOpen] = useState(false);
  const [round, setRound] = useState(0);
  const pathname = usePathname();
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    panel.current?.querySelector<HTMLInputElement>("input[name=full_name]")?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-3 sm:bottom-6 sm:right-6">
      {open && (
        <div
          ref={panel}
          role="dialog"
          aria-label="Tanya tim kami"
          data-lenis-prevent
          className="w-[calc(100vw-2rem)] max-w-[380px] overflow-hidden rounded-[26px] bg-white shadow-[0_40px_90px_-30px_rgba(23,23,26,0.55)] ring-1 ring-silver-200"
        >
          <div className="relative bg-ink-900 px-6 pb-5 pt-6 text-white">
            <span aria-hidden className="absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-brand-500 to-transparent" />
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Tutup"
              className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full text-white/60 transition hover:bg-white/10 hover:text-white"
            >
              <IconClose className="h-4 w-4" />
            </button>
            <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-white/50">Customer service</p>
            <p className="font-display mt-2 text-xl font-bold">Ada yang bisa kami bantu?</p>
            <p className="mt-1.5 text-sm leading-relaxed text-white/65">
              Tinggalkan pertanyaan Anda. Tim kami membalas lewat kontak yang Anda isi, paling lama 1 hari kerja.
            </p>
          </div>
          <div className="max-h-[min(70vh,560px)] overflow-y-auto">
            <SupportForm key={round} pagePath={pathname} onAgain={() => setRound((r) => r + 1)} />
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="group flex h-14 items-center gap-2.5 rounded-full bg-ink-900 pl-4 pr-5 text-sm font-bold text-white shadow-[0_20px_40px_-16px_rgba(23,23,26,0.7)] ring-1 ring-white/10 transition duration-500 ease-premium hover:-translate-y-0.5"
      >
        <span className="bg-brand-gradient flex h-8 w-8 items-center justify-center rounded-full">
          {open ? <IconClose className="h-4 w-4" /> : <IconChat className="h-4 w-4" />}
        </span>
        {open ? "Tutup" : "Tanya kami"}
      </button>
    </div>
  );
}

function SupportForm({ pagePath, onAgain }: { pagePath: string; onAgain: () => void }) {
  const [state, action, pending] = useActionState<InquiryState, FormData>(sendInquiry, {});
  const [channel, setChannel] = useState<"whatsapp" | "email">("whatsapp");
  const err = state.fieldErrors ?? {};

  if (state.ok) {
    return (
      <div className="px-6 py-8 text-center">
        <span className="bg-brand-gradient mx-auto flex h-12 w-12 items-center justify-center rounded-full text-white">
          <IconChat className="h-5 w-5" />
        </span>
        <p className="mt-4 font-bold text-ink-900">Terima kasih{state.name ? `, ${state.name}` : ""}!</p>
        <p className="mt-1.5 text-sm leading-relaxed text-silver-600">
          Pertanyaan Anda sudah kami terima. Tim kami akan menghubungi Anda lewat {channel === "email" ? "email" : "WhatsApp"} yang
          Anda isi, paling lama 1 hari kerja.
        </p>
        <button type="button" onClick={onAgain} className="btn-secondary mt-6">
          Kirim pertanyaan lain
        </button>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-4 px-6 py-5">
      <input type="hidden" name="page_path" value={pagePath} />
      <input type="hidden" name="contact_channel" value={channel} />
      <div aria-hidden className="hidden">
        <label>
          Website
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <label className="block">
        <span className="label">Nama lengkap</span>
        <input name="full_name" required maxLength={120} autoComplete="name" className="input" />
        {err.full_name && <span className="mt-1 block text-xs font-medium text-red-600">{err.full_name}</span>}
      </label>

      <div>
        <div className="flex items-center justify-between">
          <span className="label">Hubungi saya lewat</span>
          <div className="flex rounded-full bg-silver-100 p-0.5 text-xs font-semibold">
            {(
              [
                ["whatsapp", "WhatsApp", IconWhatsapp],
                ["email", "Email", IconMail],
              ] as const
            ).map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                onClick={() => setChannel(key)}
                aria-pressed={channel === key}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 transition ${
                  channel === key ? "bg-white text-ink-900 shadow-sm" : "text-silver-600 hover:text-ink-900"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-2">
          {channel === "whatsapp" ? (
            <PhoneField name="whatsapp" invalid={!!err.whatsapp} />
          ) : (
            <input name="email" type="email" required maxLength={254} autoComplete="email" placeholder="nama@email.com" className="input" />
          )}
        </div>
        {(err.whatsapp || err.email) && <span className="mt-1 block text-xs font-medium text-red-600">{err.whatsapp ?? err.email}</span>}
      </div>

      <label className="block">
        <span className="label">Pertanyaan</span>
        <textarea
          name="message"
          required
          rows={3}
          maxLength={2000}
          placeholder="Contoh: Bisa minta beliin sepatu dari Taiwan? Berapa lama sampai?"
          className="input resize-none"
        />
        {err.message && <span className="mt-1 block text-xs font-medium text-red-600">{err.message}</span>}
      </label>

      {state.error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}

      <button type="submit" disabled={pending} className="btn-accent w-full">
        {pending ? "Mengirim…" : "Kirim pertanyaan"}
      </button>
    </form>
  );
}
