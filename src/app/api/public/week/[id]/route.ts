import { adminDb } from "@/lib/firebaseAdmin";
import { errorResponse, HttpError } from "@/lib/auth";
import { namaNgelist, sessionFromDoc, urutNama, weekFromDoc } from "@/lib/data";
import { verifyLinkToken } from "@/lib/token";
import { bacaJamTambahan, cekWaktuPresensi, tambahanTerbuka, teksJendela } from "@/lib/waktu";
import { opsiWaktu } from "@/lib/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Isi halaman "ngelist ikut latihan" yang linknya dishare ke grup WhatsApp. */
export async function GET(req: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const token = new URL(req.url).searchParams.get("k") ?? "";
    if (!verifyLinkToken(id, token)) throw new HttpError(401, "Link tidak valid.");

    const db = adminDb();
    const [weekSnap, sessionSnap] = await Promise.all([
      db.collection("weeks").doc(id).get(),
      db.collection("sessions").where("weekId", "==", id).get(),
    ]);
    if (!weekSnap.exists) throw new HttpError(404, "Jadwal tidak ditemukan.");

    const week = weekFromDoc(weekSnap);
    const docById = new Map(sessionSnap.docs.map((d) => [d.id, d]));
    const urut = sessionSnap.docs
      .map(sessionFromDoc)
      .filter((s) => !s.deletedAt)
      .sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));

    const wo = await opsiWaktu();
    const sessions = await Promise.all(
      urut.map(async (s) => ({
        id: s.id,
        title: s.title,
        date: s.date,
        startTime: s.startTime,
        location: s.location,
        coaches: s.coaches,
        fee: s.fee,
        quota: s.quota,
        rsvpCount: s.rsvpCount,
        open: s.open,
        full: s.quota > 0 && s.rsvpCount >= s.quota,
        // Sesi yang harinya sudah terlewat tidak bisa di-list lagi.
        lewat:
          (() => {
            const w = cekWaktuPresensi(s.date, s.startTime ?? "", wo);
            return !w.boleh && w.alasan === "lewat";
          })(),
        absen: teksJendela(s.date, s.startTime ?? "", wo),
        // Mulai H-1 jam tertentu: boleh diikuti juga oleh yang sudah ngelist di sesi lain.
        tambahan: tambahanTerbuka(s.date, wo.tambahanJam),
        // Daftar nama sengaja ditampilkan, meniru kebiasaan list di grup WhatsApp.
        names: urutNama(await namaNgelist(docById.get(s.id)!)),
      }))
    );

    return Response.json(
      {
        week: { id: week.id, label: week.label, open: week.open },
        sessions,
        jamTambahan: bacaJamTambahan(wo.tambahanJam)
          .map((x) => String(x).padStart(2, "0"))
          .join("."),
      },
      { headers: { "Cache-Control": "public, s-maxage=15, stale-while-revalidate=60" } }
    );
  } catch (err) {
    return errorResponse(err);
  }
}
