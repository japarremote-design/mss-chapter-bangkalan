import { adminDb } from "@/lib/firebaseAdmin";
import { errorResponse, HttpError } from "@/lib/auth";
import { bacaJson } from "@/lib/validasi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Cek dini di formulir calon member: apakah nomor WhatsApp ini sudah terdata?
 * Hanya mengembalikan jenisnya (tanpa nama/data lain) supaya form bisa
 * mengarahkan orangnya sebelum ia mengisi belasan isian.
 */
export async function POST(req: Request) {
  try {
    const body = await bacaJson(req);
    const phone = String(body.phone ?? "").trim();
    if (phone.replace(/\D/g, "").length < 8) throw new HttpError(400, "Nomor WhatsApp belum lengkap.");

    const db = adminDb();
    const [m, p] = await Promise.all([
      db.collection("members").where("phone", "==", phone).limit(1).get(),
      db.collection("pelatih").where("phone", "==", phone).limit(1).get(),
    ]);

    let status: "member" | "calon" | "pelatih" | "dihapus" | null = null;
    if (!m.empty) {
      const d = m.docs[0];
      status = d.get("deletedAt") ? "dihapus" : d.get("status") === "member" ? "member" : "calon";
    } else if (!p.empty) {
      status = p.docs[0].get("deletedAt") ? "dihapus" : "pelatih";
    }
    return Response.json({ status });
  } catch (err) {
    return errorResponse(err);
  }
}
