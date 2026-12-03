import { adminDb } from "@/lib/firebaseAdmin";
import { errorResponse, HttpError } from "@/lib/auth";
import { listRsvp, sessionFromDoc, sesiSig } from "@/lib/data";
import { currentToken, verifyLinkToken } from "@/lib/token";
import { cekWaktuPresensi, teksJendela } from "@/lib/waktu";
import { opsiWaktu } from "@/lib/settings";
import type { AttendanceRecord } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Data untuk halaman relawan pelatih — tanpa akun, cukup link
 * bertanda tangan. Hanya membuka satu sesi: QR, daftar ikut, daftar hadir.
 */
export async function GET(req: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const k = new URL(req.url).searchParams.get("k") ?? "";
    if (!verifyLinkToken(id, k)) throw new HttpError(401, "Link relawan pelatih tidak valid.");

    const ref = adminDb().collection("sessions").doc(id);
    const wo = await opsiWaktu();

    // Polling ringan: hanya 1 baca dokumen sesi (token QR + tanda perubahan).
    if (new URL(req.url).searchParams.get("ringan") === "1") {
      const s = await ref.get();
      if (!s.exists || s.get("deletedAt")) throw new HttpError(404, "Sesi tidak ditemukan.");
      const sesi = sessionFromDoc(s);
      const w = cekWaktuPresensi(sesi.date, sesi.startTime ?? "", wo);
      return Response.json({
        sig: sesiSig(s),
        session: sesi,
        waktu: w.boleh ? { boleh: true } : { boleh: false, pesan: w.pesan },
        absen: teksJendela(sesi.date, sesi.startTime ?? "", wo),
        token: currentToken(id),
      });
    }

    const [snap, attendance, rsvp] = await Promise.all([
      ref.get(),
      ref.collection("attendance").orderBy("at", "desc").get(),
      listRsvp(id),
    ]);
    if (!snap.exists || snap.get("deletedAt")) throw new HttpError(404, "Sesi tidak ditemukan.");

    const sesi = sessionFromDoc(snap);
    const waktu = cekWaktuPresensi(sesi.date, sesi.startTime ?? "", wo);

    return Response.json({
      session: sesi,
      waktu: waktu.boleh ? { boleh: true } : { boleh: false, pesan: waktu.pesan },
      absen: teksJendela(sesi.date, sesi.startTime ?? "", wo),
      attendance: attendance.docs.map((d) => d.data() as AttendanceRecord),
      rsvp,
      token: currentToken(id),
      sig: sesiSig(snap),
    });
  } catch (err) {
    return errorResponse(err);
  }
}
