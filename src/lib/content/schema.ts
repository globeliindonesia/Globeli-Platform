/**
 * Editable website copy (CMS → Konten). Client-safe.
 *
 * Each section has a key (one row in public.site_content), the fields the editor shows, and the default copy.
 * Saved values override the defaults field by field; anything missing or invalid falls back to the default.
 *
 * Text conventions for editors:
 *   **tebal**          bold
 *   blank line         new paragraph (fields marked `paragraphs`)
 *   {negara}           open routes, e.g. "Singapura, Taiwan, Australia, Hong Kong, dan Jepang" (from CMS countries)
 *   {negara_berikutnya} upcoming routes
 *   {nama}             the country of a route card (Rute section only)
 *   {brand} / {perusahaan}  b'OrderLink / Borderlink
 *   {poin_daftar} {poin_ajak} {nilai_poin} {belanja_per_poin} {min_tukar}  loyalty numbers from CMS → Loyalty
 */

export type TextField = {
  name: string;
  label: string;
  type: "text" | "textarea";
  hint?: string;
  /** Max characters (default 160 for text, 1500 for textarea). */
  max?: number;
  /** May be left empty (the element is hidden). */
  optional?: boolean;
};
export type StringsField = {
  name: string;
  label: string;
  type: "strings";
  itemLabel: string;
  min: number;
  maxItems: number;
  hint?: string;
  max?: number;
};
export type ItemsField = {
  name: string;
  label: string;
  type: "items";
  itemLabel: string;
  min: number;
  maxItems: number;
  hint?: string;
  fields: TextField[];
};
export type Field = TextField | StringsField | ItemsField;

type Value = string | string[] | Record<string, string>[];
export type SectionDef<T extends Record<string, Value>> = {
  page: string;
  label: string;
  description: string;
  /** Where to see it on the website. */
  href: string;
  /** Placeholders this section understands (shown as help in the editor). */
  tokens?: readonly string[];
  fields: Field[];
  defaults: T;
};

const section = <T extends Record<string, Value>>(s: SectionDef<T>) => s;

const t = (name: string, label: string, extra: Partial<TextField> = {}): TextField => ({ name, label, type: "text", ...extra });
const ta = (name: string, label: string, extra: Partial<TextField> = {}): TextField => ({ name, label, type: "textarea", ...extra });
const heading = (prefix = ""): TextField[] => [
  t(`${prefix}eyebrow`, "Label kecil di atas judul", { max: 60 }),
  t(`${prefix}title`, "Judul", { max: 120 }),
  t(`${prefix}titleAccent`, "Judul, bagian oranye", { max: 120, optional: true, hint: "Lanjutan judul yang diberi warna oranye." }),
];

const ROUTES = ["{negara}"] as const;

export const CONTENT = {
  "home.hero": section({
    page: "Beranda",
    label: "Hero (paling atas)",
    description: "Judul besar, kalimat pembuka dan tombol di samping globe.",
    href: "/",
    tokens: ROUTES,
    fields: [
      t("title", "Judul", { max: 80 }),
      t("titleAccent", "Judul, bagian oranye", { max: 80 }),
      ta("intro", "Paragraf 1", { max: 400 }),
      ta("diaspora", "Paragraf 2", { max: 400, optional: true }),
      t("ctaPrimary", "Tombol utama (ke Minta Beliin)", { max: 40 }),
      t("ctaSecondary", "Tombol kedua (ke Katalog)", { max: 40 }),
      { name: "checks", label: "Poin singkat di bawah tombol", type: "strings", itemLabel: "Poin", min: 1, maxItems: 4, max: 40 },
      t("globeHint", "Petunjuk di bawah globe", { max: 120 }),
    ],
    defaults: {
      title: "Belanja lintas negara,",
      titleAccent: "semudah di rumah sendiri.",
      intro:
        "Barang incaran **sulit dicari** atau **telat masuk Indonesia?** Kami belikan langsung dari {negara}, lalu kirim sampai ke rumah Anda.",
      diaspora: "Tinggal di luar negeri dan kangen produk Indonesia? Kami belikan **kapan saja** dan kirim ke tempat Anda.",
      ctaPrimary: "Mau Beli Apa?",
      ctaSecondary: "Lihat Katalog",
      checks: ["Harga all-in", "Dibelikan tim kami", "Ekspedisi atau handcarry"],
      globeHint: "Geser untuk memutar globe. Klik negara untuk langsung minta beliin.",
    },
  }),

  "home.promises": section({
    page: "Beranda",
    label: "Keunggulan (strip di bawah hero)",
    description: "Empat janji layanan dengan ikon.",
    href: "/",
    fields: [
      {
        name: "items",
        label: "Keunggulan",
        type: "items",
        itemLabel: "Keunggulan",
        min: 1,
        maxItems: 4,
        hint: "Ikon mengikuti urutan: label harga, perisai, nota, globe.",
        fields: [t("title", "Judul", { max: 40 }), ta("text", "Teks", { max: 160 })],
      },
    ],
    defaults: {
      items: [
        { title: "Harga all-in", text: "Barang, jasa, dan ongkir dalam satu angka. Tanpa tagihan susulan." },
        { title: "Dibelikan tim kami", text: "Kami belikan langsung dari toko pilihan Anda di negara asal." },
        { title: "Jelas sebelum bayar", text: "Penawaran tertulis dulu. Anda membayar hanya jika setuju." },
        { title: "Dua arah", text: "Luar negeri ke Indonesia, dan Indonesia untuk diaspora." },
      ],
    },
  }),

  "home.services": section({
    page: "Beranda",
    label: "Layanan",
    description: "Dua kartu layanan: Katalog dan Minta Beliin.",
    href: "/#layanan",
    tokens: ROUTES,
    fields: [
      ...heading(),
      ta("description", "Deskripsi", { max: 300 }),
      t("katalogTitle", "Kartu Katalog: judul", { max: 60 }),
      ta("katalogText", "Kartu Katalog: teks", { max: 300 }),
      { name: "katalogPoints", label: "Kartu Katalog: poin", type: "strings", itemLabel: "Poin", min: 1, maxItems: 5, max: 80 },
      t("katalogCta", "Kartu Katalog: tombol", { max: 40 }),
      t("titipTitle", "Kartu Minta Beliin: judul", { max: 60 }),
      ta("titipText", "Kartu Minta Beliin: teks", { max: 300 }),
      { name: "titipPoints", label: "Kartu Minta Beliin: poin", type: "strings", itemLabel: "Poin", min: 1, maxItems: 5, max: 80 },
      t("titipCta", "Kartu Minta Beliin: tombol", { max: 40 }),
    ],
    defaults: {
      eyebrow: "Layanan",
      title: "Dua cara belanja,",
      titleAccent: "satu standar layanan.",
      description: "Pilih barang dari katalog kami, atau minta kami belikan barang apa pun yang Anda cari.",
      katalogTitle: "Katalog b'OrderLink",
      katalogText: "Barang pilihan yang kami kurasi langsung dari {negara}. Harga sudah final, termasuk ongkir ke Indonesia.",
      katalogPoints: ["Harga tetap, tanpa hitung-hitungan", "Produk dipilih dan dicek tim kami", "Pesan, bayar, tunggu di rumah"],
      katalogCta: "Lihat katalog",
      titipTitle: "Minta Beliin",
      titipText:
        "Ada barang incaran yang tidak ada di katalog? Kirim link atau detail barangnya. Kami belikan di negara asal dan kirim ke Anda.",
      titipPoints: ["Cukup kirim link atau deskripsi barang", "Penawaran harga all-in sebelum bayar", "Luar negeri ⇄ Indonesia, dua arah"],
      titipCta: "Ajukan permintaan",
    },
  }),

  "home.shipping": section({
    page: "Beranda",
    label: "Pengiriman",
    description: "Bagian gelap: Ekspedisi (reguler) dan Handcarry (premium), cara terima barang.",
    href: "/#layanan",
    fields: [
      ...heading(),
      ta("description", "Deskripsi", { max: 300 }),
      t("handoverLabel", "Label \"Cara terima\"", { max: 30 }),
      t("regularBadge", "Ekspedisi: label kecil", { max: 20 }),
      t("regularTitle", "Ekspedisi: judul", { max: 40 }),
      ta("regularText", "Ekspedisi: teks", { max: 300 }),
      { name: "regularPoints", label: "Ekspedisi: poin", type: "strings", itemLabel: "Poin", min: 1, maxItems: 5, max: 80 },
      t("regularHandoverTitle", "Ekspedisi: cara terima, judul", { max: 40 }),
      t("regularHandoverText", "Ekspedisi: cara terima, teks", { max: 120 }),
      t("premiumBadge", "Handcarry: label kecil", { max: 20 }),
      t("premiumTitle", "Handcarry: judul", { max: 40 }),
      ta("premiumText", "Handcarry: teks", { max: 300 }),
      { name: "premiumPoints", label: "Handcarry: poin", type: "strings", itemLabel: "Poin", min: 1, maxItems: 5, max: 80 },
      t("airportTitle", "Handcarry: ambil di bandara, judul", { max: 40 }),
      t("airportText", "Handcarry: ambil di bandara, teks", { max: 120 }),
      t("localTitle", "Handcarry: ekspedisi lokal, judul", { max: 40 }),
      t("localText", "Handcarry: ekspedisi lokal, teks", { max: 120 }),
      ta("footnote", "Catatan di bawah kartu", { max: 500, optional: true }),
    ],
    defaults: {
      eyebrow: "Pengiriman",
      title: "Pilih cara barang Anda",
      titleAccent: "sampai.",
      description: "Ongkos kirim selalu sudah termasuk dalam penawaran. Anda tinggal memilih yang paling sesuai.",
      handoverLabel: "Cara terima",
      regularBadge: "Reguler",
      regularTitle: "Ekspedisi",
      regularText: "Dikirim melalui mitra ekspedisi internasional. Pilihan paling hemat untuk sebagian besar barang.",
      regularPoints: ["Hemat untuk barang besar atau banyak", "Pengiriman terjadwal dan terlacak", "Ongkir sudah termasuk penawaran"],
      regularHandoverTitle: "Diantar ke rumah",
      regularHandoverText: "Lewat kurir atau jasa ekspedisi sampai alamat Anda.",
      premiumBadge: "Premium",
      premiumTitle: "Handcarry",
      premiumText:
        "Dibawa langsung oleh tim Borderlink dalam perjalanan kami. Untuk barang bernilai tinggi, rapuh, atau yang Anda perlukan lebih cepat.",
      premiumPoints: [
        "Ditangani pribadi, dari toko sampai bandara tujuan",
        "Ideal untuk barang bernilai dan rapuh",
        "Mengikuti jadwal perjalanan tim kami",
      ],
      airportTitle: "Ambil di bandara",
      airportText: "Langsung di bandara tujuan, misalnya Soekarno-Hatta atau Taoyuan.",
      localTitle: "Ekspedisi lokal",
      localText: "Dari bandara, kami teruskan ke alamat Anda.",
      footnote:
        "Ambil langsung hanya di bandara tujuan dan hanya untuk Handcarry: Soekarno-Hatta di Indonesia, Changi di Singapura, Taoyuan di Taiwan, Sydney di Australia, Chek Lap Kok di Hong Kong, Narita di Jepang. Pengiriman ekspedisi selalu diantar ke alamat Anda. Semua pembayaran lunas di awal, tidak ada COD.",
    },
  }),

  "home.how": section({
    page: "Beranda",
    label: "Cara kerja",
    description: "Langkah-langkah memesan.",
    href: "/#cara-kerja",
    fields: [
      t("eyebrow", "Label kecil di atas judul", { max: 60 }),
      t("title", "Judul", { max: 120 }),
      ta("description", "Deskripsi", { max: 300 }),
      {
        name: "steps",
        label: "Langkah",
        type: "items",
        itemLabel: "Langkah",
        min: 3,
        maxItems: 6,
        hint: "Ikon mengikuti urutan: link, chat, nota, dompet, kotak, globe.",
        fields: [t("title", "Judul", { max: 60 }), ta("text", "Teks", { max: 220 })],
      },
      t("cta", "Tombol", { max: 50 }),
    ],
    defaults: {
      eyebrow: "Cara Kerja",
      title: "Lima langkah, tanpa ribet.",
      description: "Kami yang mengurus pembelian, pengiriman, dan komunikasinya. Anda cukup memilih barang.",
      steps: [
        { title: "Kirim permintaan", text: "Isi form: barang yang dicari, foto, link toko jika ada, negara asal, dan cara terima." },
        {
          title: "Diskusi dengan tim kami",
          text: "Tim kami menghubungi Anda lewat WhatsApp, email, atau chat untuk membahas detail barang pesanan.",
        },
        { title: "Terima penawaran kami", text: "Setelah detail jelas, kami kirim satu harga final: barang, jasa, dan ongkir." },
        { title: "Persetujuan dan pembayaran", text: "Setuju dengan penawaran? Lakukan pembayaran penuh, lalu kami belikan barangnya." },
        { title: "Barang sampai", text: "Diantar ke alamat Anda. Untuk Handcarry, bisa juga diambil langsung di bandara tujuan." },
      ],
      cta: "Ajukan permintaan sekarang",
    },
  }),

  "home.routes": section({
    page: "Beranda",
    label: "Rute",
    description: "Kartu per negara (otomatis dari daftar rute yang buka) dan papan rute berikutnya.",
    href: "/#rute",
    tokens: ["{nama}"],
    fields: [
      t("eyebrow", "Label kecil di atas judul", { max: 60 }),
      t("titlePrefix", "Judul (sebelum daftar negara)", { max: 60, hint: "Daftar negara yang buka ditambahkan otomatis dengan warna oranye." }),
      ta("description", "Deskripsi", { max: 400 }),
      t("outboundLabel", "Tiket 1: label", { max: 60, hint: "{nama} = nama negara di kartu." }),
      t("outboundDetail", "Tiket 1: teks", { max: 120 }),
      t("inboundLabel", "Tiket 2: label", { max: 60 }),
      t("inboundDetail", "Tiket 2: teks", { max: 120 }),
      t("upcomingEyebrow", "Rute berikutnya: label kecil", { max: 40 }),
      t("upcomingTitle", "Rute berikutnya: judul", { max: 60 }),
      t("upcomingTitleAccent", "Rute berikutnya: judul oranye", { max: 60, optional: true }),
      ta("upcomingText", "Rute berikutnya: teks", { max: 400 }),
      t("upcomingCta", "Rute berikutnya: tombol WhatsApp", { max: 40 }),
      t("upcomingStatus", "Rute berikutnya: status", { max: 20 }),
    ],
    defaults: {
      eyebrow: "Rute",
      titlePrefix: "Mulai dari",
      description:
        "Setiap rute mencakup seluruh negeri, bukan hanya satu kota, dan berjalan dua arah: belanja dari luar negeri ke Indonesia, atau kirim produk Indonesia untuk diaspora.",
      outboundLabel: "Belanja dari {nama}",
      outboundDetail: "Barang dari toko di {nama}, dikirim ke seluruh Indonesia.",
      inboundLabel: "Untuk diaspora di {nama}",
      inboundDetail: "Produk Indonesia untuk Anda yang tinggal di {nama}.",
      upcomingEyebrow: "Segera hadir",
      upcomingTitle: "Rute",
      upcomingTitleAccent: "berikutnya.",
      upcomingText:
        "Kami membuka rute baru secara bertahap, satu per satu dan dua arah dengan Indonesia. Negara yang Anda tuju belum ada? Tanyakan saja, kami cek kemungkinannya.",
      upcomingCta: "Tanya rute lain",
      upcomingStatus: "Segera",
    },
  }),

  "home.audience": section({
    page: "Beranda",
    label: "Untuk siapa",
    description: "Dua kartu: pembeli di Indonesia dan diaspora di luar negeri.",
    href: "/",
    tokens: ROUTES,
    fields: [
      t("eyebrow", "Label kecil di atas judul", { max: 60 }),
      t("title", "Judul", { max: 120 }),
      t("localTag", "Kartu 1: label", { max: 40 }),
      t("localTitle", "Kartu 1: judul", { max: 80 }),
      ta("localText", "Kartu 1: teks", { max: 300 }),
      t("localFrom", "Kartu 1: dari", { max: 30 }),
      t("localTo", "Kartu 1: ke", { max: 30 }),
      t("abroadTag", "Kartu 2: label", { max: 40 }),
      t("abroadTitle", "Kartu 2: judul", { max: 80 }),
      ta("abroadText", "Kartu 2: teks", { max: 300 }),
      t("abroadFrom", "Kartu 2: dari", { max: 30 }),
      t("abroadTo", "Kartu 2: ke", { max: 30 }),
    ],
    defaults: {
      eyebrow: "Untuk Siapa",
      title: "Di mana pun Anda berada.",
      localTag: "Anda di Indonesia",
      localTitle: "Belanja langsung dari luar negeri.",
      localText: "Skincare, camilan, gadget, fashion, hingga barang edisi terbatas dari toko di {negara}, tanpa perlu ke sana.",
      localFrom: "Luar negeri",
      localTo: "Indonesia",
      abroadTag: "Anda di luar negeri",
      abroadTitle: "Rasa rumah, dikirim ke perantauan.",
      abroadText: "Untuk PMI, pelajar, dan diaspora Indonesia: produk favorit dari tanah air, dikirim sesuai aturan negara tujuan.",
      abroadFrom: "Indonesia",
      abroadTo: "Luar negeri",
    },
  }),

  "home.faq": section({
    page: "Beranda",
    label: "FAQ",
    description: "Pertanyaan yang sering diajukan.",
    href: "/#faq",
    tokens: ["{negara}", "{negara_berikutnya}"],
    fields: [
      t("eyebrow", "Label kecil di atas judul", { max: 60 }),
      t("title", "Judul", { max: 120 }),
      ta("description", "Deskripsi", { max: 300 }),
      {
        name: "items",
        label: "Pertanyaan",
        type: "items",
        itemLabel: "Pertanyaan",
        min: 1,
        maxItems: 25,
        fields: [t("q", "Pertanyaan", { max: 160 }), ta("a", "Jawaban", { max: 1200 })],
      },
    ],
    defaults: {
      eyebrow: "FAQ",
      title: "Pertanyaan yang sering diajukan.",
      description: "Belum menemukan jawabannya? Tulis pertanyaan Anda di kolom catatan saat mengisi form Minta Beliin.",
      items: [
        {
          q: "Apa bedanya Katalog dan Minta Beliin?",
          a: "Katalog berisi barang pilihan kami dengan harga final yang sudah termasuk ongkir, jadi Anda bisa langsung pesan. Minta Beliin untuk barang lain yang Anda cari sendiri: kirim link atau deskripsinya, lalu kami beri penawaran harga.",
        },
        {
          q: "Apakah harga sudah termasuk ongkos kirim?",
          a: "Ya. Harga katalog dan penawaran Minta Beliin adalah harga all-in: harga barang, jasa Borderlink, dan ongkos kirim. Rincian yang termasuk selalu dituliskan di penawaran sebelum Anda membayar.",
        },
        {
          q: "Kapan saya membayar?",
          a: "Setelah Anda menyetujui penawaran. Pembayaran dilakukan penuh di awal, lalu kami membelikan barangnya. Tidak ada biaya apa pun sebelum Anda setuju.",
        },
        {
          q: "Bagaimana jika barang ternyata tidak tersedia?",
          a: "Kami akan menghubungi Anda untuk menawarkan pengganti, atau mengembalikan dana Anda jika tidak ada pengganti yang cocok.",
        },
        {
          q: "Apa itu layanan handcarry?",
          a: "Handcarry adalah layanan premium: barang dibawa langsung oleh tim Borderlink dalam perjalanan kami, bukan lewat ekspedisi. Cocok untuk barang bernilai tinggi atau rapuh. Waktunya mengikuti jadwal perjalanan tim.",
        },
        {
          q: "Bisakah saya mengambil barang langsung?",
          a: "Bisa, khusus layanan Handcarry, dan hanya di bandara tujuan: Soekarno-Hatta (Indonesia), Changi (Singapura), Taoyuan (Taiwan), Sydney (Australia), Chek Lap Kok (Hong Kong), atau Narita (Jepang). Pilih “Ambil di bandara” di form; waktu dan titik temunya kami atur bersama sesuai jadwal penerbangan tim. Kalau tidak bisa ke bandara, pilih “Diteruskan ke ekspedisi lokal”: dari bandara kami kirim ke alamat Anda. Ini bukan COD, pembayaran tetap lunas di awal. Pengiriman reguler lewat ekspedisi selalu diantar ke alamat Anda.",
        },
        {
          q: "Barang apa yang tidak bisa dikirim?",
          a: "Barang yang dilarang atau dibatasi oleh negara asal atau tujuan, misalnya produk olahan daging (aturan Taiwan sangat ketat), cairan mudah terbakar, baterai lepas, senjata, dan obat keras. Kami akan memberi tahu saat memeriksa permintaan Anda.",
        },
        {
          q: "Perlukah saya membuat akun?",
          a: "Tidak wajib. Tapi dengan akun (daftar dengan email, nomor HP, Google, atau Facebook), data diri dan alamat Anda tersimpan, form terisi otomatis, dan status setiap permintaan bisa Anda pantau di halaman Akun.",
        },
        {
          q: "Apakah akan ada negara lain?",
          a: "Ya. Setelah {negara}, kami berencana membuka {negara_berikutnya}.",
        },
      ],
    },
  }),

  "home.cta": section({
    page: "Beranda",
    label: "Ajakan penutup (kotak oranye)",
    description: "Kotak oranye besar di bagian bawah beranda.",
    href: "/",
    fields: [
      t("title", "Judul", { max: 80 }),
      t("titleAccent", "Judul, bagian gelap", { max: 80, optional: true }),
      ta("text", "Teks", { max: 300 }),
      t("ctaPrimary", "Tombol utama (ke Minta Beliin)", { max: 40 }),
      t("ctaSecondary", "Tombol kedua (ke Katalog)", { max: 40 }),
      t("watermark", "Tulisan besar transparan", { max: 30 }),
    ],
    defaults: {
      title: "Ada barang incaran",
      titleAccent: "di luar negeri?",
      text: "Ceritakan barangnya. Kami cek, beri penawaran all-in, lalu urus sisanya sampai barang di tangan Anda.",
      ctaPrimary: "Min, Beliin Ini Dong!",
      ctaSecondary: "Lihat Katalog",
      watermark: "BEYOND BORDERS",
    },
  }),

  "titip.intro": section({
    page: "Minta Beliin",
    label: "Teks samping form",
    description: "Judul, penjelasan dan langkah di samping form Minta Beliin.",
    href: "/minta-beliin?tamu=1",
    fields: [
      ...heading(),
      ta("intro", "Penjelasan", { max: 400 }),
      {
        name: "steps",
        label: "Langkah",
        type: "items",
        itemLabel: "Langkah",
        min: 2,
        maxItems: 7,
        fields: [t("title", "Judul", { max: 60 }), t("text", "Teks", { max: 140 })],
      },
    ],
    defaults: {
      eyebrow: "Minta Beliin",
      title: "Barang apa yang",
      titleAccent: "Anda cari?",
      intro:
        "Isi form ini. Tim kami menghubungi Anda untuk membahas barangnya, lalu mengirim penawaran harga all-in. Gratis, dan tidak mengikat.",
      steps: [
        { title: "Kirim permintaan", text: "Sekarang, lewat form ini." },
        { title: "Diskusi dengan tim kami", text: "Kami hubungi Anda untuk membahas detail barang pesanan." },
        { title: "Terima penawaran kami", text: "Harga barang, jasa, dan ongkir dalam satu angka." },
        { title: "Persetujuan dan pembayaran", text: "Baru setelah itu kami belikan." },
        { title: "Barang sampai", text: "Diantar ke alamat. Handcarry: ambil di bandara atau lewat ekspedisi lokal." },
      ],
    },
  }),

  "katalog.soon": section({
    page: "Katalog",
    label: "Halaman katalog (segera hadir)",
    description: "Tampil sampai modul produk siap.",
    href: "/katalog",
    tokens: ROUTES,
    fields: [
      ...heading(),
      ta("text", "Teks", { max: 400 }),
      t("ctaPrimary", "Tombol utama (ke Minta Beliin)", { max: 40 }),
      t("ctaSecondary", "Tombol kedua (ke beranda)", { max: 40 }),
    ],
    defaults: {
      eyebrow: "Katalog b'OrderLink",
      title: "Kurasi pertama kami",
      titleAccent: "sedang disiapkan.",
      text: "Barang pilihan dari {negara}, dengan harga final yang sudah termasuk ongkir ke Indonesia. Sambil menunggu, Anda bisa langsung minta beliin barang apa pun.",
      ctaPrimary: "Minta beliin sekarang",
      ctaSecondary: "Kembali ke beranda",
    },
  }),

  "referral.invite": section({
    page: "Undangan teman",
    label: "Halaman undangan (link referral)",
    description: "Halaman yang dibuka teman dari link undangan pelanggan. Angka poin otomatis dari CMS → Loyalty.",
    href: "/undang/BLCONTOH",
    tokens: ["{negara}", "{poin_daftar}", "{poin_ajak}", "{nilai_poin}", "{belanja_per_poin}", "{min_tukar}"],
    fields: [
      ...heading(),
      ta("intro", "Teks pembuka", { max: 400 }),
      {
        name: "benefits",
        label: "Keuntungan",
        type: "items",
        itemLabel: "Keuntungan",
        min: 1,
        maxItems: 4,
        fields: [t("title", "Judul", { max: 80 }), ta("text", "Penjelasan", { max: 240 })],
      },
      t("cta", "Tombol daftar", { max: 40 }),
      t("ctaPlain", "Tombol saat program referral dijeda", { max: 40 }),
    ],
    defaults: {
      eyebrow: "Undangan",
      title: "Teman Anda mengajak belanja",
      titleAccent: "lintas negara.",
      intro:
        "{brand} membelikan barang dari {negara}, lalu mengirimnya ke rumah Anda. Tinggal di luar negeri? Minta beliin produk Indonesia juga bisa.",
      benefits: [
        { title: "{poin_daftar} poin untuk Anda", text: "Masuk setelah Anda daftar dan melengkapi data diri. 1 poin = {nilai_poin}." },
        { title: "Poin dari setiap belanja", text: "1 poin setiap kelipatan {belanja_per_poin}. Pakai sebagai potongan harga kapan saja." },
        {
          title: "Tukar jadi saldo",
          text: "Mulai {min_tukar} poin, tukar ke Saldo Borderlink untuk belanja atau dicairkan ke rekening.",
        },
      ],
      cta: "Daftar dengan kode ini",
      ctaPlain: "Daftar sekarang",
    },
  }),

  "legal.terms": section({
    page: "Syarat & Ketentuan",
    label: "Syarat & Ketentuan",
    description: "Halaman syarat dan ketentuan layanan. Tinjau bersama penasihat hukum sebelum diluncurkan.",
    href: "/syarat-ketentuan",
    tokens: ["{perusahaan}", "{brand}"],
    fields: [
      t("eyebrow", "Label kecil di atas judul", { max: 60 }),
      t("title", "Judul", { max: 80 }),
      t("subtitle", "Subjudul", { max: 200, optional: true }),
      {
        name: "sections",
        label: "Pasal",
        type: "items",
        itemLabel: "Pasal",
        min: 1,
        maxItems: 30,
        hint: "Pisahkan paragraf dalam satu pasal dengan baris kosong.",
        fields: [t("title", "Judul pasal", { max: 120 }), ta("body", "Isi", { max: 4000 })],
      },
    ],
    defaults: {
      eyebrow: "Ketentuan Layanan",
      title: "Syarat & Ketentuan",
      subtitle: "Berlaku untuk seluruh layanan {perusahaan}.",
      sections: [
        {
          title: "1. Layanan",
          body: "{perusahaan} ({brand}) menyediakan dua layanan: Katalog, yaitu barang pilihan dengan harga final, dan Minta Beliin, yaitu pembelian barang atas permintaan pelanggan dari negara asal yang dilayani.",
        },
        {
          title: "2. Permintaan dan penawaran",
          body: "Mengirim form Minta Beliin tidak dikenai biaya dan tidak mengikat.\n\nSetelah memeriksa permintaan, kami mengirim penawaran harga all-in yang mencakup harga barang, jasa, dan ongkos kirim sesuai metode yang dipilih. Rincian yang termasuk dan masa berlaku penawaran dicantumkan di penawaran.\n\nKami dapat menolak permintaan, misalnya untuk barang yang dilarang atau dibatasi oleh negara asal atau tujuan.",
        },
        {
          title: "3. Pembayaran",
          body: "Pembayaran dilakukan penuh di awal setelah pelanggan menyetujui penawaran. Barang dibelikan setelah pembayaran kami terima.",
        },
        {
          title: "4. Barang tidak tersedia",
          body: "Jika setelah pembayaran barang ternyata tidak tersedia atau tidak dapat dibeli, kami akan menghubungi pelanggan untuk menawarkan pengganti atau mengembalikan dana untuk barang tersebut.",
        },
        {
          title: "5. Pengiriman dan serah terima",
          body: "Pengiriman reguler dilakukan melalui mitra ekspedisi. Layanan handcarry (premium) mengikuti jadwal perjalanan tim kami. Estimasi waktu disampaikan di penawaran.\n\nBarang diserahkan dengan diantar ke alamat pelanggan. Untuk layanan Handcarry, barang dibawa tim sampai bandara tujuan, lalu diambil langsung oleh pelanggan di bandara tersebut (Soekarno-Hatta, Changi, Taoyuan, Sydney, Hong Kong Chek Lap Kok, atau Narita) atau diteruskan lewat ekspedisi lokal ke alamat pelanggan. Pengambilan langsung di luar bandara tidak tersedia. Tidak ada pembayaran di tempat (COD): semua pembayaran lunas di awal.",
        },
        {
          title: "6. Barang terlarang",
          body: "Pelanggan bertanggung jawab atas kebenaran informasi barang. Kami tidak melayani barang yang melanggar hukum atau aturan impor dan ekspor negara asal maupun tujuan.",
        },
        {
          title: "7. Data pribadi",
          body: "Data yang Anda isi hanya digunakan untuk memproses permintaan dan menghubungi Anda, dan tidak dijual kepada pihak lain.",
        },
      ],
    },
  }),

  "site.footer": section({
    page: "Umum",
    label: "Footer",
    description: "Teks singkat di footer setiap halaman.",
    href: "/",
    tokens: ["{negara}", "{perusahaan}"],
    fields: [ta("about", "Tentang kami", { max: 300 })],
    defaults: {
      about:
        "{perusahaan} membantu orang Indonesia belanja lintas negara, dari {negara} ke Indonesia, dan dari Indonesia untuk diaspora di luar negeri.",
    },
  }),

  "site.seo": section({
    page: "Umum",
    label: "SEO (Google & media sosial)",
    description: "Deskripsi yang muncul di hasil Google dan saat link dibagikan.",
    href: "/",
    fields: [ta("description", "Deskripsi situs", { max: 300, hint: "Idealnya 120–160 karakter." })],
    defaults: {
      description:
        "Barang yang sulit dicari atau telat masuk Indonesia? Kami belikan dari Singapura, Taiwan, Australia, Hong Kong, dan Jepang lalu kirim ke rumah Anda. Diaspora di luar negeri juga bisa minta beliin produk Indonesia. Harga all-in termasuk ongkir.",
    },
  }),
};

export type ContentKey = keyof typeof CONTENT;
export type ContentOf<K extends ContentKey> = (typeof CONTENT)[K]["defaults"];
export const CONTENT_KEYS = Object.keys(CONTENT) as ContentKey[];
export const CONTENT_PAGES = [...new Set(CONTENT_KEYS.map((k) => CONTENT[k].page))];

export function isContentKey(value: string): value is ContentKey {
  return Object.prototype.hasOwnProperty.call(CONTENT, value);
}

const DEFAULT_MAX = { text: 160, textarea: 1500 } as const;

function cleanText(field: TextField | StringsField, raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const value = raw.replace(/\r\n/g, "\n").trim();
  const max = field.max ?? (field.type === "textarea" ? DEFAULT_MAX.textarea : DEFAULT_MAX.text);
  if (value.length > max) return null;
  if (field.type === "text" && value.includes("\n")) return null;
  return value;
}

/**
 * Validates editor input against the section's fields. Returns the clean data, or the first problem
 * (in Indonesian) for the editor to show.
 */
export function validateContent(key: ContentKey, raw: unknown): { data: Record<string, Value> } | { error: string } {
  const def = CONTENT[key];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { error: "Data tidak valid." };
  const input = raw as Record<string, unknown>;
  const out: Record<string, Value> = {};
  for (const field of def.fields) {
    const value = input[field.name];
    if (field.type === "strings") {
      if (!Array.isArray(value)) return { error: `${field.label}: data tidak valid.` };
      const list: string[] = [];
      for (const item of value) {
        const v = cleanText(field, item);
        if (v === null) return { error: `${field.label}: setiap ${field.itemLabel.toLowerCase()} maksimal ${field.max ?? 160} karakter.` };
        if (v) list.push(v);
      }
      if (list.length < field.min || list.length > field.maxItems) {
        return { error: `${field.label}: isi ${field.min}–${field.maxItems} ${field.itemLabel.toLowerCase()}.` };
      }
      out[field.name] = list;
    } else if (field.type === "items") {
      if (!Array.isArray(value)) return { error: `${field.label}: data tidak valid.` };
      const list: Record<string, string>[] = [];
      for (const [i, item] of value.entries()) {
        if (!item || typeof item !== "object") return { error: `${field.label}: data tidak valid.` };
        const row: Record<string, string> = {};
        for (const sub of field.fields) {
          const v = cleanText(sub, (item as Record<string, unknown>)[sub.name]);
          const max = sub.max ?? DEFAULT_MAX[sub.type];
          if (v === null) return { error: `${field.itemLabel} ${i + 1}, ${sub.label}: maksimal ${max} karakter.` };
          if (!v && !sub.optional) return { error: `${field.itemLabel} ${i + 1}: ${sub.label} wajib diisi.` };
          row[sub.name] = v;
        }
        list.push(row);
      }
      if (list.length < field.min || list.length > field.maxItems) {
        return { error: `${field.label}: isi ${field.min}–${field.maxItems} ${field.itemLabel.toLowerCase()}.` };
      }
      out[field.name] = list;
    } else {
      const v = cleanText(field, value);
      const max = field.max ?? DEFAULT_MAX[field.type];
      if (v === null) return { error: `${field.label}: maksimal ${max} karakter${field.type === "text" ? ", satu baris" : ""}.` };
      if (!v && !field.optional) return { error: `${field.label} wajib diisi.` };
      out[field.name] = v;
    }
  }
  return { data: out };
}

/** Saved data merged over the defaults, field by field (invalid or missing fields use the default). */
export function mergeContent<K extends ContentKey>(key: K, saved: unknown): ContentOf<K> {
  const def = CONTENT[key];
  const defaults = def.defaults as Record<string, Value>;
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) return def.defaults;
  const merged: Record<string, Value> = { ...defaults };
  for (const field of def.fields) {
    // Validate each field on its own so one bad field does not discard the rest.
    const single = validateContent(key, { ...defaults, [field.name]: (saved as Record<string, unknown>)[field.name] });
    if ("data" in single && (saved as Record<string, unknown>)[field.name] !== undefined) {
      merged[field.name] = single.data[field.name];
    }
  }
  return merged as ContentOf<K>;
}
