import { adminDb } from "@/lib/firebaseAdmin";
import { errorResponse, HttpError } from "@/lib/auth";
import { bacaVerifikasi, cariNama, joinSession, leaveSession, namaNgelist } from "@/lib/data";
import { buktiMember, verifyBuktiMember, verifyLinkToken } from "@/lib/token";
import { bacaJson, type CatatanCoba, masihDiblokir, tambahSalah } from "@/lib/validasi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";


function digitWa(phone: string) {
  return phone.replace(/\D/g, "");
}

async function guard(body: { weekId?: string; token?: string }) {
  const weekId = String(body.weekId ?? "");
  if (!verifyLinkToken(weekId, String(body.token ?? ""))) {
    throw new HttpError(401, "Link tidak valid.");
  }
  return weekId;
}

/** Pastikan sesi yang dituju memang milik minggu di link tersebut. */
async function assertSessionInWeek(sessionId: string, weekId: string) {
  const snap = await adminDb().collection("sessions").doc(sessionId).get();
  if (!snap.exists || snap.data()?.deletedAt || snap.data()?.weekId !== weekId) {
    throw new HttpError(404, "Sesi tidak ada di jadwal ini.");
  }
}

export async function POST(req: Request) {
  try {
    const body = await bacaJson(req);
    const weekId = await guard(body);
    const action = String(body.action ?? "");

    // 1. Cari nama untuk dipilih
    if (action === "cari") {
      const q = String(body.q ?? "").trim();
      if (q.length < 2) return Response.json({ members: [] });
      return Response.json({ members: await cariNama(q) });
    }

    // 1b. Konfirmasi "ini memang saya": 4 digit terakhir nomor WhatsApp
    if (action === "konfirmasi") {
      const memberId = String(body.memberId ?? "").trim();
      const digit = String(body.digit ?? "").replace(/\D/g, "");
      if (!memberId) throw new HttpError(400, "Data tidak lengkap.");
      if (digit.length !== 4) throw new HttpError(400, "Ketik 4 digit terakhir nomor WhatsApp-mu.");

      // Batas salah ketik disimpan di database supaya berlaku di semua server.
      const now = Date.now();
      const refCoba = adminDb().collection("batasCoba").doc(`wa4-${memberId}`);
      const cobaSnap = await refCoba.get();
      const catat = cobaSnap.exists ? (cobaSnap.data() as CatatanCoba) : null;
      if (masihDiblokir(catat, now)) {
        throw new HttpError(429, "Terlalu banyak percobaan. Coba lagi 15 menit lagi, atau hubungi relawan pelatih.");
      }

      const snap = await adminDb().collection("members").doc(memberId).get();
      if (!snap.exists || snap.get("deletedAt")) throw new HttpError(404, "Data member tidak ditemukan.");
      const wa = digitWa(String(snap.get("phone") ?? ""));
      if (wa.length < 4) {
        throw new HttpError(409, "Nomor WhatsApp-mu belum terdata. Hubungi relawan pelatih atau admin untuk dibantu.");
      }
      if (wa.slice(-4) !== digit) {
        await refCoba.set(tambahSalah(catat, now));
        throw new HttpError(
          403,
          "4 digit tidak cocok. Pastikan nama yang kamu pilih benar-benar namamu — mirip saja belum tentu sama."
        );
      }
      if (cobaSnap.exists) await refCoba.delete();
      return Response.json({
        ok: true,
        bukti: buktiMember(memberId),
        verifikasi: bacaVerifikasi(snap.get("verifikasi")),
        catatan: String(snap.get("verifikasiCatatan") ?? ""),
      });
    }

    // Jalan pintas "daftar cukup nama + nomor" sengaja ditutup: yang ngelist
    // harus sudah terdata lengkap lewat formulir pendaftaran, supaya relawan
    // pelatih tahu riwayat kesehatan dan kemampuan renangnya sebelum di kolam.
    if (action === "daftar-baru") {
      throw new HttpError(
        403,
        "Namamu belum terdata. Isi dulu formulir pendaftaran di halaman utama, lalu buka kembali link jadwal ini."
      );
    }

    // 2. Ikut / batal ikut satu sesi
    const memberId = String(body.memberId ?? "").trim();
    const sessionId = String(body.sessionId ?? "").trim();
    if (!memberId || !sessionId) throw new HttpError(400, "Data tidak lengkap.");
    await assertSessionInWeek(sessionId, weekId);

    // Semua wajib sudah konfirmasi 4 digit WA, supaya tidak ngelist atas nama orang lain
    // (nama kembar, atau nama mirip seperti "Aisyah" vs "Siti Aisyah").
    if ((action === "ikut" || action === "batal") && !verifyBuktiMember(memberId, String(body.bukti ?? ""))) {
      throw new HttpError(
        403,
        "Konfirmasi dulu namamu: ketuk \"Bukan saya\", pilih namamu lagi, lalu ketik 4 digit terakhir nomor WhatsApp-mu."
      );
    }

    if (action === "batal") {
      const res = await leaveSession(sessionId, memberId);
      if (!res.removed) {
        throw new HttpError(
          404,
          "Namamu tidak ditemukan di daftar sesi ini. Kalau namamu masih terlihat di daftar, hubungi admin untuk dibatalkan."
        );
      }
      return Response.json({ ok: true, joined: false, ...res });
    }

    if (action === "ikut") {
      const sesiMinggu = await adminDb().collection("sessions").where("weekId", "==", weekId).select("deletedAt").get();
      const lainIds = sesiMinggu.docs.filter((d) => !d.get("deletedAt")).map((d) => d.id);
      const res = await joinSession(sessionId, memberId, lainIds);
      return Response.json({ ok: true, joined: true, alreadyIn: res.alreadyIn });
    }

    throw new HttpError(400, "Aksi tidak dikenal.");
  } catch (err) {
    return errorResponse(err);
  }
}

/** Sesi mana saja yang sudah diikuti seseorang di minggu ini. */
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const weekId = url.searchParams.get("weekId") ?? "";
    const memberId = url.searchParams.get("memberId") ?? "";
    if (!verifyLinkToken(weekId, url.searchParams.get("k") ?? "")) {
      throw new HttpError(401, "Link tidak valid.");
    }
    if (!memberId) return Response.json({ joined: [] });
    // Data pribadi (status verifikasi, catatan pengurus) hanya untuk yang sudah konfirmasi 4 digit WA.
    if (!verifyBuktiMember(memberId, url.searchParams.get("bukti") ?? "")) {
      return Response.json({ perluKonfirmasi: true, joined: [] }, { status: 403 });
    }

    const db = adminDb();
    // Status verifikasi dibaca ulang tiap kali halaman dibuka — pilihan "siapa
    // saya" tersimpan di HP, jadi datanya bisa saja sudah basi.
    const memberSnap = await db.collection("members").doc(memberId).get();
    const verifikasi = bacaVerifikasi(memberSnap.get("verifikasi"));
    const catatan = String(memberSnap.get("verifikasiCatatan") ?? "");

    const sessions = await db.collection("sessions").where("weekId", "==", weekId).get();
    const joined: string[] = [];
    await Promise.all(
      sessions.docs.filter((s) => !s.get("deletedAt")).map(async (s) => {
        // Cukup lihat daftar nama di dokumen sesi (tanpa baca dokumen rsvp).
        if ((await namaNgelist(s))[memberId]) joined.push(s.id);
      })
    );
    return Response.json({ joined, verifikasi, catatan });
  } catch (err) {
    return errorResponse(err);
  }
}
