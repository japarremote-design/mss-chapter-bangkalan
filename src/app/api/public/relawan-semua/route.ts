import { adminDb } from "@/lib/firebaseAdmin";
import { errorResponse, HttpError } from "@/lib/auth";
import { namaNgelist, sessionFromDoc, urutNama } from "@/lib/data";
import { linkToken, verifyRelawanSemua } from "@/lib/token";
import { hariIniWib } from "@/lib/waktu";
import { opsiWaktu } from "@/lib/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Berapa hari ke depan yang ditampilkan di link relawan. */
const HARI_KE_DEPAN = 14;

/**
 * Link relawan untuk SEMUA jadwal: sesi hari ini sampai 2 minggu ke depan,
 * lengkap dengan nama yang sudah ngelist dan tombol ke layar QR tiap sesi.
 */
export async function GET(req: Request) {
  try {
    const k = new URL(req.url).searchParams.get("k") ?? "";
    const wo = await opsiWaktu();
    if (!verifyRelawanSemua(wo.relawanVersi, k)) {
      throw new HttpError(401, "Link relawan tidak valid atau sudah diganti. Minta link terbaru ke admin.");
    }

    const dari = hariIniWib();
    const sampai = hariIniWib(Date.now() + HARI_KE_DEPAN * 24 * 3600_000);
    const snap = await adminDb()
      .collection("sessions")
      .where("date", ">=", dari)
      .where("date", "<=", sampai)
      .orderBy("date")
      .limit(60)
      .get();

    const docs = snap.docs.filter((d) => !d.get("deletedAt"));
    const sessions = await Promise.all(
      docs.map(async (d) => {
        const s = sessionFromDoc(d);
        return {
          id: s.id,
          title: s.title,
          date: s.date,
          startTime: s.startTime ?? "",
          location: s.location ?? "",
          coaches: s.coaches,
          fee: s.fee ?? "",
          quota: s.quota,
          names: urutNama(await namaNgelist(d)),
          linkQr: `/relawan/${s.id}?k=${linkToken(s.id)}`,
        };
      })
    );
    sessions.sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));

    return Response.json(
      { hariIni: dari, sessions },
      { headers: { "Cache-Control": "private, max-age=0, no-store" } }
    );
  } catch (err) {
    return errorResponse(err);
  }
}
