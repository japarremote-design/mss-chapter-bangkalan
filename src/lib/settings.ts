import "server-only";
import { adminDb } from "./firebaseAdmin";

export type Settings = {
  /** Link undangan grup WhatsApp calon member. */
  waGroupCalon: string;
  /** Link undangan grup WhatsApp member. */
  waGroupMember: string;
  /** Pembuka pesan jadwal yang dikirim ke grup. */
  pesanPembuka: string;
  /** Catatan penutup pesan jadwal (perlengkapan, aturan H-2, dll). */
  pesanCatatan: string;
  /** HTM yang otomatis terisi saat membuat sesi baru. */
  htmDefault: string;
  /** true = formulir calon member ditutup sementara (default: ditutup). */
  daftarCalonDitutup: boolean;
  /** Presensi dibuka sekian menit SEBELUM jam mulai sesi. */
  presensiBukaMenit: number;
  /** Presensi ditutup sekian menit SETELAH jam selesai sesi. */
  presensiTutupMenit: number;
  /** H-1 mulai jam ini (WIB), sesi yang masih ada slot boleh diikuti sebagai tambahan. */
  tambahanJam: string;
  /** Versi link relawan (semua jadwal); dinaikkan untuk mengganti/mematikan link lama. */
  relawanVersi: number;
};

export const PESAN_PEMBUKA_DEFAULT = `Assalamu'alaikum, semangat pagi bunda2 semua☀

Berikut Rencana jadwal latihan bersama (Latbar) utk {JADWAL}, In syaa Allah.

Silahkan bergabung dan disesuaikan dengan waktu yang cocok nggih bunda. Segera isi list karena kuota terbatas.`;

export const PESAN_CATATAN_DEFAULT = `*Note* :
Perlengkapan yang Wajib Di Bawa untuk kelancaran saat latihan:
1. 🥽 bawa kaca mata renang
2. 🧷 6 peniti dan jika' tidak punya baju renang muslimah disarankan memakai legging dan atasan tipis + kerudung namun tetap terjaga aurat agar tidak berat di air.

Untuk yang sudah isi list, jika berhalangan hadir diharap untuk info H-2 agar slot yang kosong bisa digantikan bunda2 ya.. Semoga Allah memudahkannya 🤲🏻`;

const KOSONG: Settings = {
  waGroupCalon: "",
  waGroupMember: "",
  pesanPembuka: "",
  pesanCatatan: "",
  htmDefault: "",
  daftarCalonDitutup: true,
  presensiBukaMenit: 60,
  presensiTutupMenit: 120,
  tambahanJam: "18:00",
  relawanVersi: 1,
};

function jamSah(v: unknown, def: string): string {
  const m = /^(\d{1,2})[.:](\d{2})$/.exec(String(v ?? "").trim());
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return def;
  return `${m[1].padStart(2, "0")}:${m[2]}`;
}

function menit(v: unknown, def: number, maks: number): number {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n) || n < 0) return def;
  return Math.min(n, maks);
}

/**
 * Pengaturan yang bisa diubah pengurus lewat panel admin.
 * Nilai di Firestore menang; env dipakai sebagai cadangan supaya pemasangan
 * lama tetap jalan tanpa harus mengisi ulang.
 */
export async function getSettings(): Promise<Settings> {
  const fallback: Settings = {
    waGroupCalon: process.env.NEXT_PUBLIC_WA_GROUP_CALON ?? "",
    waGroupMember: process.env.NEXT_PUBLIC_WA_GROUP_MEMBER ?? "",
    pesanPembuka: PESAN_PEMBUKA_DEFAULT,
    pesanCatatan: PESAN_CATATAN_DEFAULT,
    htmDefault: "10000 + Infaq Terbaik",
    daftarCalonDitutup: true,
    presensiBukaMenit: 60,
    presensiTutupMenit: 120,
    tambahanJam: "18:00",
    relawanVersi: 1,
  };

  try {
    const snap = await adminDb().collection("config").doc("umum").get();
    if (!snap.exists) return fallback;
    const d = snap.data() ?? {};
    return {
      waGroupCalon: (d.waGroupCalon ?? "").trim() || fallback.waGroupCalon,
      waGroupMember: (d.waGroupMember ?? "").trim() || fallback.waGroupMember,
      pesanPembuka: (d.pesanPembuka ?? "").trim() || fallback.pesanPembuka,
      pesanCatatan: (d.pesanCatatan ?? "").trim() || fallback.pesanCatatan,
      htmDefault: (d.htmDefault ?? "").trim() || fallback.htmDefault,
      daftarCalonDitutup:
        typeof d.daftarCalonDitutup === "boolean" ? d.daftarCalonDitutup : fallback.daftarCalonDitutup,
      presensiBukaMenit: menit(d.presensiBukaMenit, 60, 1440),
      presensiTutupMenit: menit(d.presensiTutupMenit, 120, 2880),
      tambahanJam: jamSah(d.tambahanJam, "18:00"),
      relawanVersi: Math.max(1, Math.floor(Number(d.relawanVersi) || 1)),
    };
  } catch {
    return fallback;
  }
}

export async function saveSettings(patch: Partial<Settings>, by: string): Promise<Settings> {
  const bersih: Settings = { ...KOSONG };
  for (const k of [
    "waGroupCalon",
    "waGroupMember",
    "pesanPembuka",
    "pesanCatatan",
    "htmDefault",
  ] as const) {
    bersih[k] = String(patch[k] ?? "").trim();
  }
  bersih.daftarCalonDitutup = patch.daftarCalonDitutup !== false;
  bersih.presensiBukaMenit = menit(patch.presensiBukaMenit, 60, 1440);
  bersih.presensiTutupMenit = menit(patch.presensiTutupMenit, 120, 2880);
  bersih.tambahanJam = jamSah(patch.tambahanJam, "18:00");
  cacheOpsi = null;
  // relawanVersi tidak ikut diubah dari form pengaturan (ada tombol "Ganti link" sendiri).
  const { relawanVersi: _abaikan, ...simpan } = bersih;
  void _abaikan;
  await adminDb()
    .collection("config")
    .doc("umum")
    .set({ ...simpan, updatedAt: new Date().toISOString(), updatedBy: by }, { merge: true });
  return getSettings();
}

/** Link undangan WhatsApp yang sah, atau string kosong. */
export function validasiLinkGrup(v: string): string {
  const s = v.trim();
  if (!s) return "";
  if (!/^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]+/.test(s)) {
    throw new Error(
      "Link grup harus berbentuk https://chat.whatsapp.com/… — ambil dari WhatsApp: Info grup → Undang lewat tautan."
    );
  }
  return s;
}

/** Jendela presensi dari pengaturan admin; ditahan 30 detik di memori supaya hemat baca. */
type OpsiCepat = { awalMenit: number; akhirMenit: number; tambahanJam: string; relawanVersi: number };
let cacheOpsi: { at: number; v: OpsiCepat } | null = null;
export async function opsiWaktu(): Promise<OpsiCepat> {
  const now = Date.now();
  if (cacheOpsi && now - cacheOpsi.at < 30_000) return cacheOpsi.v;
  const s = await getSettings();
  const v = {
    awalMenit: s.presensiBukaMenit,
    akhirMenit: s.presensiTutupMenit,
    tambahanJam: s.tambahanJam,
    relawanVersi: s.relawanVersi,
  };
  cacheOpsi = { at: now, v };
  return v;
}

/** Ganti link relawan (semua jadwal): link lama langsung tidak berlaku. */
export async function gantiLinkRelawan(by: string): Promise<number> {
  const ref = adminDb().collection("config").doc("umum");
  const baru = await adminDb().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const v = Math.max(1, Math.floor(Number(snap.get("relawanVersi")) || 1)) + 1;
    tx.set(ref, { relawanVersi: v, updatedAt: new Date().toISOString(), updatedBy: by }, { merge: true });
    return v;
  });
  cacheOpsi = null;
  return baru;
}
