"use client";

import { useEffect, useState } from "react";
import { AdminShell } from "@/components/AdminShell";
import { useAdmin } from "@/components/useAdmin";
import { toast } from "@/components/Notif";

export default function PengaturanPage() {
  return (
    <AdminShell>
      <Pengaturan />
    </AdminShell>
  );
}

type Settings = {
  waGroupCalon: string;
  waGroupMember: string;
  pesanPembuka: string;
  pesanCatatan: string;
  htmDefault: string;
  daftarCalonDitutup: boolean;
  presensiBukaMenit: number;
  presensiTutupMenit: number;
  tambahanJam: string;
};

function Pengaturan() {
  const { user, api } = useAdmin();
  const [form, setForm] = useState<Settings>({
    waGroupCalon: "",
    waGroupMember: "",
    pesanPembuka: "",
    pesanCatatan: "",
    htmDefault: "",
    daftarCalonDitutup: true,
    presensiBukaMenit: 60,
    presensiTutupMenit: 120,
    tambahanJam: "18:00",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [cadBusy, setCadBusy] = useState(false);
  const [cadInfo, setCadInfo] = useState("");

  useEffect(() => {
    if (!user) return;
    api<{ settings: Settings }>("/api/admin/pengaturan")
      .then((d) => setForm(d.settings))
      .catch((e) => setError(e.message));
  }, [user, api]);

  async function simpan(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const d = await api<{ settings: Settings }>("/api/admin/pengaturan", {
        method: "POST",
        body: JSON.stringify(form),
      });
      setForm(d.settings);
      toast("Pengaturan tersimpan");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function unduhCadangan() {
    setCadBusy(true);
    setCadInfo("");
    try {
      const d = await api<{ diambilPada: string; jumlah: Record<string, number> }>("/api/admin/cadangan");
      const blob = new Blob([JSON.stringify(d, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `cadangan-mss-${d.diambilPada.slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
      setCadInfo(
        "Terunduh: " +
          Object.entries(d.jumlah)
            .map(([k, v]) => `${k} ${v}`)
            .join(", ")
      );
    } catch (err) {
      setCadInfo((err as Error).message);
    } finally {
      setCadBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-bold">Pengaturan</h1>
        <p className="text-xs text-[var(--muted)]">
          Link undangan grup WhatsApp. Bisa diganti kapan saja tanpa deploy ulang.
        </p>
      </div>

      <div className="panel p-4 text-sm">
        <p className="font-semibold">Cadangan data</p>
        <p className="mt-1 text-xs text-[var(--muted)]">
          Unduh semua data (member, relawan, jadwal, sesi, ngelist, kehadiran, pengaturan) sebagai satu
          berkas JSON. Hanya membaca, tidak mengubah apa pun. Lakukan sekali saja agar kuota
          Firestore tidak terpakai banyak.
        </p>
        <button onClick={unduhCadangan} disabled={cadBusy} className="btn btn-primary mt-3 px-3 py-1 text-xs">
          {cadBusy ? "Mengambil data…" : "Unduh cadangan (JSON)"}
        </button>
        {cadInfo && <p className="mt-2 text-xs text-[var(--muted)]">{cadInfo}</p>}
      </div>

      <div className="panel p-4 text-sm">
        <p className="font-semibold">Cara mengambil link undangan grup</p>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-[var(--muted)]">
          <li>Buka grupnya di WhatsApp → ketuk nama grup di atas.</li>
          <li>
            Pilih <b>Undang lewat tautan</b> → <b>Salin tautan</b>.
          </li>
          <li>Tempel di kolom di bawah, lalu simpan.</li>
        </ol>
        <p className="mt-3 text-xs text-[var(--muted)]">
          Kalau link grup direset di WhatsApp, tautan lama langsung mati — cukup salin yang baru dan
          simpan lagi di sini.
        </p>
      </div>

      <form onSubmit={simpan} className="panel space-y-4 p-4">
        <div className="rounded-lg border border-[var(--line)] p-3">
          <p className="font-semibold">Jam presensi (absen kehadiran)</p>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Dihitung dari jam sesi. Contoh sesi 13.00–15.00 dengan buka 60 dan tutup 120: absen
            dibuka 12.00 dan ditutup 17.00. Berlaku untuk scan mandiri peserta dan batas ngelist.
            Relawan pelatih tetap bisa mencatat di luar jam lewat &quot;Tetap catat hadir&quot;.
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              Dibuka berapa menit sebelum mulai
              <input
                type="number"
                min={0}
                max={1440}
                className="field mt-1 w-full"
                value={form.presensiBukaMenit}
                onChange={(e) => setForm({ ...form, presensiBukaMenit: Number(e.target.value) })}
              />
            </label>
            <label className="text-sm">
              Ditutup berapa menit setelah selesai
              <input
                type="number"
                min={0}
                max={2880}
                className="field mt-1 w-full"
                value={form.presensiTutupMenit}
                onChange={(e) => setForm({ ...form, presensiTutupMenit: Number(e.target.value) })}
              />
            </label>
          </div>
        </div>

        <div className="rounded-lg border border-[var(--line)] p-3">
          <p className="text-sm font-semibold">Peserta tambahan</p>
          <p className="mb-2 text-xs text-[var(--muted)]">
            Satu orang hanya bisa ngelist 1 sesi per jadwal. Mulai H-1 jam di bawah ini, sesi yang masih ada
            slot boleh diikuti juga oleh member/calon (yang sudah disetujui) walaupun sudah ngelist di sesi lain.
          </p>
          <label className="text-sm">
            Dibuka H-1 mulai pukul (WIB)
            <input
              type="time"
              className="field mt-1 w-full sm:w-40"
              value={form.tambahanJam}
              onChange={(e) => setForm({ ...form, tambahanJam: e.target.value })}
            />
          </label>
        </div>

        <div className="rounded-lg border border-[var(--line)] p-3">
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              className="mt-1"
              checked={form.daftarCalonDitutup}
              onChange={(e) => setForm({ ...form, daftarCalonDitutup: e.target.checked })}
            />
            <span>
              <span className="font-semibold">Tutup pendaftaran calon member</span>
              <span className="mt-1 block text-xs text-[var(--muted)]">
                Dicentang = formulir di beranda dan halaman daftar diganti pemberitahuan, dan
                pendaftaran baru ditolak. Hilangkan centang untuk membuka lagi. Klik Simpan
                setelah mengubah.
              </span>
            </span>
          </label>
        </div>

        <div>
          <label className="label" htmlFor="calon">
            Grup calon member
          </label>
          <input
            id="calon"
            className="field"
            placeholder="https://chat.whatsapp.com/…"
            value={form.waGroupCalon}
            onChange={(e) => setForm({ ...form, waGroupCalon: e.target.value })}
          />
          <p className="mt-1 text-xs text-[var(--muted)]">
            Ditawarkan tepat setelah seseorang selesai mendaftar sebagai calon member.
          </p>
        </div>

        <div>
          <label className="label" htmlFor="member">
            Grup member
          </label>
          <input
            id="member"
            className="field"
            placeholder="https://chat.whatsapp.com/…"
            value={form.waGroupMember}
            onChange={(e) => setForm({ ...form, waGroupMember: e.target.value })}
          />
          <p className="mt-1 text-xs text-[var(--muted)]">
            Dipakai pengurus di menu Member untuk mengirim link ini secara manual, setelah mengonfirmasi member baru yang sudah ikut latihan perdananya.
          </p>
        </div>

        <div className="border-t border-[var(--line)] pt-4">
          <p className="mb-3 font-semibold">Pesan jadwal ke grup</p>

          <div className="mb-4">
            <label className="label" htmlFor="htm">
              HTM default
            </label>
            <input
              id="htm"
              className="field"
              placeholder="10000 + Infaq Terbaik"
              value={form.htmDefault}
              onChange={(e) => setForm({ ...form, htmDefault: e.target.value })}
            />
            <p className="mt-1 text-xs text-[var(--muted)]">
              Terisi otomatis saat membuat sesi baru; tetap bisa diubah per sesi.
            </p>
          </div>

          <div className="mb-4">
            <label className="label" htmlFor="pembuka">
              Pembuka pesan
            </label>
            <textarea
              id="pembuka"
              rows={6}
              className="field font-mono text-xs"
              value={form.pesanPembuka}
              onChange={(e) => setForm({ ...form, pesanPembuka: e.target.value })}
            />
            <p className="mt-1 text-xs text-[var(--muted)]">
              Tulis <code>{"{JADWAL}"}</code> di tempat yang ingin diisi judul paket jadwal, mis.
              &quot;pekan I bulan September 2026&quot;.
            </p>
          </div>

          <div>
            <label className="label" htmlFor="catatan">
              Catatan penutup
            </label>
            <textarea
              id="catatan"
              rows={8}
              className="field font-mono text-xs"
              value={form.pesanCatatan}
              onChange={(e) => setForm({ ...form, pesanCatatan: e.target.value })}
            />
            <p className="mt-1 text-xs text-[var(--muted)]">
              Perlengkapan wajib, aturan info H-2, dan pesan lain yang selalu ikut di bawah jadwal.
            </p>
          </div>
        </div>

        {error && <p className="text-sm text-[var(--danger)]">{error}</p>}

        <div className="flex flex-wrap items-center gap-3">
          <button disabled={busy} className="btn btn-primary">
            {busy ? "Menyimpan…" : "Simpan"}
          </button>
          <span className="text-xs text-[var(--muted)]">
            Kolom yang dikosongkan = tombol gabung grup disembunyikan.
          </span>
        </div>
      </form>
    </div>
  );
}
