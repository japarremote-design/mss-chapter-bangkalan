import { adminDb } from "@/lib/firebaseAdmin";
import { errorResponse, HttpError } from "@/lib/auth";
import { sessionFromDoc } from "@/lib/data";
import { verifyLinkToken } from "@/lib/token";
import { bacaJson } from "@/lib/validasi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

const MAKS_KUOTA = 500;

/**
 * Relawan pelatih menambah kuota sesi dari lapangan (lewat link relawan, tanpa akun).
 * Hanya menambah (1–20 per kali). Sesi tanpa batas (kuota 0) tidak diubah.
 */
export async function POST(req: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const body = await bacaJson(req);
    if (!verifyLinkToken(id, String(body.k ?? ""))) {
      throw new HttpError(401, "Link relawan pelatih tidak valid.");
    }
    const tambah = Math.floor(Number(body.tambah));
    if (!Number.isFinite(tambah) || tambah < 1 || tambah > 20) {
      throw new HttpError(400, "Tambahan kuota harus 1 sampai 20.");
    }

    const db = adminDb();
    const ref = db.collection("sessions").doc(id);
    const baru = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists || snap.get("deletedAt")) throw new HttpError(404, "Sesi tidak ditemukan.");
      const lama = Number(snap.get("quota") ?? 0);
      if (lama <= 0) throw new HttpError(409, "Sesi ini tanpa batas kuota, tidak perlu ditambah.");
      const nilai = Math.min(MAKS_KUOTA, lama + tambah);
      tx.update(ref, { quota: nilai });
      return nilai;
    });

    return Response.json({ ok: true, quota: baru, session: sessionFromDoc(await ref.get()) });
  } catch (err) {
    return errorResponse(err);
  }
}
