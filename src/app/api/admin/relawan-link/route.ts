import { errorResponse, requireAdmin } from "@/lib/auth";
import { gantiLinkRelawan, opsiWaktu } from "@/lib/settings";
import { tokenRelawanSemua } from "@/lib/token";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Token link relawan (semua jadwal) yang berlaku sekarang. */
export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const wo = await opsiWaktu();
    return Response.json({ token: tokenRelawanSemua(wo.relawanVersi) });
  } catch (err) {
    return errorResponse(err);
  }
}

/** Ganti link: link lama langsung tidak bisa dibuka lagi. */
export async function POST(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const versi = await gantiLinkRelawan(admin.email);
    return Response.json({ token: tokenRelawanSemua(versi) });
  } catch (err) {
    return errorResponse(err);
  }
}
