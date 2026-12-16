"use client";

import { handoverAirport } from "@/lib/airports";
import Link from "next/link";
import { useActionState, useMemo, useState, type ReactNode } from "react";
import {
  IconArrowRight,
  IconCheck,
  IconClose,
  IconHome,
  IconPin,
  IconPlus,
  IconSuitcase,
  IconTruck,
} from "@/components/site/icons";
import { PhoneField } from "@/components/site/phone-field";
import { AddressFields, CountryTabs, emptyAddressValues, switchCountry, type AddressValues } from "@/components/site/address-fields";
import { formatPhone, type SupportedCountry } from "@/lib/intl-formats";
import { submitRequest, type RequestFormState } from "./actions";
import { MAX_ITEMS } from "./constants";
import { PhotoPicker, type Photo } from "./photo-picker";

type CountryOption = { code: string; name: string };
type Item = {
  key: number;
  name: string;
  url: string;
  variant: string;
  description: string;
  quantity: string;
  budget: string;
  photos: Photo[];
};

let itemSeq = 0;
const emptyItem = (): Item => ({
  key: ++itemSeq,
  name: "",
  url: "",
  variant: "",
  description: "",
  quantity: "1",
  budget: "",
  photos: [],
});

export type SavedAddress = { id: string; label: string; recipient: string; line: string };
export type SavedPhone = { id: string; phone: string; primary: boolean; verified: boolean };

/** Signed-in customer with a completed profile: they pick saved data instead of typing it. */
export type AccountData = {
  full_name: string;
  email: string;
  phones: SavedPhone[];
  /** Default first. */
  addresses: SavedAddress[];
};

export function RequestForm({
  countries,
  account,
  initialCountry,
}: {
  countries: CountryOption[];
  account?: AccountData;
  initialCountry?: string;
}) {
  const [state, formAction, pending] = useActionState<RequestFormState, FormData>(submitRequest, {});
  const err = state.fieldErrors ?? {};
  const guest = !account;

  // One random storage folder per form for the item photos.
  const photoFolder = useMemo(() => crypto.randomUUID(), []);

  const [direction, setDirection] = useState<"import" | "export">("import");
  const [country, setCountry] = useState(initialCountry ?? countries[0]?.code ?? "");
  const [shipping, setShipping] = useState<"forwarder" | "handcarry">("forwarder");
  const [handover, setHandover] = useState<"delivery" | "meetup">("delivery");
  const [items, setItems] = useState<Item[]>(() => [emptyItem()]);
  const [notes, setNotes] = useState("");
  const [agreed, setAgreed] = useState(false);

  // Account mode: picks
  const [phoneId, setPhoneId] = useState(account?.phones[0]?.id ?? "");
  const [addressId, setAddressId] = useState(account?.addresses[0]?.id ?? "");

  // Guest mode: typed details
  const [guestInfo, setGuestInfo] = useState({ full_name: "", email: "", domicile_city: "" });
  const [phone, setPhone] = useState<{ country: SupportedCountry; number: string }>({ country: "ID", number: "" });
  const [addrCountry, setAddrCountry] = useState<SupportedCountry>("ID");
  const [addr, setAddr] = useState<AddressValues>(emptyAddressValues);

  const countryName = countries.find((c) => c.code === country)?.name ?? "luar negeri";

  // Handcarry ends at the destination country's airport: pick up there, or a local courier delivers.
  // Pick-up (DB "meetup", prepaid like everything else) is only possible with handcarry.
  const meetupAllowed = shipping === "handcarry";
  const airport = handoverAirport(direction === "import" ? "ID" : country);
  function chooseShipping(value: "forwarder" | "handcarry") {
    setShipping(value);
    if (value === "forwarder") setHandover("delivery");
  }

  function updateItem(key: number, patch: Partial<Item>) {
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, ...patch } : it)));
  }

  const itemsJson = JSON.stringify(
    items.map(({ name, url, variant, description, quantity, budget, photos }) => ({
      name,
      url,
      variant,
      description,
      quantity,
      budget,
      photos: photos.map((p) => p.path),
    })),
  );

  return (
    <form action={formAction} noValidate className="space-y-8">
      {/* Honeypot */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Website
          <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <input type="hidden" name="mode" value={guest ? "guest" : "account"} />
      <input type="hidden" name="photo_folder" value={photoFolder} />
      <input type="hidden" name="items_json" value={itemsJson} />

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
      <Step number="02" title="Barang yang dicari" subtitle="Foto wajib (1–5 per barang). Link toko membantu kami menemukan barang yang tepat.">
        <div className="space-y-4">
          {items.map((item, i) => {
            const e = (f: string) => err[`items.${i}.${f}`];
            return (
              <div key={item.key} className="relative rounded-2xl border border-silver-200 bg-silver-50/60 p-5">
                <div className="mb-4 flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-[0.25em] text-silver-500">Barang {i + 1}</span>
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setItems((prev) => prev.filter((x) => x.key !== item.key))}
                      className="flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium text-silver-600 hover:bg-white hover:text-ink-900"
                    >
                      <IconClose className="h-3.5 w-3.5" />
                      Hapus
                    </button>
                  )}
                </div>

                <div className="mb-4">
                  <span className="label">Foto barang</span>
                  <PhotoPicker
                    folder={photoFolder}
                    itemKey={item.key}
                    photos={item.photos}
                    onChange={(photos) => updateItem(item.key, { photos })}
                    invalid={Boolean(e("photos"))}
                  />
                  <FieldError message={e("photos")} />
                </div>

                <div className="grid gap-4 sm:grid-cols-[1fr_110px]">
                  <Field label="Nama barang" error={e("name")}>
                    <input
                      value={item.name}
                      onChange={(ev) => updateItem(item.key, { name: ev.target.value })}
                      className="input"
                      placeholder="Contoh: Sunscreen Biore UV Aqua Rich 50g"
                      maxLength={200}
                    />
                  </Field>
                  <Field label="Jumlah" error={e("quantity")}>
                    <input
                      type="number"
                      min={1}
                      max={99}
                      value={item.quantity}
                      onChange={(ev) => updateItem(item.key, { quantity: ev.target.value })}
                      className="input"
                    />
                  </Field>
                </div>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <Field label="Link pembelian" optional error={e("url")}>
                    <input
                      type="url"
                      inputMode="url"
                      value={item.url}
                      onChange={(ev) => updateItem(item.key, { url: ev.target.value })}
                      className="input"
                      placeholder="https://"
                      maxLength={1000}
                    />
                  </Field>
                  <Field label="Varian" optional error={e("variant")}>
                    <input
                      value={item.variant}
                      onChange={(ev) => updateItem(item.key, { variant: ev.target.value })}
                      className="input"
                      placeholder="Warna, ukuran, tipe, rasa…"
                      maxLength={200}
                    />
                  </Field>
                </div>
                <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_200px]">
                  <Field
                    label="Deskripsi barang"
                    optional={Boolean(item.url)}
                    hint={item.url ? undefined : "Wajib jika tidak ada link: merek, tipe, dan detail lain."}
                    error={e("description")}
                  >
                    <textarea
                      value={item.description}
                      onChange={(ev) => updateItem(item.key, { description: ev.target.value })}
                      className="input min-h-[84px]"
                      placeholder="Merek, tipe, kondisi, atau catatan lain"
                      maxLength={1000}
                    />
                  </Field>
                  <Field label="Perkiraan budget" optional error={e("budget")}>
                    <input
                      value={item.budget}
                      onChange={(ev) => updateItem(item.key, { budget: ev.target.value })}
                      className="input"
                      placeholder="Contoh: Rp 500.000"
                      maxLength={60}
                    />
                  </Field>
                </div>
              </div>
            );
          })}
        </div>
        <FieldError message={err.items} />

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
            text="Dibawa langsung oleh tim kami sampai bandara tujuan. Ambil sendiri di bandara, atau kami teruskan ke ekspedisi lokal."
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
            title={meetupAllowed ? "Diteruskan ke ekspedisi lokal" : "Diantar ke alamat"}
            text={
              meetupAllowed
                ? `Kami bawa sampai ${airport?.short ?? "bandara tujuan"}, lalu dikirim ekspedisi lokal ke alamat Anda.`
                : "Dikirim kurir atau jasa ekspedisi sampai alamat Anda."
            }
          />
          <ChoiceCard
            selected={handover === "meetup"}
            onSelect={() => setHandover("meetup")}
            disabled={!meetupAllowed}
            icon={<IconPin className="h-5 w-5" />}
            title="Ambil di bandara"
            text={
              meetupAllowed
                ? `Serah terima langsung di ${airport?.short ?? "bandara tujuan"}. Pembayaran tetap lunas di awal.`
                : "Hanya tersedia untuk layanan Handcarry."
            }
            badge={meetupAllowed ? undefined : "Khusus Handcarry"}
          />
        </div>
        <FieldError message={err.handover_method} />

        <div className="mt-6">
          {handover === "meetup" ? (
            <div className="rounded-2xl border border-silver-200 bg-silver-50 p-4 text-sm">
              <p className="font-semibold text-ink-900">Lokasi serah terima: {airport?.name ?? "bandara tujuan"}</p>
              <p className="mt-1 text-silver-600">
                Ambil langsung hanya di bandara ini. Waktu dan titik temu di bandara kami atur bersama Anda saat diskusi,
                mengikuti jadwal penerbangan tim kami.
              </p>
            </div>
          ) : account ? (
            <div>
              <div className="flex items-center justify-between">
                <span className="label">Kirim ke alamat</span>
                <Link href="/akun" className="text-xs font-semibold text-brand-600 hover:text-brand-700">
                  Kelola alamat
                </Link>
              </div>
              <input type="hidden" name="address_id" value={addressId} />
              <div role="radiogroup" aria-label="Alamat tersimpan" className="grid gap-2.5">
                {account.addresses.map((a) => (
                  <RadioCard
                    key={a.id}
                    selected={addressId === a.id}
                    onSelect={() => setAddressId(a.id)}
                    title={a.label}
                    text={`${a.recipient} · ${a.line}`}
                  />
                ))}
              </div>
              <FieldError message={err.address_id} />
            </div>
          ) : (
            <div>
              <span className="label">Alamat lengkap pengiriman</span>
              <input type="hidden" name="guest_address" value={JSON.stringify({ country: addrCountry, ...addr })} />
              <div className="mb-5">
                <CountryTabs
                  value={addrCountry}
                  onChange={(c) => {
                    setAddr((v) => ({ ...v, ...switchCountry(v, c) }));
                    setAddrCountry(c);
                  }}
                />
              </div>
              <AddressFields
                country={addrCountry}
                values={addr}
                errors={err}
                prefix="addr."
                onChange={(patch) => setAddr((v) => ({ ...v, ...patch }))}
              />
            </div>
          )}
        </div>
      </Step>

      {/* 4. Contact */}
      <Step
        number="04"
        title="Data diri & kontak"
        subtitle={guest ? "Sesuai identitas. Kami menghubungi Anda lewat WhatsApp atau email." : "Dari akun Anda. Pilih nomor yang ingin dihubungi."}
      >
        {account ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-2xl bg-silver-50 px-5 py-4 ring-1 ring-silver-200">
              <span className="text-sm">
                <span className="block text-xs text-silver-500">Nama</span>
                <span className="font-semibold text-ink-900">{account.full_name}</span>
              </span>
              <span className="text-sm">
                <span className="block text-xs text-silver-500">Email</span>
                <span className="font-semibold text-ink-900">{account.email}</span>
              </span>
            </div>
            <div>
              <span className="label">Nomor WhatsApp</span>
              <input type="hidden" name="phone_id" value={phoneId} />
              <div role="radiogroup" aria-label="Nomor tersimpan" className="grid gap-2.5 sm:grid-cols-2">
                {account.phones.map((p) => (
                  <RadioCard
                    key={p.id}
                    selected={phoneId === p.id}
                    onSelect={() => setPhoneId(p.id)}
                    title={formatPhone(p.phone)}
                    text={`${p.primary ? "Utama" : "Cadangan"}${p.verified ? " · Terverifikasi" : ""}`}
                  />
                ))}
              </div>
              <FieldError message={err.phone_id} />
            </div>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nama lengkap" error={err.full_name}>
              <input
                name="full_name"
                autoComplete="name"
                value={guestInfo.full_name}
                onChange={(e) => setGuestInfo({ ...guestInfo, full_name: e.target.value })}
                className="input"
                maxLength={120}
              />
            </Field>
            <Field label="Email" error={err.email}>
              <input
                name="email"
                type="email"
                autoComplete="email"
                value={guestInfo.email}
                onChange={(e) => setGuestInfo({ ...guestInfo, email: e.target.value })}
                className="input"
                maxLength={200}
              />
            </Field>
            <Field label="Nomor WhatsApp" error={err.whatsapp} as="div">
              <PhoneField name="whatsapp" value={phone} onChange={setPhone} invalid={Boolean(err.whatsapp)} />
            </Field>
            {handover === "meetup" && (
              <Field label="Kota domisili" error={err.domicile_city}>
                <input
                  name="domicile_city"
                  autoComplete="address-level2"
                  value={guestInfo.domicile_city}
                  onChange={(e) => setGuestInfo({ ...guestInfo, domicile_city: e.target.value })}
                  className="input"
                  placeholder={direction === "import" ? "Contoh: Surabaya" : "Contoh: Taichung"}
                  maxLength={120}
                />
              </Field>
            )}
          </div>
        )}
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

        <ul className="mb-6 space-y-2.5 text-sm text-white/80">
          {[
            "Tim b'OrderLink akan menghubungi Anda paling lama 1 hari kerja untuk membahas barang pesanan Anda, lalu mengirim penawaran.",
            guest
              ? "Kami menghubungi lewat WhatsApp atau email yang Anda isi di form ini."
              : "Kami menghubungi lewat WhatsApp, email, atau chat di halaman akun Anda.",
            "Konfirmasi pengajuan juga dikirim ke email Anda.",
          ].map((t) => (
            <li key={t} className="flex items-start gap-2.5">
              <IconCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-400" strokeWidth={2.4} />
              {t}
            </li>
          ))}
        </ul>

        <label className="flex cursor-pointer items-start gap-3 border-t border-white/10 pt-6 text-sm text-white/80">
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

function RadioCard({ selected, onSelect, title, text }: { selected: boolean; onSelect: () => void; title: string; text: string }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={`flex items-start gap-3 rounded-2xl border px-4 py-3 text-left transition duration-500 ease-premium ${
        selected ? "border-brand-400 bg-brand-50/60 ring-4 ring-brand-100" : "border-silver-200 bg-white hover:border-silver-400"
      }`}
    >
      <span className={`mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 ${selected ? "border-brand-500" : "border-silver-400"}`}>
        {selected && <span className="h-2 w-2 rounded-full bg-brand-500" />}
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-ink-900">{title}</span>
        <span className="block text-sm text-silver-600">{text}</span>
      </span>
    </button>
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
  as: Tag = "label",
  children,
}: {
  label: string;
  optional?: boolean;
  hint?: string;
  error?: string;
  /** "div" when the field holds several controls. */
  as?: "label" | "div";
  children: ReactNode;
}) {
  return (
    <Tag className="block">
      <span className="label">
        {label}
        {optional && <span className="ml-1 font-normal text-silver-500">(opsional)</span>}
      </span>
      {children}
      {hint && !error && <span className="hint block">{hint}</span>}
      <FieldError message={error} />
    </Tag>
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
