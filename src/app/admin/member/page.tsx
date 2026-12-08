"use client";

import Link from "next/link";
import { Fragment, useCallback, useEffect, useState } from "react";
import { AdminShell } from "@/components/AdminShell";
import { useAdmin } from "@/components/useAdmin";
import { ImporMember } from "@/components/ImporMember";
import type { Member, MemberStatus } from "@/lib/types";
import { nomorWa } from "@/lib/config";
import { NomorWa } from "@/components/NomorWa";
import { tanya, toast } from "@/components/Notif";
import { barisCsv } from "@/lib/csv";

export default function MemberPage() {
  return (
    <AdminShell>
      <Member />
    </AdminShell>
  );
}

function Member() {
  const { user, api } = useAdmin();
  const [members, setMembers] = useState<Member[]>([]);
  const [filter, setFilter] = useState<"semua" | MemberStatus>("semua");
  const [q, setQ] = useState("");
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    name: "",
    phone: "",
    address: "",
    note: "",
    status: "calon" as MemberStatus,
  });
  const [busy, setBusy] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [buka, setBuka] = useState("");
  const [showImpor, setShowImpor] = useState(false);
  const [grupMember, setGrupMember] = useState("");
  const [showPendataan, setShowPendataan] = useState(false);
  const [origin, setOrigin] = useState("");
  // Paging: hanya member di halaman ini yang dibaca dari database.
  const PER = 20;
  const [halaman, setHalaman] = useState(1);
  const [total, setTotal] = useState(0);
  const [qCari, setQCari] = useState("");
  const [memuat, setMemuat] = useState(false);
  const [csvBusy, setCsvBusy] = useState(false);

  useEffect(() => setOrigin(window.location.origin), []);
  const linkPendataan = `${origin}/daftar-member`;

  // Ketikan pencarian ditunda sebentar supaya tidak memanggil server tiap huruf.
  useEffect(() => {
    const t = setTimeout(() => {
      if (q.trim() === qCari) return;
      setQCari(q.trim());
      setHalaman(1); // pencarian baru → kembali ke halaman 1
    }, 350);
    return () => clearTimeout(t);
  }, [q, qCari]);

  const muat = useCallback(() => {
    if (!user) return;
    setMemuat(true);
    const qs = new URLSearchParams({ halaman: String(halaman), per: String(PER), filter, q: qCari });
    api<{ members: Member[]; total: number; halaman: number }>(`/api/admin/members?${qs}`)
      .then((d) => {
        setMembers(d.members);
        setTotal(d.total);
        if (d.halaman !== halaman) setHalaman(d.halaman);
      })
      .catch((e) => setError(e.message))
      .finally(() => setMemuat(false));
  }, [user, api, halaman, filter, qCari]);

  useEffect(() => muat(), [muat]);

  useEffect(() => {
    if (!user) return;
    api<{ settings: { waGroupMember: string } }>("/api/admin/pengaturan")
      .then((d) => setGrupMember(d.settings.waGroupMember))
      .catch(() => {});
  }, [user, api]);

  const shown = members;
  const maksHalaman = Math.max(1, Math.ceil(total / PER));
  const nomorAwal = (halaman - 1) * PER;

  async function tambah(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api<{ member: Member }>("/api/admin/members", {
        method: "POST",
        body: JSON.stringify(form),
      });
      muat();
      setForm({ name: "", phone: "", address: "", note: "", status: "calon" });
      setShowForm(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function unduhCsv() {
    // CSV tetap berisi SEMUA data yang cocok dengan filter/pencarian (dibaca hanya saat tombol ditekan).
    setCsvBusy(true);
    let semua: Member[] = [];
    try {
      semua = (await api<{ members: Member[] }>("/api/admin/members")).members;
    } catch (err) {
      setError((err as Error).message);
      setCsvBusy(false);
      return;
    }
    setCsvBusy(false);
    const needle = qCari.toLowerCase();
    const terpilih = semua.filter(
      (m) =>
        (filter === "semua" || m.status === filter) &&
        (!needle ||
          m.name.toLowerCase().includes(needle) ||
          m.code.toLowerCase().includes(needle) ||
          (m.phone ?? "").includes(needle))
    );
    const kolom: [string, (m: Member) => string][] = [
      ["Nama lengkap", (m) => m.name],
      ["Nama panggilan", (m) => m.nickname ?? ""],
      ["Kode", (m) => m.code],
      ["Status", (m) => (m.status === "calon" ? "calon member" : "member")],
      ["Usia", (m) => m.age ?? ""],
      ["Jenis kelamin", (m) => m.gender ?? ""],
      ["Agama", (m) => m.religion ?? ""],
      ["Alamat domisili", (m) => m.address ?? ""],
      ["Pekerjaan", (m) => m.job ?? ""],
      ["Status pernikahan", (m) => m.maritalStatus ?? ""],
      ["Sudah bisa berenang", (m) => m.canSwim ?? ""],
      ["Trauma air", (m) => m.waterTrauma ?? ""],
      ["Riwayat penyakit", (m) => m.healthNotes ?? ""],
      ["Pelatih renang", (m) => m.isSwimCoach ?? ""],
      ["Kenal MSS dari", (m) => m.knowFrom ?? ""],
      ["Motivasi / lama ikut MSS", (m) => m.reason ?? ""],
      ["No WhatsApp", (m) => m.phone ?? ""],
      ["Jumlah hadir", (m) => String(m.attendanceCount)],
      ["Terdaftar", (m) => (m.createdAt ? new Date(m.createdAt).toLocaleDateString("id-ID") : "")],
    ];
    const rows = [kolom.map((k) => k[0]), ...terpilih.map((m) => kolom.map((k) => k[1](m)))];
    // barisCsv: isian diawali = + - @ diberi petik supaya tidak jadi rumus di Excel.
    const csv = barisCsv(rows);
    const url = URL.createObjectURL(new Blob([`\ufeff${csv}`], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `member-mss-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function kirimLinkPusat(m: Member) {
    try {
      const d = await api<{ url: string }>(`/api/admin/members/${m.id}/pusat-link`);
      const wa = nomorWa(m.phone);
      const teks = encodeURIComponent(
        `Assalamualaikum ${m.name}, selamat sudah jadi member MSS Bangkalan! ` +
          `Satu langkah lagi: lengkapi pendataan MSS Pusat lewat tautan ini ya (isian sudah otomatis terisi):\n${d.url}`
      );
      window.open(wa ? `https://wa.me/${wa}?text=${teks}` : `https://wa.me/?text=${teks}`, "_blank");
    } catch (err) {
      setError((err as Error).message);
    }
  }

  /** Buka WhatsApp dengan link grup member sudah tertempel, siap kirim. */
  function bukaChatGrupMember(m: Member) {
    const wa = nomorWa(m.phone);
    const link = grupMember || "(link grup belum diisi pengurus di menu Pengaturan)";
    const teks = encodeURIComponent(
      `Assalamualaikum ${m.name}, terima kasih sudah ikut latihan pertama bersama MSS Bangkalan! ` +
        `Kamu sudah dikonfirmasi jadi member. Silakan gabung grup WhatsApp Member lewat link ini ya:\n${link}`
    );
    window.open(wa ? `https://wa.me/${wa}?text=${teks}` : `https://wa.me/?text=${teks}`, "_blank");
  }

  /** Tandai link grup sudah dikirim, supaya tidak terus muncul di daftar menunggu. */
  async function konfirmasiGrupMember(m: Member) {
    try {
      const d = await api<{ member: Member }>(`/api/admin/members/${m.id}/grup-member`, {
        method: "PATCH",
      });
      setMembers((prev) => prev.map((x) => (x.id === m.id ? d.member : x)));
      toast(`Link grup untuk ${m.name} ditandai sudah dikirim`);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function ubahStatus(m: Member) {
    const baru: MemberStatus = m.status === "member" ? "calon" : "member";
    try {
      const d = await api<{ member: Member }>(`/api/admin/members/${m.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: baru }),
      });
      setMembers((prev) => prev.map((x) => (x.id === m.id ? d.member : x)));
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function hapus(m: Member) {
    if (
      !(await tanya(`Data ${m.name} disembunyikan (masuk menu Sampah) dan bisa dipulihkan kapan saja.`, {
        judul: "Hapus member?",
        ya: "Ya, hapus",
        bahaya: true,
      }))
    )
      return;
    try {
      await api(`/api/admin/members/${m.id}`, { method: "DELETE" });
      muat();
      toast(`${m.name} dipindah ke Sampah`);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-lg font-bold">Member</h1>
        <button onClick={unduhCsv} disabled={csvBusy} className="btn btn-ghost ml-auto">
          {csvBusy ? "Menyiapkan CSV…" : "Unduh CSV"}
        </button>
        <button onClick={() => setShowImpor((v) => !v)} className="btn btn-ghost">
          {showImpor ? "Tutup impor" : "Impor CSV"}
        </button>
        <button onClick={() => setShowPendataan((v) => !v)} className="btn btn-ghost">
          {showPendataan ? "Tutup link pendataan" : "Link pendataan member lama"}
        </button>
        <button onClick={() => setShowForm((v) => !v)} className="btn btn-primary">
          {showForm ? "Batal" : "+ Tambah"}
        </button>
      </div>

      {showPendataan && (
        <div className="panel p-4">
          <p className="mb-1 text-sm font-bold">Link pendataan ulang member lama</p>
          <p className="mb-2 text-xs text-[var(--muted)]">
            Khusus member yang sudah lama ikut MSS, untuk mendata ulang dirinya setelah database
            direset — langsung berstatus member &amp; lolos verifikasi, <b>tidak</b> lewat antrean
            screening seperti pendaftaran calon member baru. Jangan sebar ke orang yang belum
            pernah ikut latihan sama sekali.
          </p>
          <p className="mb-2 break-all rounded-lg bg-[var(--accent-soft)] p-2 font-mono text-xs">
            {linkPendataan}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={async () => {
                if (
                  !(await tanya("Semua member yang mengisi lewat form pendataan ulang akan ditandai SUDAH LAPOR.", {
                    judul: "Tandai semua sudah lapor?",
                    ya: "Ya, tandai",
                  }))
                )
                  return;
                try {
                  const d = await api<{ diperbarui: number }>("/api/admin/members/tandai-lapor", { method: "POST" });
                  muat();
                  toast(`${d.diperbarui} member ditandai sudah lapor`);
                } catch (err) {
                  setError((err as Error).message);
                }
              }}
              className="btn btn-ghost px-3 py-1 text-xs"
            >
              Tandai semua sudah lapor
            </button>
            <button
              onClick={() => navigator.clipboard?.writeText(linkPendataan)}
              className="btn btn-ghost px-3 py-1 text-xs"
            >
              Salin link
            </button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(
                `Assalamualaikum, mohon isi ulang data diri sebagai member MSS Chapter Bangkalan lewat link ini ya:\n${linkPendataan}\n\nStatus membermu tetap aman, ini cuma pendataan ulang karena sistemnya baru.`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary px-3 py-1 text-xs"
            >
              Bagikan lewat WhatsApp
            </a>
          </div>
        </div>
      )}

      {showImpor && (
        <ImporMember
          api={api}
          onSelesai={() => muat()}
        />
      )}

      {showForm && (
        <form onSubmit={tambah} className="panel grid gap-3 p-4 sm:grid-cols-2">
          <div>
            <label className="label">Nama lengkap</label>
            <input
              required
              className="field"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Nomor WhatsApp</label>
            <input
              className="field"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Alamat</label>
            <input
              className="field"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Catatan</label>
            <input
              className="field"
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Status</label>
            <div className="flex flex-wrap gap-2">
              {(["calon", "member"] as const).map((st) => (
                <button
                  type="button"
                  key={st}
                  onClick={() => setForm({ ...form, status: st })}
                  className={`btn px-4 py-2 text-sm ${
                    form.status === st ? "btn-primary" : "btn-ghost"
                  }`}
                >
                  {st === "calon" ? "Calon member" : "Member"}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-[var(--muted)]">
              Pilih <b>Member</b> untuk yang sudah pernah ikut latihan. Calon member naik sendiri
              jadi member begitu kehadiran latihan pertamanya tercatat.
            </p>
          </div>

          <div className="sm:col-span-2">
            <button disabled={busy} className="btn btn-primary">
              {busy
                ? "Menyimpan…"
                : form.status === "member"
                  ? "Simpan sebagai member"
                  : "Simpan sebagai calon member"}
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap gap-2">
        {(["semua", "member", "calon"] as const).map((f) => (
          <button
            key={f}
            onClick={() => {
              setFilter(f);
              setHalaman(1);
            }}
            className={`btn px-3 py-1 text-xs ${filter === f ? "btn-primary" : "btn-ghost"}`}
          >
            {f === "semua" ? "Semua" : f === "member" ? "Member" : "Calon member"}
          </button>
        ))}
        <input
          placeholder="Cari nama / kode / HP…"
          className="field ml-auto max-w-56"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      {error && <p className="text-sm text-[var(--danger)]">{error}</p>}

      <div className="panel overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[var(--line)] text-left text-xs uppercase text-[var(--muted)]">
              <th className="w-10 px-2 py-2.5 text-right">No</th>
              <th className="px-4 py-2.5">Nama</th>
              <th className="px-4 py-2.5">Kode</th>
              <th className="px-4 py-2.5">Status</th>
              <th className="px-4 py-2.5">Hadir</th>
              <th className="px-4 py-2.5">Terakhir</th>
              <th className="px-4 py-2.5"></th>
            </tr>
          </thead>
          <tbody>
            {shown.map((m, i) => (
              <Fragment key={m.id}>
              <tr className="border-b border-[var(--line)] last:border-0">
                <td className="px-2 py-2.5 text-right align-top text-xs text-[var(--muted)]">{nomorAwal + i + 1}</td>
                <td className="px-4 py-2.5">
                  <button
                    onClick={() => setBuka(buka === m.id ? "" : m.id)}
                    className="text-left font-medium hover:text-[var(--accent)]"
                  >
                    {buka === m.id ? "▾ " : "▸ "}
                    {m.name}
                    {m.nickname ? (
                      <span className="font-normal text-[var(--muted)]"> ({m.nickname})</span>
                    ) : null}
                  </button>
                  {m.phone && (
                    <div className="text-xs">
                      <NomorWa nomor={m.phone} />
                    </div>
                  )}
                </td>
                <td className="px-4 py-2.5 font-mono text-xs">{m.code}</td>
                <td className="px-4 py-2.5">
                  <span className={`badge ${m.status === "member" ? "badge-member" : "badge-calon"}`}>
                    {m.status === "member" ? "MEMBER" : "CALON"}
                  </span>
                  {m.verifikasi !== "disetujui" && (
                    <span className="badge ml-1 bg-amber-100 text-amber-800">
                      {m.verifikasi === "menunggu"
                        ? "BELUM DIVERIFIKASI"
                        : m.verifikasi === "ditunda"
                          ? "DITUNDA"
                          : "TIDAK LOLOS"}
                    </span>
                  )}
                  {m.status === "member" && !m.grupMemberDikirimAt && (
                    <span className="badge ml-1 bg-amber-100 text-amber-800">
                      MENUNGGU KONFIRMASI GRUP
                    </span>
                  )}
                  {m.status === "member" && !m.pusatOpenedAt && (
                    <span className="badge ml-1 bg-amber-100 text-amber-800">BELUM LAPOR</span>
                  )}
                  {m.isSwimCoach === "Ya" && (
                    <span className="badge ml-1 bg-[var(--accent-soft)] text-[var(--accent)]">
                      PELATIH
                    </span>
                  )}
                </td>
                <td className="px-4 py-2.5">{m.attendanceCount}×</td>
                <td className="px-4 py-2.5 text-xs text-[var(--muted)]">
                  {m.lastAttendedAt ? new Date(m.lastAttendedAt).toLocaleDateString("id-ID") : "—"}
                </td>
                <td className="px-4 py-2.5 text-right whitespace-nowrap">
                  <Link href={`/kartu/${m.code}`} className="text-xs text-[var(--accent)]">
                    Kartu QR
                  </Link>
                  {m.status === "member" && !m.grupMemberDikirimAt && (
                    <button
                      onClick={() => konfirmasiGrupMember(m)}
                      className="ml-3 text-xs text-[var(--accent)]"
                      title="Sudah kirim link grup WhatsApp Member? Tandai di sini."
                    >
                      Konfirmasi grup
                    </button>
                  )}
                  {m.status === "member" && !m.pusatOpenedAt && (
                    <button
                      onClick={() => kirimLinkPusat(m)}
                      className="ml-3 text-xs text-[var(--accent)]"
                      title="Kirim tautan pendataan MSS Pusat lewat WhatsApp"
                    >
                      Link pusat
                    </button>
                  )}
                  <button
                    onClick={() => hapus(m)}
                    className="ml-3 text-xs text-[var(--muted)] hover:text-[var(--danger)]"
                  >
                    Hapus
                  </button>
                </td>
              </tr>
              {buka === m.id && (
                <tr className="border-b border-[var(--line)] bg-[var(--accent-soft)]/40">
                  <td colSpan={7} className="px-4 py-3">
                    <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
                      <Baris label="Usia" value={m.age} />
                      <Baris label="Jenis kelamin" value={m.gender} />
                      <Baris label="Agama" value={m.religion} />
                      <Baris label="Status pernikahan" value={m.maritalStatus} />
                      <Baris label="Alamat domisili" value={m.address} />
                      <Baris label="Pekerjaan" value={m.job} />
                      <Baris label="Sudah bisa berenang" value={m.canSwim} />
                      <Baris label="Trauma air" value={m.waterTrauma} />
                      <Baris label="Riwayat penyakit" value={m.healthNotes} penting />
                      <Baris label="Pelatih renang" value={m.isSwimCoach} />
                      <Baris label="Kenal MSS dari" value={m.knowFrom} />
                      <Baris
                        label={
                          m.source === "web-pendataan-member"
                            ? "Sudah ikut MSS sejak"
                            : "Motivasi"
                        }
                        value={m.reason}
                      />
                      <Baris
                        label="Terdaftar"
                        value={
                          m.createdAt ? new Date(m.createdAt).toLocaleDateString("id-ID") : ""
                        }
                      />
                      <Baris label="Tempat lahir" value={m.birthPlace} />
                      <Baris label="Tanggal lahir" value={m.birthDate} />
                      <Baris label="Kecamatan" value={m.district} />
                      <Baris label="Kabupaten/Kota" value={m.city} />
                      <Baris label="Provinsi" value={m.province} />
                      <Baris label="Catatan pengurus" value={m.note} />
                    </dl>

                    {m.status === "member" && (
                      <div className="mt-3 rounded-lg border border-[var(--line)] p-3">
                        <p className="text-xs font-semibold">
                          {m.grupMemberDikirimAt
                            ? `Link grup Member sudah dikirim (${new Date(
                                m.grupMemberDikirimAt
                              ).toLocaleDateString("id-ID")})`
                            : "Sudah ikut latihan pertama — belum dikonfirmasi & dikirimi link grup Member"}
                        </p>
                        {!m.grupMemberDikirimAt && (
                          <div className="mt-2 flex flex-wrap gap-2">
                            <button
                              onClick={() => bukaChatGrupMember(m)}
                              className="btn btn-primary px-3 py-1 text-xs"
                            >
                              Kirim link grup via WhatsApp
                            </button>
                            <button
                              onClick={() => konfirmasiGrupMember(m)}
                              className="btn btn-ghost px-3 py-1 text-xs"
                            >
                              Tandai sudah dikirim
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="mt-3 border-t border-[var(--line)] pt-3">
                      <button
                        onClick={() => ubahStatus(m)}
                        className="btn btn-ghost px-3 py-1 text-xs"
                      >
                        {m.status === "member"
                          ? "Turunkan jadi calon member"
                          : "Jadikan member sekarang"}
                      </button>
                    </div>
                  </td>
                </tr>
              )}
              </Fragment>
            ))}
            {shown.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-center text-sm text-[var(--muted)]">
                  {memuat ? "Memuat…" : "Belum ada data."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {total > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-[var(--muted)]">
            {nomorAwal + 1}–{Math.min(nomorAwal + PER, total)} dari <b className="text-[var(--ink)]">{total}</b>
          </span>
          <div className="ml-auto flex items-center gap-2">
            <button
              disabled={halaman <= 1 || memuat}
              onClick={() => setHalaman((h) => h - 1)}
              className="btn btn-ghost px-3 py-1 text-xs"
            >
              ‹ Sebelumnya
            </button>
            <span className="text-xs text-[var(--muted)]">
              Hal. {halaman}/{maksHalaman}
            </span>
            <button
              disabled={halaman >= maksHalaman || memuat}
              onClick={() => setHalaman((h) => h + 1)}
              className="btn btn-ghost px-3 py-1 text-xs"
            >
              Berikutnya ›
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function Baris({
  label,
  value,
  penting,
}: {
  label: string;
  value?: string;
  penting?: boolean;
}) {
  const isi = (value ?? "").trim();
  const perluPerhatian =
    penting && isi !== "" && !/^(tidak ada|tidak|-|nihil|none)$/i.test(isi);
  return (
    <div className="flex gap-2 text-sm">
      <dt className="w-40 shrink-0 text-xs uppercase tracking-wide text-[var(--muted)]">
        {label}
      </dt>
      <dd className={perluPerhatian ? "font-semibold text-[var(--danger)]" : ""}>{isi || "—"}</dd>
    </div>
  );
}
