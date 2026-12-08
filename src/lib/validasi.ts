import { HttpError } from "./auth";

/** Batas ukuran body permintaan publik (byte). Formulir terpanjang jauh di bawah ini. */
export const MAKS_BODY = 20_000;
/** Batas panjang umum satu isian teks. */
export const MAKS_TEKS = 1000;

/** Batas panjang khusus per nama field (formulir pendaftaran & pencarian). */
export const BATAS_FIELD: Record<string, number> = {
  name: 80,
  nama: 80,
  nickname: 40,
  panggilan: 40,
  phone: 25,
  whatsapp: 25,
  noWa: 25,
  q: 80,
  code: 20,
  digit: 8,
};

/**
 * Baca body JSON dengan batas ukuran. Body rusak → 400, terlalu besar → 413
 * (bukan error 500).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function bacaJson(req: Request, maks = MAKS_BODY): Promise<Record<string, any>> {
  const teks = await req.text();
  if (teks.length > maks) throw new HttpError(413, "Data yang dikirim terlalu besar.");
  if (!teks.trim()) return {};
  let data: unknown;
  try {
    data = JSON.parse(teks);
  } catch {
    throw new HttpError(400, "Data yang dikirim tidak valid.");
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new HttpError(400, "Data yang dikirim tidak valid.");
  }
  cekPanjang(data as Record<string, unknown>);
  return data as Record<string, unknown>;
}

/** Tolak isian teks yang kepanjangan (termasuk di dalam objek/array, sampai 3 tingkat). */
export function cekPanjang(obj: Record<string, unknown>, tingkat = 0): void {
  if (tingkat > 3) return;
  for (const [kunci, nilai] of Object.entries(obj)) {
    if (typeof nilai === "string") {
      const maks = BATAS_FIELD[kunci] ?? MAKS_TEKS;
      if (nilai.length > maks) {
        throw new HttpError(400, `Isian "${kunci}" terlalu panjang (maksimal ${maks} karakter).`);
      }
    } else if (Array.isArray(nilai)) {
      if (nilai.length > 100) throw new HttpError(400, `Isian "${kunci}" terlalu banyak.`);
      for (const x of nilai) {
        if (typeof x === "string" && x.length > MAKS_TEKS) {
          throw new HttpError(400, `Isian "${kunci}" terlalu panjang.`);
        }
        if (x && typeof x === "object") cekPanjang(x as Record<string, unknown>, tingkat + 1);
      }
    } else if (nilai && typeof nilai === "object") {
      cekPanjang(nilai as Record<string, unknown>, tingkat + 1);
    }
  }
}

/* ---------- Anti-spam formulir publik ---------- */

/** Nama field jebakan bot: disembunyikan dari manusia, bot biasanya mengisinya. */
export const FIELD_JEBAKAN = "situs_web";

export function kenaJebakan(body: Record<string, unknown>): boolean {
  return typeof body[FIELD_JEBAKAN] === "string" && (body[FIELD_JEBAKAN] as string).trim() !== "";
}

const hitungIp = new Map<string, number[]>();

export function ipDari(req: Request): string {
  return (
    req.headers.get("x-real-ip") ??
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "tanpa-ip"
  );
}

/**
 * Batas kiriman per IP (per server). Cukup untuk menahan spam beruntun tanpa
 * mengganggu pengurus yang membantu beberapa orang mendaftar dari satu HP.
 */
export function batasiIp(req: Request, kunci: string, maks = 20, jendelaMs = 10 * 60_000, now = Date.now()): void {
  const id = `${kunci}:${ipDari(req)}`;
  const daftar = (hitungIp.get(id) ?? []).filter((t) => now - t < jendelaMs);
  if (daftar.length >= maks) {
    throw new HttpError(429, "Terlalu banyak pendaftaran dari perangkat ini. Coba lagi beberapa menit lagi.");
  }
  daftar.push(now);
  hitungIp.set(id, daftar);
  if (hitungIp.size > 5000) hitungIp.clear();
}

/* ---------- Batas salah ketik (disimpan di database) ---------- */

export type CatatanCoba = { n: number; sampai: number };
export const MAKS_SALAH = 5;
export const JEDA_SALAH_MS = 15 * 60_000;

/** Masih diblokir? */
export function masihDiblokir(c: CatatanCoba | null, now = Date.now()): boolean {
  return Boolean(c && c.n >= MAKS_SALAH && now < c.sampai);
}

/** Catatan baru setelah satu kali salah. */
export function tambahSalah(c: CatatanCoba | null, now = Date.now()): CatatanCoba {
  const lanjut = c && now < c.sampai ? c.n + 1 : 1;
  return { n: lanjut, sampai: now + JEDA_SALAH_MS };
}
