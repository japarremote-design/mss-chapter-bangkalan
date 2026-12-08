// Versi aplikasi yang sedang aktif di server. Statis (dibuat saat build) —
// tidak memanggil server function dan tidak memakai kuota database.
export const dynamic = "force-static";

export function GET() {
  return Response.json({ versi: process.env.APP_VERSI ?? "" });
}
