import { adminDb } from "@/lib/firebaseAdmin";
import { errorResponse, HttpError, requireAdmin } from "@/lib/auth";
import { leaveSession } from "@/lib/data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Admin membatalkan satu nama dari daftar ngelist — mis. orang yang salah pilih
 * nama (ngelist atas nama orang lain). Yang sudah tercatat hadir tidak bisa dibatalkan.
 */
export async function DELETE(req: Request, { params }: Ctx) {
  try {
    await requireAdmin(req);
    const { id } = await params;
    const body = await req.json();
    const memberId = String(body.memberId ?? "").trim();
    if (!memberId) throw new HttpError(400, "Data tidak lengkap.");

    const snap = await adminDb().collection("sessions").doc(id).collection("rsvp").doc(memberId).get();
    if (!snap.exists) throw new HttpError(404, "Nama ini sudah tidak ada di daftar ngelist.");
    if (snap.get("attended")) {
      throw new HttpError(409, "Nama ini sudah tercatat hadir, jadi tidak bisa dibatalkan dari daftar.");
    }

    await leaveSession(id, memberId);
    return Response.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
