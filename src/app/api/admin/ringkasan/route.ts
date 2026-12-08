import { errorResponse, requireAdmin } from "@/lib/auth";
import { ringkasanMember } from "@/lib/data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Angka-angka dashboard admin — dihitung dari indeks nama supaya hemat kuota baca. */
export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    return Response.json(await ringkasanMember());
  } catch (err) {
    return errorResponse(err);
  }
}
