/**
 * Phone numbers and postal addresses for the countries we serve: Indonesia plus the
 * open routes Singapura, Taiwan, Australia, Hong Kong, Jepang (always in that order). Shared by client
 * forms and Server Actions, so it has no server-only imports.
 */

export const SUPPORTED_COUNTRIES = ["ID", "SG", "TW", "AU", "HK", "JP"] as const;
export type SupportedCountry = (typeof SUPPORTED_COUNTRIES)[number];

export const isSupportedCountry = (v: unknown): v is SupportedCountry =>
  typeof v === "string" && (SUPPORTED_COUNTRIES as readonly string[]).includes(v);

/* ------------------------------------------------------------------ Phone */

export type PhoneCountry = {
  code: SupportedCountry;
  name: string;
  dial: string;
  example: string;
  /** National number without the trunk "0". Mobile numbers (WhatsApp). */
  pattern: RegExp;
  /** Group sizes for display. */
  groups: number[];
};

export const PHONE_COUNTRIES: PhoneCountry[] = [
  { code: "ID", name: "Indonesia", dial: "62", example: "812 3456 7890", pattern: /^8\d{7,11}$/, groups: [3, 4, 4, 2] },
  { code: "SG", name: "Singapura", dial: "65", example: "8123 4567", pattern: /^[3689]\d{7}$/, groups: [4, 4] },
  { code: "TW", name: "Taiwan", dial: "886", example: "912 345 678", pattern: /^9\d{8}$/, groups: [3, 3, 3] },
  { code: "AU", name: "Australia", dial: "61", example: "412 345 678", pattern: /^4\d{8}$/, groups: [3, 3, 3] },
  { code: "HK", name: "Hong Kong", dial: "852", example: "5123 4567", pattern: /^[4-9]\d{7}$/, groups: [4, 4] },
  { code: "JP", name: "Jepang", dial: "81", example: "90 1234 5678", pattern: /^[789]0\d{8}$/, groups: [2, 4, 4] },
];

export const phoneCountry = (code: string) => PHONE_COUNTRIES.find((c) => c.code === code) ?? PHONE_COUNTRIES[0];

/** Local digits as typed ("0812-3456 7890", "+62 812…", "62812…") → national number "81234567890". */
export function nationalNumber(country: string, raw: string): string {
  const c = phoneCountry(country);
  let digits = raw.replace(/\D/g, "");
  if (raw.trim().startsWith("00")) digits = digits.slice(2);
  const withoutDial = digits.slice(c.dial.length).replace(/^0+/, "");
  if (digits.startsWith(c.dial) && c.pattern.test(withoutDial)) return withoutDial;
  return digits.replace(/^0+/, "");
}

/** "+6281234567890", or null when the number does not fit the country. */
export function toE164(country: string, raw: string): string | null {
  const c = phoneCountry(country);
  const national = nationalNumber(c.code, raw);
  return c.pattern.test(national) ? `+${c.dial}${national}` : null;
}

/** Splits a stored E.164 number back into country + national number. */
export function parseE164(phone: string | null | undefined): { country: SupportedCountry; national: string } | null {
  if (!phone?.startsWith("+")) return null;
  const digits = phone.slice(1);
  // Longest dial code first (886/852 before 61/62/65/81).
  const match = [...PHONE_COUNTRIES].sort((a, b) => b.dial.length - a.dial.length).find((c) => digits.startsWith(c.dial));
  return match ? { country: match.code, national: digits.slice(match.dial.length) } : null;
}

/** "+62 812 3456 7890" for display. Unknown formats are returned unchanged. */
export function formatPhone(phone: string | null | undefined): string {
  const parsed = parseE164(phone);
  if (!parsed) return phone ?? "";
  const c = phoneCountry(parsed.country);
  const parts: string[] = [];
  let rest = parsed.national;
  for (const g of c.groups) {
    if (!rest) break;
    parts.push(rest.slice(0, g));
    rest = rest.slice(g);
  }
  if (rest) parts.push(rest);
  return `+${c.dial} ${parts.join(" ")}`;
}

/* ---------------------------------------------------------------- Address */

export type AddressKey = "address" | "address_line2" | "district" | "city" | "province" | "postal_code";

export type AddressField = {
  key: AddressKey;
  label: string;
  placeholder?: string;
  required: boolean;
  options?: string[];
  hint?: string;
  /** Grid width on larger screens. */
  half?: boolean;
};

export type AddressFormat = {
  country: SupportedCountry;
  name: string;
  fields: AddressField[];
  postal: RegExp;
  postalError: string;
  /** Fixed city for city-states. */
  fixedCity?: string;
};

export const ID_PROVINCES = [
  "Aceh", "Sumatera Utara", "Sumatera Barat", "Riau", "Kepulauan Riau", "Jambi", "Sumatera Selatan",
  "Kepulauan Bangka Belitung", "Bengkulu", "Lampung", "DKI Jakarta", "Jawa Barat", "Banten", "Jawa Tengah",
  "DI Yogyakarta", "Jawa Timur", "Bali", "Nusa Tenggara Barat", "Nusa Tenggara Timur", "Kalimantan Barat",
  "Kalimantan Tengah", "Kalimantan Selatan", "Kalimantan Timur", "Kalimantan Utara", "Sulawesi Utara",
  "Gorontalo", "Sulawesi Tengah", "Sulawesi Barat", "Sulawesi Selatan", "Sulawesi Tenggara", "Maluku",
  "Maluku Utara", "Papua", "Papua Barat", "Papua Barat Daya", "Papua Selatan", "Papua Tengah", "Papua Pegunungan",
];

export const TW_CITIES = [
  "Taipei City", "New Taipei City", "Keelung City", "Taoyuan City", "Hsinchu City", "Hsinchu County",
  "Miaoli County", "Taichung City", "Changhua County", "Nantou County", "Yunlin County", "Chiayi City",
  "Chiayi County", "Tainan City", "Kaohsiung City", "Pingtung County", "Yilan County", "Hualien County",
  "Taitung County", "Penghu County", "Kinmen County", "Lienchiang County",
];

export const AU_STATES = [
  "New South Wales (NSW)", "Victoria (VIC)", "Queensland (QLD)", "Western Australia (WA)",
  "South Australia (SA)", "Tasmania (TAS)", "Australian Capital Territory (ACT)", "Northern Territory (NT)",
];

export const JP_PREFECTURES = [
  "Hokkaido",
  "Aomori",
  "Iwate",
  "Miyagi",
  "Akita",
  "Yamagata",
  "Fukushima",
  "Ibaraki",
  "Tochigi",
  "Gunma",
  "Saitama",
  "Chiba",
  "Tokyo",
  "Kanagawa",
  "Niigata",
  "Toyama",
  "Ishikawa",
  "Fukui",
  "Yamanashi",
  "Nagano",
  "Gifu",
  "Shizuoka",
  "Aichi",
  "Mie",
  "Shiga",
  "Kyoto",
  "Osaka",
  "Hyogo",
  "Nara",
  "Wakayama",
  "Tottori",
  "Shimane",
  "Okayama",
  "Hiroshima",
  "Yamaguchi",
  "Tokushima",
  "Kagawa",
  "Ehime",
  "Kochi",
  "Fukuoka",
  "Saga",
  "Nagasaki",
  "Kumamoto",
  "Oita",
  "Miyazaki",
  "Kagoshima",
  "Okinawa",
];

export const HK_REGIONS = ["Hong Kong Island", "Kowloon", "New Territories"];

export const ADDRESS_FORMATS: Record<SupportedCountry, AddressFormat> = {
  ID: {
    country: "ID",
    name: "Indonesia",
    postal: /^\d{5}$/,
    postalError: "Kode pos Indonesia 5 digit.",
    fields: [
      { key: "address", label: "Nama jalan, nomor, RT/RW", placeholder: "Jl. Melati No. 12, RT 03/RW 05", required: true },
      { key: "address_line2", label: "Perumahan / gedung / patokan", placeholder: "Perum Griya Asri Blok C2 (opsional)", required: false },
      { key: "district", label: "Kelurahan, kecamatan", placeholder: "Kel. Cempaka Putih, Kec. Cempaka Putih", required: true },
      { key: "city", label: "Kota / kabupaten", placeholder: "Jakarta Pusat", required: true, half: true },
      { key: "province", label: "Provinsi", required: true, options: ID_PROVINCES, half: true },
      { key: "postal_code", label: "Kode pos", placeholder: "10510", required: true, half: true },
    ],
  },
  SG: {
    country: "SG",
    name: "Singapura",
    postal: /^\d{6}$/,
    postalError: "Postal code Singapura 6 digit.",
    fixedCity: "Singapore",
    fields: [
      { key: "address", label: "Blok & nama jalan", placeholder: "Blk 123 Ang Mo Kio Avenue 3", required: true },
      { key: "address_line2", label: "Nomor unit & nama gedung", placeholder: "#05-12, Kebun Baru Court (opsional)", required: false, hint: "Format unit: #lantai-unit" },
      { key: "postal_code", label: "Postal code", placeholder: "560123", required: true, half: true },
    ],
  },
  TW: {
    country: "TW",
    name: "Taiwan",
    postal: /^\d{3}(\d{2,3})?$/,
    postalError: "Kode pos Taiwan 3, 5, atau 6 digit.",
    fields: [
      { key: "address", label: "Jalan, lane, alley, nomor, lantai", placeholder: "5F, No. 7, Ln. 25, Sec. 1, Zhongshan N. Rd.", required: true, hint: "Boleh ditulis dalam huruf Mandarin." },
      { key: "address_line2", label: "Gedung / kamar / asrama", placeholder: "Room 302, dormitory (opsional)", required: false },
      { key: "district", label: "Distrik (區)", placeholder: "Zhongshan District", required: true, half: true },
      { key: "city", label: "Kota / county", required: true, options: TW_CITIES, half: true },
      { key: "postal_code", label: "Kode pos", placeholder: "104", required: true, half: true },
    ],
  },
  AU: {
    country: "AU",
    name: "Australia",
    postal: /^\d{4}$/,
    postalError: "Postcode Australia 4 digit.",
    fields: [
      { key: "address", label: "Street address", placeholder: "12 George Street", required: true },
      { key: "address_line2", label: "Unit / apartemen", placeholder: "Unit 5 (opsional)", required: false },
      { key: "district", label: "Suburb", placeholder: "Parramatta", required: true, half: true },
      { key: "province", label: "State / territory", required: true, options: AU_STATES, half: true },
      { key: "postal_code", label: "Postcode", placeholder: "2150", required: true, half: true },
    ],
  },
  HK: {
    country: "HK",
    name: "Hong Kong",
    // Hong Kong has no postal codes; the field is not shown.
    postal: /^$/,
    postalError: "",
    fixedCity: "Hong Kong",
    fields: [
      { key: "address_line2", label: "Flat, lantai, blok & gedung", placeholder: "Flat A, 12/F, Block 3, Sino Centre", required: true, hint: "Hong Kong tidak memakai kode pos." },
      { key: "address", label: "Nomor & nama jalan", placeholder: "582 Nathan Road", required: true },
      { key: "district", label: "Distrik", placeholder: "Mong Kok", required: true, half: true },
      { key: "province", label: "Wilayah", required: true, options: HK_REGIONS, half: true },
    ],
  },
  JP: {
    country: "JP",
    name: "Jepang",
    postal: /^\d{3}-?\d{4}$/,
    postalError: "Kode pos Jepang 7 digit, contoh 150-0002.",
    fields: [
      { key: "postal_code", label: "Kode pos (〒)", placeholder: "150-0002", required: true, half: true },
      { key: "province", label: "Prefektur", required: true, options: JP_PREFECTURES, half: true },
      { key: "city", label: "Kota / ward (区)", placeholder: "Shibuya-ku", required: true, half: true },
      { key: "district", label: "Area & chome", placeholder: "Shibuya 2-chome", required: true, half: true },
      { key: "address", label: "Nomor blok & bangunan (banchi-go)", placeholder: "21-1", required: true, hint: "Boleh ditulis dalam huruf Jepang." },
      { key: "address_line2", label: "Nama gedung & nomor kamar", placeholder: "Hikarie 8F, Room 805 (opsional)", required: false },
    ],
  },
};

/** False for countries without postal codes (Hong Kong). */
export const usesPostalCode = (country: SupportedCountry) =>
  ADDRESS_FORMATS[country].fields.some((f) => f.key === "postal_code");

export type AddressValues = Partial<Record<AddressKey, string | null>>;

/** Returns field errors (Indonesian) and the cleaned values for the chosen country. */
export function validateAddress(
  country: SupportedCountry,
  input: AddressValues,
): { errors: Record<string, string>; values: Record<AddressKey, string | null> } {
  const format = ADDRESS_FORMATS[country];
  const errors: Record<string, string> = {};
  const values: Record<AddressKey, string | null> = {
    address: null,
    address_line2: null,
    district: null,
    city: format.fixedCity ?? null,
    province: null,
    postal_code: null,
  };
  const anyFilled = format.fields.some((f) => (input[f.key] ?? "").trim());

  for (const field of format.fields) {
    const v = (input[field.key] ?? "").trim();
    const max = field.key === "address" ? 300 : field.key === "postal_code" ? 12 : 120;
    if (!v) {
      // An empty address is allowed; a half-filled one is not.
      if (field.required && anyFilled) errors[field.key] = `Isi ${field.label.toLowerCase()}.`;
      continue;
    }
    if (v.length > (field.key === "address_line2" ? 300 : max)) errors[field.key] = "Terlalu panjang.";
    if (field.options && !field.options.includes(v)) errors[field.key] = "Pilih dari daftar.";
    if (field.key === "postal_code" && !format.postal.test(v)) errors[field.key] = format.postalError;
    values[field.key] = v;
  }
  if (!anyFilled) values.city = null;
  return { errors, values };
}

/** One-line address in the local order, for the Minta Beliin form and admin. */
export function formatAddress(country: string | null, v: AddressValues): string {
  const parts = (keys: AddressKey[]) => keys.map((k) => v[k]?.trim()).filter(Boolean) as string[];
  switch (country) {
    case "SG":
      return [...parts(["address", "address_line2"]), `Singapore ${v.postal_code ?? ""}`.trim()].join(", ");
    case "TW":
      return [...parts(["address", "address_line2", "district", "city"]), v.postal_code, "Taiwan"].filter(Boolean).join(", ");
    case "AU":
      return [
        ...parts(["address_line2", "address"]),
        [v.district, v.province?.match(/\((\w+)\)/)?.[1] ?? v.province, v.postal_code].filter(Boolean).join(" "),
        "Australia",
      ].filter(Boolean).join(", ");
    case "JP":
      return [...parts(["address_line2", "address", "district", "city", "province"]), v.postal_code ? `〒${v.postal_code}` : "", "Japan"].filter(Boolean).join(", ");
    case "HK":
      return [...parts(["address_line2", "address", "district", "province"]), "Hong Kong"].join(", ");
    default:
      return [...parts(["address", "address_line2", "district", "city", "province"]), v.postal_code].filter(Boolean).join(", ");
  }
}

/* ------------------------------------------------------------------ Account limits */

/** Per customer; also enforced by a DB trigger. The first phone is the primary one. */
export const MAX_PHONES = 2;
export const MAX_ADDRESSES = 5;
