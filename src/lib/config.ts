/**
 * Konten statis situs — ubah di sini, semua halaman ikut.
 */

export const SITE = {
  name: "MSS Chapter Bangkalan",
  longName: "Muslimah Swimming Squad",
  tagline:
    "Komunitas belajar renang gratis khusus muslimah usia 15 tahun ke atas. Berenang sehat, nyaman, gratis, cukup bayar pakai doa!",
};

export type AdminContact = {
  /** Nomor WhatsApp format internasional tanpa +, mis. 6281804514215 */
  phone: string;
  name: string;
  role: string;
};

export const ADMIN_CONTACTS: AdminContact[] = [
  { phone: "6287750767647", name: "Andriana", role: "Admin 1" },
  { phone: "6287849377554", name: "Eka", role: "Admin 2" },
];

/**
 * Link undangan grup WhatsApp. Diisi lewat environment variable supaya bisa
 * diganti tanpa menyentuh kode (link undangan WA bisa di-reset kapan saja).
 * Kalau kosong, tombolnya otomatis tidak ditampilkan.
 */
export const WA_GROUPS = {
  calon: {
    label: "Grup WhatsApp Calon Member",
    url: process.env.NEXT_PUBLIC_WA_GROUP_CALON ?? "",
  },
  member: {
    label: "Grup WhatsApp Member",
    url: process.env.NEXT_PUBLIC_WA_GROUP_MEMBER ?? "",
  },
};

export const SOCIALS = [
  {
    key: "instagram",
    label: "Instagram",
    handle: "@muslimahswimmingsquadbangkalan",
    url: "https://www.instagram.com/muslimahswimmingsquadbangkalan",
  },
  {
    key: "facebook",
    label: "Facebook Utama",
    handle: "Halaman Resmi MSS",
    url: "https://www.facebook.com/profile.php?id=61552969102657",
  },
  {
    key: "facebook",
    label: "Facebook Komunitas",
    handle: "Grup Skuad Bangkalan",
    url: "https://www.facebook.com/profile.php?id=61552466652504",
  },
  {
    key: "youtube",
    label: "YouTube",
    handle: "@MSSBangkalan",
    url: "https://www.youtube.com/@MSSBangkalan",
  },
] as const;

export const KEUNGGULAN = [
  {
    icon: "lock",
    title: "Aurat Aman & Terjaga",
    body: "Kolam khusus atau waktu tertutup yang didesain ketat agar bebas dari jangkauan non-mahram.",
  },
  {
    icon: "swim",
    title: "Materi Lengkap",
    body: "Latihan dari nol: teknik dasar gaya dada, pernapasan, hingga mitigasi keadaan darurat (Uitemate).",
  },
  {
    icon: "users",
    title: "Ukhuwah Muslimah",
    body: "Menambah relasi positif sesama muslimah di Bangkalan dalam lingkungan yang suportif.",
  },
];

/**
 * Rapikan nomor WhatsApp ke format internasional yang diterima wa.me (tanpa +, tanpa spasi).
 * Contoh: "0812-3456-789" / "+62 812 3456 789" / "812345678" / "62 0812…" → "62812…".
 * Kalau ada dua nomor ("0812… / 0857…"), dipakai yang pertama.
 * Hasil kosong kalau nomornya tidak masuk akal — link lalu dibuka tanpa nomor (pilih kontak manual).
 */
export function nomorWa(raw?: string | null): string {
  if (!raw) return "";
  const pertama = String(raw).split(/[/,;]|\batau\b|\bdan\b/i)[0] ?? "";
  let d = pertama.replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2); // 0062…
  if (d.startsWith("620")) d = "62" + d.slice(3); // 620812… (salah ketik)
  else if (d.startsWith("0")) d = "62" + d.slice(1); // 0812…
  else if (d.startsWith("8")) d = "62" + d; // 812… (lupa 0)
  return d.length >= 10 && d.length <= 15 ? d : "";
}

export function waLink(phone: string | null | undefined, text: string) {
  const n = nomorWa(phone);
  return `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
}
