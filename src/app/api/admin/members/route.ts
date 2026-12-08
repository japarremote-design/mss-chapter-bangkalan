import { adminDb } from "@/lib/firebaseAdmin";
import { errorResponse, HttpError, requireAdmin } from "@/lib/auth";
import { createUniqueCode, halamanMember, memberFromDoc, resetIndeksNama } from "@/lib/data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const url = new URL(req.url);
    // Halaman Verifikasi cukup mengambil yang belum disetujui (hemat kuota baca).
    if (url.searchParams.get("verifikasi") === "perlu") {
      const snap = await adminDb()
        .collection("members")
        .where("verifikasi", "in", ["menunggu", "ditunda", "ditolak"])
        .get();
      const members = snap.docs.map(memberFromDoc).filter((m) => !m.deletedAt);
      return Response.json({ members });
    }
    // Daftar Member per halaman (hemat kuota: hanya baca member di halaman itu).
    if (url.searchParams.has("halaman")) {
      return Response.json(
        await halamanMember({
          halaman: Number(url.searchParams.get("halaman")) || 1,
          per: Number(url.searchParams.get("per")) || 20,
          q: url.searchParams.get("q") ?? "",
          filter: url.searchParams.get("filter") ?? "semua",
        })
      );
    }
    const snap = await adminDb().collection("members").orderBy("name").get();
    const dihapus = url.searchParams.get("dihapus") === "1";
    const members = snap.docs.map(memberFromDoc).filter((m) => Boolean(m.deletedAt) === dihapus);
    return Response.json({ members });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const body = await req.json();
    const name = String(body.name ?? "").trim();
    if (!name) throw new HttpError(400, "Nama wajib diisi.");

    const code = await createUniqueCode();
    const now = new Date().toISOString();
    const doc = {
      code,
      name,
      phone: String(body.phone ?? "").trim(),
      address: String(body.address ?? "").trim(),
      job: String(body.job ?? "").trim(),
      reason: String(body.reason ?? "").trim(),
      note: String(body.note ?? "").trim(),
      status: body.status === "member" ? ("member" as const) : ("calon" as const),
      // Ditambahkan langsung oleh pengurus, berarti sudah lewat screening.
      verifikasi: "disetujui" as const,
      verifikasiAt: now,
      verifikasiBy: admin.email,
      verifikasiCatatan: "Ditambahkan langsung oleh pengurus.",
      // Kalau langsung dimasukkan berstatus member, anggap pengurus sudah tahu
      // dan menanganinya sendiri — gerbang konfirmasi grup hanya untuk member
      // yang naik status otomatis lewat presensi (scan QR sendiri, tanpa pengurus).
      grupMemberDikirimAt: body.status === "member" ? now : null,
      grupMemberDikirimBy: body.status === "member" ? admin.email : "",
      attendanceCount: 0,
      firstAttendedAt: null,
      lastAttendedAt: null,
      createdAt: now,
    };
    const ref = await adminDb().collection("members").add(doc);
    await resetIndeksNama();
    return Response.json({ member: { id: ref.id, ...doc } }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
