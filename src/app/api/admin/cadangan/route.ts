import { adminDb } from "@/lib/firebaseAdmin";
import { errorResponse, HttpError, requireAdmin } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Baris = Record<string, unknown>;

/** Timestamp Firestore (kalau ada) jadi teks ISO supaya aman disimpan sebagai JSON. */
function bersih(v: unknown): unknown {
  if (v && typeof v === "object") {
    const o = v as { toDate?: () => Date };
    if (typeof o.toDate === "function") return o.toDate().toISOString();
    if (Array.isArray(v)) return v.map(bersih);
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, bersih(x)]));
  }
  return v;
}

/**
 * Cadangan SELURUH data (termasuk yang di Sampah) sebagai satu berkas JSON,
 * untuk dipindahkan ke database lain (mis. Cloudflare D1). Hanya membaca —
 * tidak mengubah apa pun. Satu kali unduh ≈ jumlah dokumen yang dibaca,
 * jadi lakukan SEKALI saja, tepat setelah kuota harian Firestore reset.
 */
export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const db = adminDb();

    const ambil = async (nama: string): Promise<Baris[]> => {
      const snap = await db.collection(nama).get();
      return snap.docs.map((d) => ({ id: d.id, ...(bersih(d.data()) as Baris) }));
    };
    const ambilGrup = async (nama: string): Promise<Baris[]> => {
      const snap = await db.collectionGroup(nama).get();
      return snap.docs.map((d) => ({
        id: d.id,
        sessionId: d.ref.parent.parent?.id ?? "",
        ...(bersih(d.data()) as Baris),
      }));
    };

    const [members, pelatih, schedules, weeks, sessions, attendance, rsvp, config] =
      await Promise.all([
        ambil("members"),
        ambil("pelatih"),
        ambil("schedules"),
        ambil("weeks"),
        ambil("sessions"),
        ambilGrup("attendance"),
        ambilGrup("rsvp"),
        ambil("config"),
      ]);

    const data = {
      diambilPada: new Date().toISOString(),
      jumlah: {
        members: members.length,
        pelatih: pelatih.length,
        schedules: schedules.length,
        weeks: weeks.length,
        sessions: sessions.length,
        attendance: attendance.length,
        rsvp: rsvp.length,
        config: config.length,
      },
      members,
      pelatih,
      schedules,
      weeks,
      sessions,
      attendance,
      rsvp,
      config,
    };
    return Response.json(data);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (/RESOURCE_EXHAUSTED|quota/i.test(msg)) {
      return errorResponse(
        new HttpError(
          503,
          "Kuota harian Firestore masih habis. Coba lagi setelah reset (tengah malam waktu Pasifik, sekitar pukul 15.00 WIB)."
        )
      );
    }
    return errorResponse(err);
  }
}
