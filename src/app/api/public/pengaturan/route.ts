import { errorResponse } from "@/lib/auth";
import { getSettings } from "@/lib/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Pengaturan untuk halaman publik. Link grup WA MEMBER sengaja tidak ikut —
 * hanya diberikan ke yang selesai mengisi pendataan member (lihat daftar-member).
 */
export async function GET() {
  try {
    const s = await getSettings();
    return Response.json({
      waGroupCalon: s.waGroupCalon,
      pesanPembuka: s.pesanPembuka,
      pesanCatatan: s.pesanCatatan,
      htmDefault: s.htmDefault,
      daftarCalonDitutup: s.daftarCalonDitutup,
    }, { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120" } });
  } catch (err) {
    return errorResponse(err);
  }
}
