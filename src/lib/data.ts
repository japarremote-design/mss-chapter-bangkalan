import "server-only";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "./firebaseAdmin";
import { HttpError } from "./auth";
import { bacaJamTambahan, cekWaktuPresensi, tambahanTerbuka } from "./waktu";
import { opsiWaktu } from "./settings";
import type {
  AttendanceRecord,
  Member,
  MemberStatus,
  Pelatih,
  RsvpEntry,
  Schedule,
  ScheduleStatus,
  TrainingSession,
  Verifikasi,
  Week,
} from "./types";

/**
 * Baca kolom verifikasi. Dokumen lama (hasil impor 400-an data lama, atau
 * dibuat sebelum fitur screening ada) tidak punya kolom ini — mereka sudah
 * lolos seleksi manual, jadi dianggap "disetujui" supaya tidak terkunci.
 */
export function bacaVerifikasi(v: unknown): Verifikasi {
  return v === "menunggu" || v === "ditolak" || v === "ditunda" ? v : "disetujui";
}

/** Pesan penolakan yang ditampilkan ke orangnya saat mencoba ikut latihan. */
function pesanBelumLolos(m: Member): string {
  const catatan = m.verifikasiCatatan ? ` Catatan pengurus: ${m.verifikasiCatatan}` : "";
  if (m.verifikasi === "ditunda") {
    return `Keikutsertaanmu ditunda sementara oleh pengurus.${catatan} Kalau kondisinya sudah pulih, kabari admin untuk diaktifkan lagi.`;
  }
  if (m.verifikasi === "ditolak") {
    return `Pendaftaranmu belum bisa dilanjutkan.${catatan} Silakan hubungi admin MSS.`;
  }
  return "Pendaftaranmu masih menunggu verifikasi pengurus. Tunggu kabar dari admin ya.";
}

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // tanpa I, O, 0, 1 biar tidak salah baca

export function generateCode(): string {
  let out = "";
  for (let i = 0; i < 6; i++) {
    out += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  }
  return `MSS-${out}`;
}

export async function createUniqueCode(): Promise<string> {
  const db = adminDb();
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = generateCode();
    const hit = await db.collection("members").where("code", "==", code).limit(1).get();
    if (hit.empty) return code;
  }
  throw new HttpError(500, "Gagal membuat kode unik, coba lagi.");
}

/** Kode RP sengaja berawalan "RP-" supaya tidak pernah bentrok dengan kode member. */
export async function createUniqueCodePelatih(): Promise<string> {
  const db = adminDb();
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = generateCode().replace(/^MSS-/, "RP-");
    const hit = await db.collection("pelatih").where("code", "==", code).limit(1).get();
    if (hit.empty) return code;
  }
  throw new HttpError(500, "Gagal membuat kode unik, coba lagi.");
}

export function pelatihFromDoc(
  doc: FirebaseFirestore.QueryDocumentSnapshot | FirebaseFirestore.DocumentSnapshot
): Pelatih {
  const d = doc.data() ?? {};
  return {
    id: doc.id,
    code: d.code ?? "",
    name: d.name ?? "",
    nickname: d.nickname ?? "",
    phone: d.phone ?? "",
    age: d.age ?? "",
    gender: d.gender ?? "",
    religion: d.religion ?? "",
    maritalStatus: d.maritalStatus ?? "",
    job: d.job ?? "",
    birthPlace: d.birthPlace ?? "",
    birthDate: d.birthDate ?? "",
    address: d.address ?? "",
    district: d.district ?? "",
    city: d.city ?? "",
    province: d.province ?? "",
    tftSudah: d.tftSudah ?? "",
    tft: Array.isArray(d.tft)
      ? d.tft
      : d.tftTahun
        ? [{ tahun: d.tftTahun, level: d.tftLevel ?? "", batch: d.tftBatch ?? "" }]
        : [],
    tftInfo: d.tftInfo ?? "",
    note: d.note ?? "",
    source: d.source ?? "",
    attendanceCount: d.attendanceCount ?? 0,
    lastAttendedAt: d.lastAttendedAt ?? null,
    createdAt: d.createdAt ?? "",
    deletedAt: d.deletedAt ?? null,
    deletedBy: d.deletedBy ?? "",
  };
}

/** Cari RP (yang belum dihapus) dari kode kartunya. */
export async function cariPelatihByCode(code: string) {
  const hit = await adminDb().collection("pelatih").where("code", "==", code).limit(1).get();
  if (hit.empty || hit.docs[0].get("deletedAt")) return null;
  return hit.docs[0];
}

/**
 * Presensi Relawan Pelatih (RP) — saat melatih atau kegiatan lain.
 * Tidak lewat gerbang ngelist/verifikasi seperti peserta, dan TIDAK dihitung
 * sebagai peserta (attendeeCount tidak bertambah); tampil dengan peran "pelatih".
 */
export async function recordAttendancePelatih(opts: {
  sessionId: string;
  pelatihId: string;
  method: AttendanceRecord["method"];
}): Promise<{ record: AttendanceRecord; alreadyIn: boolean }> {
  const db = adminDb();
  const sessionRef = db.collection("sessions").doc(opts.sessionId);
  const pelatihRef = db.collection("pelatih").doc(opts.pelatihId);
  const recordRef = sessionRef.collection("attendance").doc(opts.pelatihId);

  return db.runTransaction(async (tx) => {
    const [sessionSnap, pelatihSnap, recordSnap] = await Promise.all([
      tx.get(sessionRef),
      tx.get(pelatihRef),
      tx.get(recordRef),
    ]);
    if (!sessionSnap.exists || sessionSnap.get("deletedAt")) {
      throw new HttpError(404, "Sesi latihan tidak ditemukan.");
    }
    if (!pelatihSnap.exists || pelatihSnap.get("deletedAt")) {
      throw new HttpError(404, "Data relawan pelatih tidak ditemukan.");
    }
    if (!sessionSnap.get("open")) throw new HttpError(409, "Presensi untuk sesi ini sudah ditutup.");

    if (recordSnap.exists) {
      return { record: recordSnap.data() as AttendanceRecord, alreadyIn: true };
    }
    const now = new Date().toISOString();
    const p = pelatihFromDoc(pelatihSnap);
    const record: AttendanceRecord = {
      memberId: p.id,
      code: p.code,
      name: p.name,
      status: "member",
      method: opts.method,
      at: now,
      peran: "pelatih",
    };
    tx.set(recordRef, record);
    tx.update(sessionRef, { pelatihCount: FieldValue.increment(1) });
    tx.update(pelatihRef, {
      attendanceCount: FieldValue.increment(1),
      lastAttendedAt: now,
    });
    return { record, alreadyIn: false };
  });
}

/** Tanda perubahan murah: berubah kalau ada yang ngelist/hadir/batal. Dipakai polling ringan. */
export function sesiSig(doc: FirebaseFirestore.DocumentSnapshot): string {
  return `${doc.get("attendeeCount") ?? 0}-${doc.get("rsvpCount") ?? 0}-${doc.get("pelatihCount") ?? 0}`;
}

export function memberFromDoc(
  doc: FirebaseFirestore.QueryDocumentSnapshot | FirebaseFirestore.DocumentSnapshot
): Member {
  const d = doc.data() ?? {};
  return {
    id: doc.id,
    code: d.code ?? "",
    name: d.name ?? "",
    phone: d.phone ?? "",
    address: d.address ?? "",
    job: d.job ?? "",
    reason: d.reason ?? "",
    source: d.source ?? "",
    deletedAt: d.deletedAt ?? null,
    deletedBy: d.deletedBy ?? "",
    nickname: d.nickname ?? "",
    age: d.age ?? "",
    gender: d.gender ?? "",
    religion: d.religion ?? "",
    maritalStatus: d.maritalStatus ?? "",
    canSwim: d.canSwim ?? "",
    waterTrauma: d.waterTrauma ?? "",
    healthNotes: d.healthNotes ?? "",
    isSwimCoach: d.isSwimCoach ?? "",
    knowFrom: d.knowFrom ?? "",
    birthPlace: d.birthPlace ?? "",
    birthDate: d.birthDate ?? "",
    district: d.district ?? "",
    city: d.city ?? "",
    province: d.province ?? "",
    pusatOpenedAt: d.pusatOpenedAt ?? null,
    grupMemberDikirimAt: d.grupMemberDikirimAt ?? null,
    grupMemberDikirimBy: d.grupMemberDikirimBy ?? "",
    status: (d.status as MemberStatus) ?? "calon",
    verifikasi: bacaVerifikasi(d.verifikasi),
    verifikasiAt: d.verifikasiAt ?? null,
    verifikasiBy: d.verifikasiBy ?? "",
    verifikasiCatatan: d.verifikasiCatatan ?? "",
    attendanceCount: d.attendanceCount ?? 0,
    firstAttendedAt: d.firstAttendedAt ?? null,
    lastAttendedAt: d.lastAttendedAt ?? null,
    createdAt: d.createdAt ?? "",
    note: d.note ?? "",
  };
}

export function sessionFromDoc(
  doc: FirebaseFirestore.QueryDocumentSnapshot | FirebaseFirestore.DocumentSnapshot
): TrainingSession {
  const d = doc.data() ?? {};
  return {
    id: doc.id,
    title: d.title ?? "",
    date: d.date ?? "",
    startTime: d.startTime ?? "",
    location: d.location ?? "",
    open: d.open ?? false,
    createdAt: d.createdAt ?? "",
    createdBy: d.createdBy ?? "",
    attendeeCount: d.attendeeCount ?? 0,
    rsvpCount: d.rsvpCount ?? 0,
    quota: d.quota ?? 0,
    coaches: Array.isArray(d.coaches) ? d.coaches : [],
    fee: d.fee ?? "",
    weekId: d.weekId ?? undefined,
    deletedAt: d.deletedAt ?? null,
  };
}

export function weekFromDoc(
  doc: FirebaseFirestore.QueryDocumentSnapshot | FirebaseFirestore.DocumentSnapshot
): Week {
  const d = doc.data() ?? {};
  return {
    id: doc.id,
    label: d.label ?? "",
    startDate: d.startDate ?? "",
    endDate: d.endDate ?? "",
    open: d.open ?? true,
    createdAt: d.createdAt ?? "",
    createdBy: d.createdBy ?? "",
    sessionCount: d.sessionCount ?? 0,
  };
}

/**
 * Daftar ikut latihan (RSVP). Idempoten — kalau sudah terdaftar, tidak dobel.
 * Menolak kalau kuota sesi sudah penuh.
 */
/**
 * Semua dokumen ngelist milik satu member di satu sesi. Biasanya id dokumen = id member,
 * tapi data lama bisa saja tersimpan dengan id lain — jadi dicari juga lewat field memberId.
 */
async function rsvpMilik(
  tx: FirebaseFirestore.Transaction,
  sessionRef: FirebaseFirestore.DocumentReference,
  memberId: string
): Promise<FirebaseFirestore.DocumentSnapshot[]> {
  const col = sessionRef.collection("rsvp");
  const [byId, byField] = await Promise.all([tx.get(col.doc(memberId)), tx.get(col.where("memberId", "==", memberId))]);
  const hasil = new Map<string, FirebaseFirestore.DocumentSnapshot>();
  if (byId.exists) hasil.set(byId.ref.path, byId);
  for (const d of byField.docs) hasil.set(d.ref.path, d);
  return [...hasil.values()];
}

export async function joinSession(sessionId: string, memberId: string, sesiLainIds: string[] = []) {
  const db = adminDb();
  const sessionRef = db.collection("sessions").doc(sessionId);
  const memberRef = db.collection("members").doc(memberId);
  const rsvpRef = sessionRef.collection("rsvp").doc(memberId);
  const lainSesi = sesiLainIds
    .filter((id) => id !== sessionId)
    .map((id) => db.collection("sessions").doc(id));

  const wo = await opsiWaktu();
  return db.runTransaction(async (tx) => {
    const [sessionSnap, memberSnap, milik, ...milikLain] = await Promise.all([
      tx.get(sessionRef),
      tx.get(memberRef),
      rsvpMilik(tx, sessionRef, memberId),
      ...lainSesi.map((r) => rsvpMilik(tx, r, memberId)),
    ]);
    const rsvpSnap = { exists: milik.length > 0 };
    const lainSnaps = milikLain.map((m) => ({ exists: m.length > 0 }));
    if (!sessionSnap.exists || sessionSnap.get("deletedAt")) throw new HttpError(404, "Sesi latihan tidak ditemukan.");
    if (!memberSnap.exists || memberSnap.get("deletedAt")) throw new HttpError(404, "Data member tidak ditemukan.");

    const session = sessionFromDoc(sessionSnap);
    if (rsvpSnap.exists) return { alreadyIn: true, session };

    // Satu orang hanya boleh ngelist 1 latihan per paket jadwal (minggu) —
    // kecuali mulai H-1 jam tertentu: sesi yang masih ada slot boleh diikuti sebagai tambahan
    // (kuota tetap dicek di bawah).
    if (lainSnaps.some((x) => x.exists) && !tambahanTerbuka(session.date, wo.tambahanJam)) {
      const [j, n] = bacaJamTambahan(wo.tambahanJam);
      throw new HttpError(
        409,
        `Kamu sudah ngelist di sesi lain minggu ini. Satu orang hanya bisa ikut 1 latihan per jadwal — batalkan dulu sesi itu kalau mau ganti. Kalau slot sesi ini masih ada, kamu bisa ikut tambahan mulai H-1 pukul ${String(j).padStart(2, "0")}.${String(n).padStart(2, "0")}.`
      );
    }

    const waktu = cekWaktuPresensi(session.date, session.startTime ?? "", wo);
    if (!waktu.boleh && waktu.alasan === "lewat") {
      throw new HttpError(409, "Sesi ini sudah lewat, tidak bisa ngelist lagi.");
    }
    if (session.quota > 0 && session.rsvpCount >= session.quota) {
      throw new HttpError(409, "Kuota sesi ini sudah penuh.");
    }

    const member = memberFromDoc(memberSnap);
    // Screening pengurus: yang belum disetujui tidak boleh ngelist sama sekali.
    if (member.verifikasi !== "disetujui") {
      throw new HttpError(403, pesanBelumLolos(member));
    }

    const entry: RsvpEntry = {
      memberId: member.id,
      code: member.code,
      name: member.name,
      status: member.status,
      at: new Date().toISOString(),
      attended: false,
    };
    tx.set(rsvpRef, entry);
    tx.update(sessionRef, {
      rsvpCount: FieldValue.increment(1),
      [`rsvpNama.${member.id}`]: { n: member.name, at: entry.at },
    });
    return { alreadyIn: false, session };
  });
}

/**
 * Batal ikut. Tidak bisa dibatalkan kalau sudah terlanjur hadir.
 * Menghapus SEMUA dokumen ngelist milik member itu (termasuk data lama dengan id lain),
 * lalu angka & daftar nama di dokumen sesi disamakan lagi dengan isi sebenarnya.
 */
export async function leaveSession(sessionId: string, memberId: string) {
  const db = adminDb();
  const sessionRef = db.collection("sessions").doc(sessionId);

  const hasil = await db.runTransaction(async (tx) => {
    const milik = await rsvpMilik(tx, sessionRef, memberId);
    if (milik.some((d) => (d.data() as RsvpEntry).attended)) {
      throw new HttpError(409, "Kehadiranmu sudah tercatat, tidak bisa dibatalkan.");
    }
    for (const d of milik) tx.delete(d.ref);
    const hapusNama: Record<string, FirebaseFirestore.FieldValue> = {
      [`rsvpNama.${memberId}`]: FieldValue.delete(),
    };
    for (const d of milik) hapusNama[`rsvpNama.${d.id}`] = FieldValue.delete();
    tx.update(sessionRef, hapusNama);
    return { removed: milik.length > 0 };
  });
  // Angka "ikut" dihitung ulang dari daftar yang tersisa (aman dari selisih).
  await sinkronRsvp(sessionId);
  return hasil;
}

/**
 * Daftar nama yang ngelist, disimpan juga di dokumen sesi (field rsvpNama)
 * supaya link jadwal cukup membaca dokumen sesinya saja — bukan tiap dokumen
 * rsvp satu per satu. Sesi lama yang belum punya field ini diisi sekali (backfill).
 */
export type NamaNgelist = Record<string, { n: string; at: string }>;

export async function namaNgelist(
  doc: FirebaseFirestore.QueryDocumentSnapshot | FirebaseFirestore.DocumentSnapshot
): Promise<NamaNgelist> {
  if (doc.get("rsvpNamaLengkap") === true) return (doc.get("rsvpNama") as NamaNgelist) ?? {};
  const db = adminDb();
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(doc.ref);
    if (snap.get("rsvpNamaLengkap") === true) return (snap.get("rsvpNama") as NamaNgelist) ?? {};
    const rsvp = await tx.get(doc.ref.collection("rsvp"));
    const peta: NamaNgelist = {};
    for (const d of rsvp.docs) {
      const r = d.data() as RsvpEntry;
      peta[d.id] = { n: String(r.name ?? ""), at: String(r.at ?? "") };
    }
    tx.update(doc.ref, { rsvpNama: peta, rsvpNamaLengkap: true });
    return peta;
  });
}

/**
 * Samakan angka "ikut" (rsvpCount) & daftar nama di dokumen sesi dengan isi
 * daftar ngelist yang sebenarnya. Dipanggil saat admin membuka rincian sesi,
 * supaya angka di daftar sesi dan di rincian selalu sama.
 */
export async function sinkronRsvp(sessionId: string): Promise<RsvpEntry[]> {
  const db = adminDb();
  const ref = db.collection("sessions").doc(sessionId);
  return db.runTransaction(async (tx) => {
    const [snap, rsvp] = await Promise.all([tx.get(ref), tx.get(ref.collection("rsvp"))]);
    const daftar = rsvp.docs
      .map((d) => {
        const r = d.data() as RsvpEntry;
        return { ...r, memberId: r.memberId ?? d.id, at: String(r.at ?? "") };
      })
      .sort((a, b) => a.at.localeCompare(b.at));
    if (snap.exists) {
      const peta: NamaNgelist = {};
      for (const r of daftar) peta[r.memberId] = { n: String(r.name ?? ""), at: r.at };
      const lama = (snap.get("rsvpNama") as NamaNgelist | undefined) ?? {};
      const beda =
        Number(snap.get("rsvpCount") ?? 0) !== daftar.length ||
        snap.get("rsvpNamaLengkap") !== true ||
        Object.keys(lama).length !== daftar.length;
      if (beda) tx.update(ref, { rsvpCount: daftar.length, rsvpNama: peta, rsvpNamaLengkap: true });
    }
    return daftar;
  });
}

/** Nama-nama yang ngelist, urut waktu ngelist. */
export function urutNama(peta: NamaNgelist): string[] {
  return Object.values(peta)
    .sort((a, b) => String(a.at ?? "").localeCompare(String(b.at ?? "")))
    .map((x) => x.n);
}

export async function listRsvp(sessionId: string): Promise<RsvpEntry[]> {
  // Tanpa orderBy di query: dokumen yang tidak punya field "at" tetap ikut terhitung.
  const snap = await adminDb().collection("sessions").doc(sessionId).collection("rsvp").get();
  return snap.docs
    .map((d) => {
      const r = d.data() as RsvpEntry;
      return { ...r, memberId: r.memberId ?? d.id, at: String(r.at ?? "") };
    })
    .sort((a, b) => a.at.localeCompare(b.at));
}

/**
 * Catat kehadiran. Idempoten: satu member hanya tercatat sekali per sesi.
 * Kalau ini latihan pertamanya, status otomatis naik dari "calon" jadi "member".
 */
export async function recordAttendance(opts: {
  sessionId: string;
  memberId: string;
  method: AttendanceRecord["method"];
  /** Izinkan hadir walau tidak ada di daftar ikut — hanya untuk relawan pelatih. */
  force?: boolean;
}): Promise<{ record: AttendanceRecord; alreadyIn: boolean; promoted: boolean }> {
  const db = adminDb();
  const sessionRef = db.collection("sessions").doc(opts.sessionId);
  const memberRef = db.collection("members").doc(opts.memberId);
  const recordRef = sessionRef.collection("attendance").doc(opts.memberId);
  const rsvpRefBaru = sessionRef.collection("rsvp").doc(opts.memberId);

  const wo = await opsiWaktu();
  const hasil = await db.runTransaction(async (tx) => {
    const [sessionSnap, memberSnap, recordSnap, milik] = await Promise.all([
      tx.get(sessionRef),
      tx.get(memberRef),
      tx.get(recordRef),
      rsvpMilik(tx, sessionRef, opts.memberId),
    ]);
    const rsvpSnap = { exists: milik.length > 0 };
    const rsvpRef = milik[0]?.ref ?? rsvpRefBaru;

    if (!sessionSnap.exists || sessionSnap.get("deletedAt")) throw new HttpError(404, "Sesi latihan tidak ditemukan.");
    if (!memberSnap.exists || memberSnap.get("deletedAt")) throw new HttpError(404, "Data member tidak ditemukan.");

    const session = sessionFromDoc(sessionSnap);
    if (!session.open) throw new HttpError(409, "Presensi untuk sesi ini sudah ditutup.");

    // Belum waktunya (atau sudah lewat) — kecuali relawan pelatih menimpanya.
    if (!opts.force) {
      const waktu = cekWaktuPresensi(session.date, session.startTime ?? "", wo);
      if (!waktu.boleh) throw new HttpError(409, waktu.pesan);
    }

    const member = memberFromDoc(memberSnap);

    // Berlaku juga saat relawan pelatih menimpa lewat "Tetap catat hadir":
    // yang belum lolos screening memang belum boleh masuk kolam.
    if (member.verifikasi !== "disetujui") {
      throw new HttpError(
        403,
        member.verifikasi === "menunggu"
          ? `${member.name} belum diverifikasi pengurus, jadi belum boleh ikut latihan.`
          : `${member.name} sedang tidak diizinkan ikut latihan (${member.verifikasi}). Hubungi admin.`
      );
    }

    if (!rsvpSnap.exists && !opts.force) {
      throw new HttpError(
        403,
        `${member.name} belum ngelist ikut latihan ini. Hubungi relawan pelatih untuk didaftarkan.`
      );
    }

    if (recordSnap.exists) {
      return {
        record: recordSnap.data() as AttendanceRecord,
        alreadyIn: true,
        promoted: false,
      };
    }

    const now = new Date().toISOString();
    const promoted = member.status === "calon";

    const record: AttendanceRecord = {
      memberId: member.id,
      code: member.code,
      name: member.name,
      status: "member",
      method: opts.method,
      at: now,
    };

    tx.set(recordRef, record);
    tx.update(sessionRef, { attendeeCount: FieldValue.increment(1) });
    if (rsvpSnap.exists) {
      tx.update(rsvpRef, { attended: true });
    } else {
      // Dicatat paksa oleh relawan pelatih: sekalian masukkan ke daftar ikut.
      tx.set(rsvpRef, {
        memberId: member.id,
        code: member.code,
        name: member.name,
        status: member.status,
        at: now,
        attended: true,
      });
      tx.update(sessionRef, {
        rsvpCount: FieldValue.increment(1),
        [`rsvpNama.${member.id}`]: { n: member.name, at: now },
      });
    }
    tx.update(memberRef, {
      status: "member",
      attendanceCount: FieldValue.increment(1),
      lastAttendedAt: now,
      ...(member.firstAttendedAt ? {} : { firstAttendedAt: now }),
    });

    return { record, alreadyIn: false, promoted };
  });
  // Status calon → member berubah: indeks nama perlu dibangun ulang.
  if (hasil.promoted) await resetIndeksNama();
  return hasil;
}

/**
 * Indeks nama untuk pencarian di halaman "ngelist".
 *
 * Firestore tidak punya pencarian "mengandung kata", jadi daftar nama disaring
 * di memori. Supaya hemat kuota, semua nama disimpan dalam SATU dokumen
 * ringkasan (meta/indeksNama): sekali cari cukup 1 baca, bukan ratusan.
 * Dokumen itu dihapus tiap ada perubahan data member (resetIndeksNama), lalu
 * dibangun ulang sekali saat pencarian berikutnya.
 */
const INDEKS_MEMORI_MS = 60_000;
type BarisIndeks = {
  id: string;
  name: string;
  status: MemberStatus;
  verifikasi: Verifikasi;
  catatan: string;
  code?: string;
  phone?: string;
  /** Member yang link grup WA Member-nya belum dikirim (untuk ringkasan dashboard). */
  grupBelum?: boolean;
};
let indeksNama: { at: number; data: BarisIndeks[] } | null = null;

function refIndeksNama() {
  return adminDb().collection("meta").doc("indeksNama");
}

async function bangunIndeksNama(): Promise<BarisIndeks[]> {
  const snap = await adminDb()
    .collection("members")
    .select("name", "code", "phone", "status", "verifikasi", "verifikasiCatatan", "deletedAt", "grupMemberDikirimAt")
    .get();
  const data: BarisIndeks[] = snap.docs
    .filter((d) => !d.get("deletedAt"))
    .map((d) => ({
      id: d.id,
      // Dipotong supaya dokumen ringkasan tidak bisa membengkak lewat batas 1 MB.
      name: String(d.get("name") ?? "").slice(0, 100),
      status: (d.get("status") as MemberStatus) ?? "calon",
      verifikasi: bacaVerifikasi(d.get("verifikasi")),
      catatan: String(d.get("verifikasiCatatan") ?? "").slice(0, 300),
      code: String(d.get("code") ?? "").slice(0, 20),
      phone: String(d.get("phone") ?? "").slice(0, 25),
      grupBelum: d.get("status") === "member" && !d.get("grupMemberDikirimAt"),
    }));
  await refIndeksNama().set({ items: data, builtAt: new Date().toISOString() });
  return data;
}

async function bacaIndeksNama(segar = false): Promise<BarisIndeks[]> {
  const now = Date.now();
  // segar: lewati cache memori (halaman admin harus langsung melihat perubahan; tetap 1 baca).
  if (!segar && indeksNama && now - indeksNama.at < INDEKS_MEMORI_MS) return indeksNama.data;
  const doc = await refIndeksNama().get();
  const data = doc.exists ? ((doc.get("items") as BarisIndeks[]) ?? []) : await bangunIndeksNama();
  indeksNama = { at: now, data };
  return data;
}

export async function cariNama(q: string, batas = 12) {
  const kunci = q.trim().toLowerCase();
  return (await bacaIndeksNama())
    .filter((m) => m.name.toLowerCase().includes(kunci))
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, batas)
    // Hanya nama & status: status verifikasi dan catatan pengurus baru diberikan
    // setelah orangnya membuktikan dirinya (4 digit WA) — supaya tidak bisa diintip orang lain.
    .map(({ id, name, status }) => ({ id, name, status }));
}

/**
 * Satu halaman daftar member untuk admin. Pencarian & filter dilakukan di indeks
 * (1 baca), lalu hanya member di halaman itu yang dibaca lengkap.
 */
export async function halamanMember(opts: { halaman: number; per: number; q: string; filter: string }) {
  // Indeks lama (sebelum ada kolom kode/HP) dibangun ulang sekali.
  let data = await bacaIndeksNama(true);
  if (data.length > 0 && data[0].code === undefined) {
    await resetIndeksNama();
    data = await bacaIndeksNama(true);
  }
  const needle = opts.q.trim().toLowerCase();
  const cocok = data
    .filter(
      (m) =>
        (opts.filter !== "member" && opts.filter !== "calon" ? true : m.status === opts.filter) &&
        (!needle ||
          m.name.toLowerCase().includes(needle) ||
          (m.code ?? "").toLowerCase().includes(needle) ||
          (m.phone ?? "").includes(needle))
    )
    .sort((a, b) => a.name.localeCompare(b.name));
  const total = cocok.length;
  const per = Math.min(100, Math.max(5, opts.per));
  const maksHalaman = Math.max(1, Math.ceil(total / per));
  const halaman = Math.min(maksHalaman, Math.max(1, opts.halaman));
  const ids = cocok.slice((halaman - 1) * per, halaman * per).map((m) => m.id);
  const db = adminDb();
  const docs = ids.length ? await db.getAll(...ids.map((id) => db.collection("members").doc(id))) : [];
  const members = docs.filter((d) => d.exists && !d.get("deletedAt")).map(memberFromDoc);
  return { members, total, halaman, per };
}

/** Angka ringkasan dashboard admin dari indeks nama (1 baca, bukan ratusan). */
export async function ringkasanMember() {
  const data = await bacaIndeksNama(true);
  return {
    member: data.filter((m) => m.status === "member").length,
    calon: data.filter((m) => m.status === "calon").length,
    menunggu: data.filter((m) => m.verifikasi === "menunggu").length,
    grupBelum: data.filter((m) => m.grupBelum).length,
  };
}

/**
 * Dipanggil setelah data member berubah (daftar baru, verifikasi, hapus, naik
 * status) supaya indeks tidak basi. Cukup 1 tulis; pembangunan ulang ditunda
 * sampai ada yang mencari, jadi beberapa perubahan beruntun = 1 kali bangun ulang.
 */
export async function resetIndeksNama() {
  indeksNama = null;
  try {
    await refIndeksNama().delete();
  } catch {
    // Gagal hapus bukan masalah besar: paling lama indeks basi sampai reset berikutnya.
  }
}

export function scheduleFromDoc(
  doc: FirebaseFirestore.QueryDocumentSnapshot | FirebaseFirestore.DocumentSnapshot
): Schedule {
  const d = doc.data() ?? {};
  return {
    id: doc.id,
    day: d.day ?? "",
    time: d.time ?? "",
    pool: d.pool ?? "",
    status: (d.status as ScheduleStatus) === "Penuh" ? "Penuh" : "Tersedia",
    order: typeof d.order === "number" ? d.order : 0,
    deletedAt: d.deletedAt ?? null,
  };
}

/** Jadwal latihan, urut sesuai kolom order. Aman dipanggil saat DB kosong. */
export async function listSchedules(opts: { dihapus?: boolean } = {}): Promise<Schedule[]> {
  const snap = await adminDb().collection("schedules").orderBy("order").get();
  return snap.docs
    .map(scheduleFromDoc)
    .filter((s) => (opts.dihapus ? Boolean(s.deletedAt) : !s.deletedAt));
}
