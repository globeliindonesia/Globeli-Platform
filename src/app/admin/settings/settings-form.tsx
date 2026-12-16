"use client";

import { useActionState, type ReactNode } from "react";
import type { SiteSettings } from "@/types/database";
import {
  IconCheck,
  IconFacebook,
  IconInstagram,
  IconMail,
  IconThreads,
  IconTiktok,
  IconWhatsapp,
  IconYoutube,
} from "@/components/site/icons";
import { updateSettings, type SettingsState } from "./actions";

const SOCIAL_FIELDS = [
  { name: "tiktok_url", label: "TikTok", icon: IconTiktok, placeholder: "https://tiktok.com/@borderlink" },
  { name: "instagram_url", label: "Instagram", icon: IconInstagram, placeholder: "https://instagram.com/borderlink" },
  { name: "facebook_url", label: "Facebook", icon: IconFacebook, placeholder: "https://facebook.com/borderlink" },
  { name: "threads_url", label: "Threads", icon: IconThreads, placeholder: "https://threads.net/@borderlink" },
  { name: "youtube_url", label: "YouTube", icon: IconYoutube, placeholder: "https://youtube.com/@borderlink" },
] as const;

export function SettingsForm({ settings }: { settings: SiteSettings }) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(updateSettings, {});
  const err = state.fieldErrors ?? {};

  return (
    <form action={action} noValidate className="space-y-8">
      <Card title="Kontak" subtitle="Tampil sebagai ikon di footer website dan dipakai untuk tombol WhatsApp.">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Email" icon={<IconMail className="h-4 w-4" />} error={err.contact_email}>
            <input
              name="contact_email"
              type="email"
              defaultValue={settings.contact_email ?? ""}
              className="input pl-11"
              placeholder="halo@borderlink.id"
            />
          </Field>
          <Field label="WhatsApp" icon={<IconWhatsapp className="h-4 w-4" />} error={err.whatsapp} hint="Format internasional tanpa +, mis. 6281234567890">
            <input
              name="whatsapp"
              inputMode="tel"
              defaultValue={settings.whatsapp ?? ""}
              className="input pl-11"
              placeholder="6281234567890"
            />
          </Field>
        </div>
      </Card>

      <Card title="Sosial media" subtitle="Ikon TikTok, Instagram, Facebook, Threads, dan YouTube selalu tampil di footer. Yang belum diisi tetap tampil, tapi belum bisa diklik.">
        <div className="grid gap-5 sm:grid-cols-2">
          {SOCIAL_FIELDS.map(({ name, label, icon: Icon, placeholder }) => (
            <Field key={name} label={label} icon={<Icon className="h-4 w-4" />} error={err[name]}>
              <input
                name={name}
                inputMode="url"
                defaultValue={settings[name] ?? ""}
                className="input pl-11"
                placeholder={placeholder}
              />
            </Field>
          ))}
        </div>
      </Card>

      <Card
        title="Instruksi pembayaran"
        subtitle="Tampil ke pelanggan setelah menyetujui penawaran: ke mana transfer dilakukan. Tidak tampil di halaman publik."
      >
        <label className="block">
          <span className="label">Rekening / e-wallet tujuan</span>
          <textarea
            name="payment_instructions"
            defaultValue={settings.payment_instructions ?? ""}
            maxLength={1500}
            rows={5}
            className="input min-h-[120px]"
            placeholder={"Transfer ke BCA 1234567890 a.n. PT Borderlink Indonesia.\nCantumkan kode pesanan di berita transfer, lalu kirim bukti transfer lewat chat."}
          />
          {err.payment_instructions && <span className="mt-1.5 block text-xs font-medium text-red-600">{err.payment_instructions}</span>}
        </label>
      </Card>

      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={pending} className="btn-accent px-7 py-3">
          {pending ? "Menyimpan…" : "Simpan pengaturan"}
        </button>
        {state.ok && !pending && (
          <span role="status" className="page-enter flex items-center gap-2 text-sm font-semibold text-emerald-700">
            <IconCheck className="h-4 w-4" strokeWidth={2.4} />
            Tersimpan. Website sudah diperbarui.
          </span>
        )}
        {state.error && (
          <span role="alert" className="text-sm font-medium text-red-600">
            {state.error}
          </span>
        )}
      </div>
    </form>
  );
}

function Card({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <section data-reveal className="card-float rounded-[24px] p-6 sm:p-8">
      <h2 className="text-lg font-bold text-ink-900">{title}</h2>
      <p className="mt-1 text-sm text-silver-600">{subtitle}</p>
      <div className="mt-6">{children}</div>
    </section>
  );
}

function Field({
  label,
  icon,
  error,
  hint,
  children,
}: {
  label: string;
  icon: ReactNode;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <span className="relative block">
        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-silver-500">{icon}</span>
        {children}
      </span>
      {hint && !error && <span className="hint block">{hint}</span>}
      {error && <span className="mt-1.5 block text-xs font-medium text-red-600">{error}</span>}
    </label>
  );
}
