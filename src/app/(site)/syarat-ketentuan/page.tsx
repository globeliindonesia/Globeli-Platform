import type { Metadata } from "next";
import { Eyebrow } from "@/components/site/ui";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: "Syarat & Ketentuan" };

const SECTIONS: { title: string; body: string[] }[] = [
  {
    title: "1. Layanan",
    body: [
      `${SITE.company} (${SITE.brand}) menyediakan dua layanan: Katalog, yaitu barang pilihan dengan harga final, dan Titip Beli, yaitu pembelian barang atas permintaan pelanggan dari negara asal yang dilayani.`,
    ],
  },
  {
    title: "2. Permintaan dan penawaran",
    body: [
      "Mengirim form titip beli tidak dikenai biaya dan tidak mengikat.",
      "Setelah memeriksa permintaan, kami mengirim penawaran harga all-in yang mencakup harga barang, jasa, dan ongkos kirim sesuai metode yang dipilih. Rincian yang termasuk dan masa berlaku penawaran dicantumkan di penawaran.",
      "Kami dapat menolak permintaan, misalnya untuk barang yang dilarang atau dibatasi oleh negara asal atau tujuan.",
    ],
  },
  {
    title: "3. Pembayaran",
    body: [
      "Pembayaran dilakukan penuh di awal setelah pelanggan menyetujui penawaran. Barang dibelikan setelah pembayaran kami terima.",
    ],
  },
  {
    title: "4. Barang tidak tersedia",
    body: [
      "Jika setelah pembayaran barang ternyata tidak tersedia atau tidak dapat dibeli, kami akan menghubungi pelanggan untuk menawarkan pengganti atau mengembalikan dana untuk barang tersebut.",
    ],
  },
  {
    title: "5. Pengiriman dan serah terima",
    body: [
      "Pengiriman reguler dilakukan melalui mitra ekspedisi. Layanan handcarry (premium) mengikuti jadwal perjalanan tim kami. Estimasi waktu disampaikan di penawaran.",
      "Barang diserahkan dengan diantar ke alamat pelanggan. Untuk layanan Handcarry, barang dibawa tim sampai bandara tujuan, lalu diambil langsung oleh pelanggan di bandara tersebut (Soekarno-Hatta, Changi, Taoyuan, Sydney, Hong Kong Chek Lap Kok, atau Narita) atau diteruskan lewat ekspedisi lokal ke alamat pelanggan. Pengambilan langsung di luar bandara tidak tersedia. Tidak ada pembayaran di tempat (COD): semua pembayaran lunas di awal.",
    ],
  },
  {
    title: "6. Barang terlarang",
    body: [
      "Pelanggan bertanggung jawab atas kebenaran informasi barang. Kami tidak melayani barang yang melanggar hukum atau aturan impor dan ekspor negara asal maupun tujuan.",
    ],
  },
  {
    title: "7. Data pribadi",
    body: [
      "Data yang Anda isi hanya digunakan untuk memproses permintaan dan menghubungi Anda, dan tidak dijual kepada pihak lain.",
    ],
  },
];

export default function TermsPage() {
  return (
    <div className="bg-white">
      <div className="mx-auto max-w-3xl px-5 py-16 sm:px-8 sm:py-24">
        <Eyebrow align="left">Ketentuan Layanan</Eyebrow>
        <h1 className="mt-5 text-4xl font-bold tracking-tight text-ink-900 sm:text-5xl">Syarat &amp; Ketentuan</h1>
        <p className="mt-4 text-silver-600">Berlaku untuk seluruh layanan {SITE.company}.</p>
        <div className="mt-12 space-y-10">
          {SECTIONS.map((s) => (
            <section key={s.title}>
              <h2 className="text-xl font-bold text-ink-900">{s.title}</h2>
              <div className="mt-3 space-y-3 leading-relaxed text-silver-600">
                {s.body.map((p) => (
                  <p key={p}>{p}</p>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
