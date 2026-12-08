import { adminDb } from "@/lib/firebaseAdmin";
import { errorResponse, HttpError, requireAdmin } from "@/lib/auth";
import { sessionFromDoc } from "@/lib/data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const minta = Number(new URL(req.url).searchParams.get("limit") ?? 100);
    const batas = Number.isFinite(minta) ? Math.min(100, Math.max(1, Math.floor(minta))) : 100;
    const snap = await adminDb()
      .collection("sessions")
      .orderBy("date", "desc")
      .limit(batas)
      .get();
    return Response.json({ sessions: snap.docs.map(sessionFromDoc).filter((s) => !s.deletedAt) });
  } catch (err) {
    return errorResponse(err);
  }
}

/**
 * Sesi tidak dibuat satu per satu di sini. Semuanya lahir dari paket jadwal
 * mingguan (/api/admin/weeks) supaya selalu punya weekId — tanpa itu sesinya
 * tidak muncul di link "ngelist" dan kehadirannya tidak bisa dicatat.
 */
export async function POST() {
  return errorResponse(
    new HttpError(405, "Buat sesi lewat menu Jadwal Mingguan, bukan satu per satu.")
  );
}
