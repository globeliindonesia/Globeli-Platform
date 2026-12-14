"use client";

import Link from "next/link";
import { useActionState, useState, type ReactNode } from "react";
import {
  IconHome,
  IconPin,
  IconPlus,
  IconClose,
  IconSuitcase,
  IconTruck,
  IconArrowRight,
} from "@/components/site/icons";
import { PhoneField } from "@/components/site/phone-field";
import { formatPhone, parseE164, type SupportedCountry } from "@/lib/intl-formats";
import { submitRequest, type RequestFormState } from "./actions";
import { MAX_ITEMS } from "./constants";

type CountryOption = { code: string; name: string };
type Item = { name: string; url: string; description: string; quantity: string; budget: string };

const emptyItem = (): Item => ({ name: "", url: "", description: "", quantity: "1", budget: "" });

export type SavedAddress = { id: string; label: string; recipient: string; line: string; city: string };

export type RequestDefaults = {
  full_name: string;
  email: string;
  /** E.164, primary first. */
  phones: string[];
  /** Default first. */
  addresses: SavedAddress[];
};

const addressText = (a: SavedAddress) => `${a.recipient}, ${a.line}`;

export function RequestForm({
  countries,
  defaults,
}: {
  countries: CountryOption[];
  /** Prefill from the signed-in customer's account. */
  defaults?: RequestDefaults;
}) {
  const [state, formAction, pending] = useActionState<RequestFormState, FormData>(submitRequest, {});
  const err = state.fieldErrors ?? {};

  const [direction, setDirection] = useState<"import" | "export">("import");
  const [country, setCountry] = useState(countries[0]?.code ?? "");
  const [shipping, setShipping] = useState<"forwarder" | "handcarry">("forwarder");
  const [handover, setHandover] = useState<"delivery" | "meetup">("delivery");
  const [items, setItems] = useState<Item[]>([emptyItem()]);
  const savedAddresses = defaults?.addresses ?? [];
  const savedPhones = defaults?.phones ?? [];
  const [contact, setContact] = useState({
    full_name: defaults?.full_name ?? "",
    email: defaults?.email ?? "",
    domicile_city: savedAddresses[0]?.city ?? "",
  });
  const toPhone = (e164: string | undefined) => {
    const parsed = parseE164(e164);
    return { country: parsed?.country ?? ("ID" as SupportedCountry), number: parsed?.national ?? "" };
  };
  const [phone, setPhone] = useState<{ country: SupportedCountry; number: string }>(toPhone(savedPhones[0]));
  // "" = type another address.
  const [addressId, setAddressId] = useState(savedAddresses[0]?.id ?? "");
  const [address, setAddress] = useState(savedAddresses[0] ? addressText(savedAddresses[0]) : "");

  function chooseAddress(id: string) {
    setAddressId(id);
    const a = savedAddresses.find((x) => x.id === id);
    setAddress(a ? addressText(a) : "");
    if (a?.city) setContact((c) => ({ ...c, domicile_city: a.city }));
  }
  const [meetup, setMeetup] = useState("");
  const [notes, setNotes] = useState("");
  const [agreed, setAgreed] = useState(false);

  const countryName = countries.find((c) => c.code === country)?.name ?? "luar negeri";

  // Meetup (COD) is only possible when our team carries the item.
  const meetupAllowed = shipping === "handcarry";
  function chooseShipping(value: "forwarder" | "handcarry") {
    setShipping(value);
    if (value === "forwarder") setHandover("delivery");
  }

  function updateItem(index: number, patch: Partial<Item>) {
    setItems((prev) => prev.map((it, i) => (i === index ? { ...it, ...patch } : it)));
  }

  return (
    <form action={formAction} noValidate className="space-y-8">
      {/* Honeypot */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Website
          <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <input type="hidden" name="item_count" value={items.length} />

      {/* 1. Route */}
      <Step number="01" title="Rute belanja" subtitle="Dari mana barangnya, dan ke mana dikirim.">
        <input type="hidden" name="direction" value={direction} />
        <div className="grid gap-3 sm:grid-cols-2">
          <ChoiceCard
            selected={direction === "import"}
            onSelect={() => setDirection("import")}
            title={`${countryName} → Indonesia`}
            text="Saya di Indonesia, ingin barang dari luar negeri."
          />
          <ChoiceCard
            selected={direction === "export"}
            onSelect={() => setDirection("export")}
            title={`Indonesia → ${countryName}`}
            text="Saya di luar negeri, ingin barang dari Indonesia."
          />
        </div>

        <div className="mt-5">
          <span className="label">Negara</span>
          <input type="hidden" name="country" value={country} />
          <div className="flex flex-wrap gap-2">
            {countries.map((c) => (
              <button
                key={c.code}
                type="button"
                onClick={() => setCountry(c.code)}
                aria-pressed={country === c.code}
                className={`rounded-full border px-5 py-2 text-sm font-semibold transition ${
                  country === c.code
                    ? "border-ink-900 bg-ink-900 text-white"
                    : "border-silver-300 bg-white text-ink-700 hover:border-silver-400"
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>
          <FieldError message={err.country ?? err.direction} />
        </div>
      </Step>

      {/* 2. Items */}
      <Step number="02" title="Barang yang dicari" subtitle="Sertakan link toko jika ada. Jika tidak, jelaskan sedetail mungkin.">
        <div className="space-y-4">
          {items.map((item, i) => (
            <div key={i} className="relative rounded-2xl border border-silver-200 bg-silver-50/60 p-5">
              <div className="mb-4 flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-[0.25em] text-silver-500">
                  Barang {i + 1}
                </span>
                {items.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setItems((prev) => prev.filter((_, j) => j !== i))}
                    className="flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium text-silver-600 hover:bg-white hover:text-ink-900"
                  >
                    <IconClose className="h-3.5 w-3.5" />
                    Hapus
                  </button>
                )}
              </div>
              <div className="grid gap-4 sm:grid-cols-[1fr_110px]">
                <Field label="Nama barang" error={err[`items.${i}.name`]}>
                  <input
                    name={`items.${i}.name`}
                    value={item.name}
                    onChange={(e) => updateItem(i, { name: e.target.value })}
                    className="input"
                    placeholder="Contoh: Sunscreen Biore UV Aqua Rich 50g"
                    maxLength={200}
                  />
                </Field>
                <Field label="Jumlah" error={err[`items.${i}.quantity`]}>
                  <input
                    name={`items.${i}.quantity`}
                    type="number"
                    min={1}
                    max={99}
                    value={item.quantity}
                    onChange={(e) => updateItem(i, { quantity: e.target.value })}
                    className="input"
                  />
                </Field>
              </div>
              <div className="mt-4">
                <Field label="Link pembelian" optional error={err[`items.${i}.url`]}>
                  <input
                    name={`items.${i}.url`}
                    type="url"
                    inputMode="url"
                    value={item.url}
                    onChange={(e) => updateItem(i, { url: e.target.value })}
                    className="input"
                    placeholder="https://"
                    maxLength={1000}
                  />
                </Field>
              </div>
              <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_200px]">
                <Field
                  label="Detail barang"
                  optional={Boolean(item.url)}
                  hint={item.url ? undefined : "Wajib jika tidak ada link: merek, tipe, varian, warna, ukuran."}
                  error={err[`items.${i}.description`]}
                >
                  <textarea
                    name={`items.${i}.description`}
                    value={item.description}
                    onChange={(e) => updateItem(i, { description: e.target.value })}
                    className="input min-h-[84px]"
                    placeholder="Varian, warna, ukuran, atau catatan lain"
                    maxLength={1000}
                  />
                </Field>
                <Field label="Perkiraan budget" optional error={err[`items.${i}.budget`]}>
                  <input
                    name={`items.${i}.budget`}
                    value={item.budget}
                    onChange={(e) => updateItem(i, { budget: e.target.value })}
                    className="input"
                    placeholder="Contoh: Rp 500.000"
                    maxLength={60}
                  />
                </Field>
              </div>
            </div>
          ))}
        </div>

        {items.length < MAX_ITEMS && (
          <button
            type="button"
            onClick={() => setItems((prev) => [...prev, emptyItem()])}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-silver-300 py-4 text-sm font-semibold text-ink-700 transition hover:border-silver-400 hover:bg-silver-50 hover:text-ink-900"
          >
            <IconPlus className="h-4 w-4" />
            Tambah barang
          </button>
        )}
      </Step>

      {/* 3. Shipping & handover */}
      <Step number="03" title="Pengiriman & serah terima" subtitle="Ongkos kirim akan sudah termasuk dalam penawaran.">
        <input type="hidden" name="shipping_method" value={shipping} />
        <span className="label">Metode pengiriman</span>
        <div className="grid gap-3 sm:grid-cols-2">
          <ChoiceCard
            selected={shipping === "forwarder"}
            onSelect={() => chooseShipping("forwarder")}
            icon={<IconTruck className="h-5 w-5" />}
            title="Reguler · Ekspedisi"
            text="Dikirim lewat ekspedisi internasional, lalu diantar kurir ke rumah Anda. Paling hemat."
          />
          <ChoiceCard
            selected={shipping === "handcarry"}
            onSelect={() => chooseShipping("handcarry")}
            icon={<IconSuitcase className="h-5 w-5" />}
            title="Handcarry"
            text="Dibawa langsung oleh tim kami. Bisa diantar ke rumah atau ketemuan (COD)."
            badge="Premium"
          />
        </div>
        <FieldError message={err.shipping_method} />

        <input type="hidden" name="handover_method" value={handover} />
        <span className="label mt-6">Cara terima barang</span>
        <div className="grid gap-3 sm:grid-cols-2">
          <ChoiceCard
            selected={handover === "delivery"}
            onSelect={() => setHandover("delivery")}
            icon={<IconHome className="h-5 w-5" />}
            title="Diantar ke rumah"
            text={
              meetupAllowed
                ? "Diantar tim kami atau kurir sampai alamat Anda."
                : "Dikirim kurir atau jasa ekspedisi sampai alamat Anda."
            }
          />
          <ChoiceCard
            selected={handover === "meetup"}
            onSelect={() => setHandover("meetup")}
            disabled={!meetupAllowed}
            icon={<IconPin className="h-5 w-5" />}
            title="Ketemuan (COD)"
            text={
              meetupAllowed
                ? "Serah terima langsung di titik temu yang disepakati."
                : "Hanya tersedia untuk layanan Handcarry."
            }
            badge={meetupAllowed ? undefined : "Khusus Handcarry"}
          />
        </div>
        <FieldError message={err.handover_method} />

        <div className="mt-5">
          {handover === "delivery" ? (
            <>
              {savedAddresses.length > 0 && (
                <div className="mb-4">
                  <span className="label">Kirim ke</span>
                  <div role="radiogroup" aria-label="Alamat tersimpan" className="grid gap-2.5">
                    {[...savedAddresses, null].map((a) => {
                      const id = a?.id ?? "";
                      const active = addressId === id;
                      return (
                        <button
                          key={id || "other"}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => chooseAddress(id)}
                          className={`flex items-start gap-3 rounded-2xl border px-4 py-3 text-left transition duration-500 ease-premium ${
                            active ? "border-brand-400 bg-brand-50/60 ring-4 ring-brand-100" : "border-silver-200 bg-white hover:border-silver-400"
                          }`}
                        >
                          <span
                            className={`mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 ${
                              active ? "border-brand-500" : "border-silver-400"
                            }`}
                          >
                            {active && <span className="h-2 w-2 rounded-full bg-brand-500" />}
                          </span>
                          <span className="min-w-0">
                            <span className="block text-sm font-semibold text-ink-900">{a ? a.label : "Alamat lain"}</span>
                            <span className="block text-sm text-silver-600">{a ? addressText(a) : "Tulis alamat baru untuk permintaan ini."}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {addressId && <input type="hidden" name="delivery_address" value={address} />}
                  {addressId && <FieldError message={err.delivery_address} />}
                </div>
              )}
              {!addressId && (
                <Field label="Alamat lengkap pengiriman" error={err.delivery_address}>
                  <textarea
                    name="delivery_address"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="input min-h-[96px]"
                    placeholder="Nama penerima, jalan, nomor, kelurahan, kecamatan, kota, kode pos"
                    maxLength={1000}
                  />
                </Field>
              )}
            </>
          ) : (
            <Field label="Kota atau lokasi ketemuan" error={err.meetup_location}>
              <input
                name="meetup_location"
                value={meetup}
                onChange={(e) => setMeetup(e.target.value)}
                className="input"
                placeholder="Contoh: Jakarta Selatan, atau Taipei Main Station"
                maxLength={300}
              />
            </Field>
          )}
        </div>
      </Step>

      {/* 4. Contact */}
      <Step number="04" title="Data diri" subtitle="Kami menghubungi Anda lewat WhatsApp untuk mengirim penawaran.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nama lengkap" error={err.full_name}>
            <input
              name="full_name"
              autoComplete="name"
              value={contact.full_name}
              onChange={(e) => setContact({ ...contact, full_name: e.target.value })}
              className="input"
              maxLength={120}
            />
          </Field>
          <Field label="Nomor WhatsApp" error={err.whatsapp}>
            {savedPhones.length > 1 && (
              <span className="mb-2 flex flex-wrap gap-1.5">
                {savedPhones.map((p, i) => {
                  const v = toPhone(p);
                  const active = v.country === phone.country && v.number === phone.number;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPhone(v)}
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                        active ? "bg-ink-900 text-white" : "bg-silver-100 text-silver-600 hover:text-ink-900"
                      }`}
                    >
                      {i === 0 ? "Utama" : "Cadangan"} · {formatPhone(p)}
                    </button>
                  );
                })}
              </span>
            )}
            <PhoneField
              name="whatsapp"
              value={phone}
              onChange={setPhone}
              invalid={Boolean(err.whatsapp)}
            />
          </Field>
          <Field label="Email" optional error={err.email}>
            <input
              name="email"
              type="email"
              autoComplete="email"
              value={contact.email}
              onChange={(e) => setContact({ ...contact, email: e.target.value })}
              className="input"
              maxLength={200}
            />
          </Field>
          <Field label="Kota domisili" error={err.domicile_city}>
            <input
              name="domicile_city"
              autoComplete="address-level2"
              value={contact.domicile_city}
              onChange={(e) => setContact({ ...contact, domicile_city: e.target.value })}
              className="input"
              placeholder={direction === "import" ? "Contoh: Surabaya" : "Contoh: Taichung"}
              maxLength={120}
            />
          </Field>
        </div>
        <div className="mt-4">
          <Field label="Catatan tambahan" optional error={err.notes}>
            <textarea
              name="notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="input min-h-[84px]"
              placeholder="Tenggat waktu, pertanyaan, atau hal lain yang perlu kami tahu"
              maxLength={2000}
            />
          </Field>
        </div>
      </Step>

      {/* Submit */}
      <div data-reveal className="relative overflow-hidden rounded-[28px] bg-ink-900 p-6 text-white sm:p-8">
        <span aria-hidden className="absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-brand-500 to-transparent" />
        <label className="flex cursor-pointer items-start gap-3 text-sm text-white/80">
          <input
            type="checkbox"
            name="agreed_terms"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 accent-[#ff7401]"
          />
          <span>
            Saya menyetujui{" "}
            <Link href="/syarat-ketentuan" target="_blank" className="font-semibold text-white underline underline-offset-4">
              syarat &amp; ketentuan
            </Link>
            . Saya paham bahwa permintaan ini belum mengikat: saya akan menerima penawaran harga all-in
            terlebih dahulu, dan pembayaran penuh dilakukan setelah saya menyetujuinya.
          </span>
        </label>
        <FieldError message={err.agreed_terms} light />

        {state.error && (
          <p role="alert" className="mt-5 rounded-xl bg-red-500/15 px-4 py-3 text-sm font-medium text-red-200">
            {state.error}
          </p>
        )}

        <button type="submit" disabled={pending} className="btn-accent mt-6 w-full py-4 text-base sm:w-auto sm:px-10">
          {pending ? "Mengirim…" : "Kirim permintaan"}
          {!pending && <IconArrowRight className="h-5 w-5" />}
        </button>
      </div>
    </form>
  );
}

/* ---------------------------------------------------------------- Pieces */

function Step({
  number,
  title,
  subtitle,
  children,
}: {
  number: string;
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <fieldset data-reveal className="card-float rounded-[28px] p-6 sm:p-8">
      <legend className="sr-only">{title}</legend>
      <div className="mb-6 flex items-start gap-4">
        <span className="bg-brand-gradient flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-mono text-xs font-bold text-white shadow-[0_10px_22px_-10px_rgba(240,90,0,0.8)]">
          {number}
        </span>
        <div>
          <h2 className="text-xl font-bold tracking-tight text-ink-900">{title}</h2>
          <p className="mt-1 text-sm text-silver-600">{subtitle}</p>
        </div>
      </div>
      {children}
    </fieldset>
  );
}

function ChoiceCard({
  selected,
  onSelect,
  title,
  text,
  icon,
  badge,
  disabled = false,
}: {
  selected: boolean;
  onSelect: () => void;
  disabled?: boolean;
  title: string;
  text: string;
  icon?: ReactNode;
  badge?: string;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      disabled={disabled}
      className={`relative flex w-full items-start gap-4 rounded-2xl border p-5 text-left transition duration-500 ease-premium ${
        disabled
          ? "cursor-not-allowed border-dashed border-silver-300 bg-silver-50 text-silver-500"
          : selected
            ? "-translate-y-0.5 border-ink-900 bg-ink-900 text-white shadow-[0_22px_44px_-22px_rgba(22,22,23,0.7)]"
            : "border-silver-300 bg-white text-ink-800 hover:-translate-y-0.5 hover:border-silver-400 hover:shadow-[0_18px_36px_-24px_rgba(22,22,23,0.45)]"
      }`}
    >
      {icon && (
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
            selected ? "bg-brand-gradient text-white" : disabled ? "bg-silver-100 text-silver-400" : "bg-silver-100 text-ink-700"
          }`}
        >
          {icon}
        </span>
      )}
      <span className="flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-bold">
          {title}
          {badge && (
            <span className={`whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${selected ? "border-brand-400/70 text-brand-400" : "border-brand-500/50 text-brand-600"}`}>
              {badge}
            </span>
          )}
        </span>
        <span className={`mt-1 block text-sm ${selected ? "text-white/70" : disabled ? "text-silver-500" : "text-silver-600"}`}>{text}</span>
      </span>
      <span
        aria-hidden
        className={`mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
          selected ? "border-brand-500" : "border-silver-300"
        }`}
      >
        {selected && <span className="bg-brand-gradient h-2.5 w-2.5 rounded-full" />}
      </span>
    </button>
  );
}

function Field({
  label,
  optional = false,
  hint,
  error,
  children,
}: {
  label: string;
  optional?: boolean;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="label">
        {label}
        {optional && <span className="ml-1 font-normal text-silver-500">(opsional)</span>}
      </span>
      {children}
      {hint && !error && <span className="hint block">{hint}</span>}
      <FieldError message={error} />
    </label>
  );
}

function FieldError({ message, light = false }: { message?: string; light?: boolean }) {
  if (!message) return null;
  return (
    <span role="alert" className={`mt-1.5 block text-xs font-medium ${light ? "text-red-300" : "text-red-600"}`}>
      {message}
    </span>
  );
}
