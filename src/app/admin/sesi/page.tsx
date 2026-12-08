"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AdminShell } from "@/components/AdminShell";
import { useAdmin } from "@/components/useAdmin";
import { useGrupWa } from "@/components/useGrupWa";
import type { AttendanceRecord, Pelatih, RsvpEntry, TrainingSession, Week } from "@/lib/types";
import { tanya, toast } from "@/components/Notif";

export default function SesiPage() {
  return (
    <AdminShell>
      <Sesi />
    </AdminShell>
  );
}

type WeekFull = Week & { token: string; sessions: TrainingSession[] };
type Baris = {
  title: string;
  date: string;
  startTime: string;
  location: string;
  quota: string;
  coach: string;
  fee: string;
};

const HARI = ["Ahad", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

function iso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

const BULAN = [
  "Januari","Februari","Maret","April","Mei","Juni",
  "Juli","Agustus","September","Oktober","November","Desember",
];

/** "Jumat, 4 September 2026" — seperti di pesan grup. */
function tanggalPanjang(s: string) {
  const d = new Date(`${s}T00:00:00`);
  if (Number.isNaN(d.getTime())) return s;
  return `${HARI[d.getDay()]}, ${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`;
}

function tanggalIndo(s: string) {
  const d = new Date(`${s}T00:00:00`);
  if (Number.isNaN(d.getTime())) return s;
  return `${HARI[d.getDay()]}, ${d.getDate()}/${d.getMonth() + 1}`;
}

/** Baris kosong default: dua sesi di akhir pekan terdekat. */
function barisAwal(): Baris[] {
  const now = new Date();
  const sabtu = new Date(now);
  sabtu.setDate(now.getDate() + ((6 - now.getDay() + 7) % 7 || 7));
  const ahad = new Date(sabtu);
  ahad.setDate(sabtu.getDate() + 1);
  return [
    {
      title: "Latihan Rutin",
      date: iso(sabtu),
      startTime: "07.00 - 09.00",
      location: "",
      quota: "",
      coach: "",
      fee: "",
    },
    {
      title: "Latihan Rutin",
      date: iso(ahad),
      startTime: "07.00 - 09.00",
      location: "",
      quota: "",
      coach: "",
      fee: "",
    },
  ];
}

function Sesi() {
  const { user, api } = useAdmin();
  const [weeks, setWeeks] = useState<WeekFull[]>([]);
  const [adaLagi, setAdaLagi] = useState(false);
  const [memuatLagi, setMemuatLagi] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [label, setLabel] = useState("");
  const [rows, setRows] = useState<Baris[]>(barisAwal);
  const [origin, setOrigin] = useState("");
  const [copied, setCopied] = useState("");
  const [info, setInfo] = useState("");
  const [buka, setBuka] = useState("");
  // Data relawan pelatih untuk dipilih di form jadwal.
  const [relawan, setRelawan] = useState<string[]>([]);
  useEffect(() => {
    if (!user) return;
    api<{ pelatih: Pelatih[] }>("/api/admin/pelatih")
      .then((d) =>
        setRelawan(
          Array.from(new Set(d.pelatih.map((p) => (p.nickname || p.name).trim()).filter(Boolean))).sort((a, b) =>
            a.localeCompare(b)
          )
        )
      )
      .catch(() => {});
  }, [user, api]);
  // Paket jadwal yang terbuka. null = belum diatur → hanya jadwal teratas (terbaru) yang terbuka.
  const [mingguBuka, setMingguBuka] = useState<Set<string> | null>(null);
  const terbuka = (id: string) => (mingguBuka ? mingguBuka.has(id) : weeks[0]?.id === id);
  function toggleMinggu(id: string) {
    const kini = new Set(mingguBuka ?? (weeks[0] ? [weeks[0].id] : []));
    if (kini.has(id)) kini.delete(id);
    else kini.add(id);
    setMingguBuka(kini);
  }
  const grup = useGrupWa();
  // Link grup member tidak dibuka ke publik, jadi admin mengambilnya dari pengaturan admin.
  const [grupMember, setGrupMember] = useState("");
  useEffect(() => {
    if (!user) return;
    api<{ settings: { waGroupMember: string } }>("/api/admin/pengaturan")
      .then((d) => setGrupMember(d.settings.waGroupMember))
      .catch(() => {});
  }, [user, api]);

  useEffect(() => setOrigin(window.location.origin), []);

  // Link relawan pelatih untuk SEMUA jadwal (cukup dibagikan sekali ke grup relawan).
  const [tokenRelawan, setTokenRelawan] = useState("");
  useEffect(() => {
    if (!user) return;
    api<{ token: string }>("/api/admin/relawan-link")
      .then((d) => setTokenRelawan(d.token))
      .catch(() => {});
  }, [user, api]);
  const linkRelawanSemua = tokenRelawan ? `${origin}/relawan-latbar?k=${tokenRelawan}` : "";

  async function gantiLinkRelawan() {
    if (
      !(await tanya("Link lama langsung tidak bisa dibuka lagi. Link baru perlu dibagikan ulang ke grup relawan.", {
        judul: "Ganti link relawan?",
        ya: "Ya, ganti",
        bahaya: true,
      }))
    )
      return;
    try {
      const d = await api<{ token: string }>("/api/admin/relawan-link", { method: "POST" });
      setTokenRelawan(d.token);
      toast("Link relawan diganti");
    } catch (e) {
      toast((e as Error).message, "gagal");
    }
  }

  // HTM default dari Pengaturan diisikan ke baris yang masih kosong.
  useEffect(() => {
    if (!grup.htmDefault) return;
    setRows((prev) => prev.map((r) => (r.fee ? r : { ...r, fee: grup.htmDefault })));
  }, [grup.htmDefault]);

  useEffect(() => {
    if (!user) return;
    api<{ weeks: WeekFull[]; adaLagi: boolean }>("/api/admin/weeks")
      .then((d) => {
        setWeeks(d.weeks);
        setAdaLagi(d.adaLagi);
      })
      .catch((e) => setError(e.message));
  }, [user, api]);

  async function buat(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const hasil = await api<{ digabung?: string[] }>("/api/admin/weeks", {
        method: "POST",
        body: JSON.stringify({
          label,
          sessions: rows.map((r) => ({ ...r, quota: r.quota ? Number(r.quota) : 0 })),
        }),
      });
      setInfo(
        hasil.digabung && hasil.digabung.length > 0
          ? `Slot yang sama persis digabung jadi satu latihan: ${hasil.digabung.join(", ")}. Nama relawan pelatih ditambahkan ke sesi yang sudah ada.`
          : ""
      );
      const d = await api<{ weeks: WeekFull[]; adaLagi: boolean }>("/api/admin/weeks");
      setWeeks(d.weeks);
      setAdaLagi(d.adaLagi);
      setRows(barisAwal());
      setLabel("");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function linkIkut(w: WeekFull) {
    return `${origin}/ikut/${w.id}?k=${w.token}`;
  }

  /** Pesan jadwal dengan gaya yang biasa dipakai di grup. */
  function teksPesan(w: WeekFull) {
    const blok = w.sessions
      .map((s) => {
        return [
          `Relawan Pelatih: ${s.coaches.join(" + ") || "-"}`,
          `Hari/Tanggal : ${tanggalPanjang(s.date)}`,
          `Jam      : *${s.startTime || "-"}*`,
          `Tempat : Kolam *${s.location || "-"}*`,
          s.fee ? `HTM     : ${s.fee}` : null,
          s.quota > 0 ? `Kuota   : ${s.quota} orang` : null,
        ]
          .filter(Boolean)
          .join("\n");
      })
      .join("\n\n\n");

    const pembuka = (grup.pesanPembuka || "").replace("{JADWAL}", w.label);

    return [
      pembuka,
      "",
      blok,
      "",
      "Isi list lewat link ini ya bunda (tidak perlu ketik nama di grup):",
      linkIkut(w),
      "",
      grup.pesanCatatan,
    ]
      .filter((x) => x !== null && x !== undefined)
      .join("\n");
  }

  function pesanWa(w: WeekFull) {
    return encodeURIComponent(teksPesan(w));
  }

  async function salin(w: WeekFull) {
    try {
      await navigator.clipboard.writeText(linkIkut(w));
      setCopied(w.id);
      setTimeout(() => setCopied(""), 2000);
    } catch {}
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-bold">Jadwal Mingguan &amp; Sesi Latihan</h1>
        <p className="text-xs text-[var(--muted)]">
          Tiap Senin: buat jadwal seminggu di bawah, lalu share linknya ke grup WhatsApp.
        </p>
      </div>

      {linkRelawanSemua && (
        <div className="panel space-y-2 p-4">
          <div>
            <h2 className="font-bold">Link relawan pelatih (semua jadwal)</h2>
            <p className="text-xs text-[var(--muted)]">
              Cukup dibagikan sekali ke grup relawan. Isinya jadwal 2 minggu ke depan, siapa saja yang sudah
              ngelist, dan tombol layar QR tiap sesi.
            </p>
          </div>
          <p className="break-all rounded-lg bg-[var(--accent-soft)] p-2 font-mono text-xs">{linkRelawanSemua}</p>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => {
                navigator.clipboard?.writeText(linkRelawanSemua);
                toast("Link relawan disalin");
              }}
              className="btn btn-ghost px-3 py-1 text-xs"
            >
              Salin link
            </button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(
                `Link khusus relawan pelatih MSS Bangkalan — jadwal latihan & daftar peserta yang sudah ngelist:\n${linkRelawanSemua}\n\nMohon tidak dibagikan ke peserta.`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary px-3 py-1 text-xs"
            >
              Share ke WhatsApp
            </a>
            <a href={linkRelawanSemua} target="_blank" rel="noopener noreferrer" className="btn btn-ghost px-3 py-1 text-xs">
              Buka
            </a>
            <button onClick={gantiLinkRelawan} className="btn btn-ghost ml-auto px-3 py-1 text-xs text-[var(--danger)]">
              Ganti link
            </button>
          </div>
        </div>
      )}

      <form onSubmit={buat} className="panel space-y-3 p-4">
        <div>
          <label className="label">Judul paket jadwal (opsional)</label>
          <input
            className="field"
            placeholder="mis. Jadwal Latihan Pekan Ini"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
        </div>

        <div className="space-y-2">
          {rows.map((r, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-12">
              <input
                type="date"
                required
                className="field sm:col-span-2"
                value={r.date}
                onChange={(e) =>
                  setRows(rows.map((x, j) => (i === j ? { ...x, date: e.target.value } : x)))
                }
              />
              <input
                className="field sm:col-span-2"
                placeholder="Jam"
                value={r.startTime}
                onChange={(e) =>
                  setRows(rows.map((x, j) => (i === j ? { ...x, startTime: e.target.value } : x)))
                }
              />
              <input
                className="field sm:col-span-2"
                placeholder="Kolam"
                value={r.location}
                onChange={(e) =>
                  setRows(rows.map((x, j) => (i === j ? { ...x, location: e.target.value } : x)))
                }
              />
              <PilihRelawan
                className="sm:col-span-2"
                daftar={relawan}
                value={r.coach}
                onChange={(v) => setRows((prev) => prev.map((x, j) => (i === j ? { ...x, coach: v } : x)))}
              />
              <input
                className="field sm:col-span-2"
                placeholder="HTM"
                value={r.fee}
                onChange={(e) =>
                  setRows(rows.map((x, j) => (i === j ? { ...x, fee: e.target.value } : x)))
                }
              />
              <input
                className="field sm:col-span-1"
                placeholder="Kuota"
                inputMode="numeric"
                value={r.quota}
                onChange={(e) =>
                  setRows(rows.map((x, j) => (i === j ? { ...x, quota: e.target.value } : x)))
                }
              />
              <button
                type="button"
                onClick={() => setRows(rows.filter((_, j) => j !== i))}
                className="btn btn-ghost px-2 py-1 text-xs sm:col-span-1"
                disabled={rows.length === 1}
              >
                Hapus
              </button>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              setRows([
                ...rows,
                {
                  title: "Latihan Rutin",
                  date: "",
                  startTime: "",
                  location: "",
                  quota: "",
                  coach: "",
                  fee: grup.htmDefault,
                },
              ])
            }
            className="btn btn-ghost"
          >
            + Tambah sesi
          </button>
          <button disabled={busy} className="btn btn-primary ml-auto">
            {busy ? "Menyimpan…" : "Buat jadwal & dapatkan link"}
          </button>
        </div>
        <p className="text-xs text-[var(--muted)]">
          Kuota dikosongkan = tanpa batas peserta. Kalau tanggal, jam, dan kolamnya sama persis
          dengan sesi yang sudah ada, sistem menganggapnya satu latihan dan hanya menambahkan nama
          relawan pelatihnya.
        </p>
      </form>

      {error && <p className="text-sm text-[var(--danger)]">{error}</p>}
      {info && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800">
          {info}
        </p>
      )}

      <div className="space-y-4">
        {weeks.map((w) => (
          <div key={w.id} className="panel p-4">
            <div className={`flex flex-wrap items-center gap-2 ${terbuka(w.id) ? "mb-3" : ""}`}>
              <button
                onClick={() => toggleMinggu(w.id)}
                className="flex items-baseline gap-2 text-left hover:text-[var(--accent)]"
              >
                <h2 className="font-bold">
                  {terbuka(w.id) ? "▾ " : "▸ "}
                  {w.label}
                </h2>
                <span className="text-xs text-[var(--muted)]">{w.sessions.length} sesi</span>
              </button>
              <div className="ml-auto flex gap-2">
                <button onClick={() => salin(w)} className="btn btn-ghost px-3 py-1 text-xs">
                  {copied === w.id ? "Tersalin ✓" : "Salin link"}
                </button>
                <button
                  onClick={() => {
                    navigator.clipboard?.writeText(teksPesan(w));
                    setCopied(`teks-${w.id}`);
                    setTimeout(() => setCopied(""), 2000);
                  }}
                  className="btn btn-ghost px-3 py-1 text-xs"
                >
                  {copied === `teks-${w.id}` ? "Tersalin ✓" : "Salin teks pesan"}
                </button>
                <a
                  href={`https://wa.me/?text=${pesanWa(w)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-primary px-3 py-1 text-xs"
                >
                  Share ke WhatsApp
                </a>
              </div>
            </div>

            {terbuka(w.id) && (
            <>
            <p className="mb-2 break-all rounded-lg bg-[var(--accent-soft)] p-2 font-mono text-xs">
              {linkIkut(w)}
            </p>
            <p className="mb-3 flex flex-wrap items-center gap-2 text-xs text-[var(--muted)]">
              Share link ini ke dua grup — calon member &amp; member.
              {grup.calon && (
                <a
                  href={grup.calon}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[var(--accent)]"
                >
                  Buka grup calon
                </a>
              )}
              {grupMember && (
                <a
                  href={grupMember}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[var(--accent)]"
                >
                  Buka grup member
                </a>
              )}
            </p>

            <ul className="divide-y divide-[var(--line)]">
              {w.sessions.map((s) => (
                <li key={s.id} className="py-2.5">
                  <div className="flex flex-wrap items-center gap-3">
                  <div className="min-w-0">
                    <button
                      onClick={() => setBuka(buka === s.id ? "" : s.id)}
                      className="text-left font-medium hover:text-[var(--accent)]"
                    >
                      {buka === s.id ? "▾ " : "▸ "}
                      {tanggalIndo(s.date)}
                      {s.startTime ? ` · ${s.startTime}` : ""}
                    </button>
                    <p className="text-xs text-[var(--muted)]">
                      {s.location || s.title}
                      {s.coaches.length > 0 ? ` · ${s.coaches.join(" + ")}` : ""}
                      {s.fee ? ` · ${s.fee}` : ""}
                    </p>
                  </div>
                  <span className="ml-auto text-sm">
                    <b>{s.rsvpCount}</b>
                    <span className="text-[var(--muted)]"> ikut</span>
                    {s.quota > 0 && <span className="text-[var(--muted)]">/{s.quota}</span>}
                    <span className="text-[var(--muted)]"> · {s.attendeeCount} hadir</span>
                  </span>
                  <Link href={`/admin/sesi/${s.id}`} className="btn btn-primary px-3 py-1 text-xs">
                    Layar QR
                  </Link>
                  </div>
                  {buka === s.id && <SesiRinci s={s} api={api} />}
                </li>
              ))}
            </ul>
            </>
            )}
          </div>
        ))}
        {adaLagi && (
          <button
            disabled={memuatLagi}
            onClick={async () => {
              const akhir = weeks[weeks.length - 1];
              if (!akhir) return;
              setMemuatLagi(true);
              try {
                const d = await api<{ weeks: WeekFull[]; adaLagi: boolean }>(
                  `/api/admin/weeks?setelah=${encodeURIComponent(akhir.id)}`
                );
                setWeeks((prev) => [...prev, ...d.weeks.filter((w) => !prev.some((p) => p.id === w.id))]);
                setAdaLagi(d.adaLagi);
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setMemuatLagi(false);
              }
            }}
            className="btn btn-ghost w-full"
          >
            {memuatLagi ? "Memuat…" : "Tampilkan jadwal yang lebih lama"}
          </button>
        )}
        {weeks.length === 0 && (
          <p className="panel p-6 text-center text-sm text-[var(--muted)]">
            Belum ada jadwal mingguan.
          </p>
        )}
      </div>
    </div>
  );
}

type ApiFn = ReturnType<typeof useAdmin>["api"];

/** Rincian satu sesi yang muncul saat tanggalnya diklik (daftar ngelist & hadir). */
function SesiRinci({ s, api }: { s: TrainingSession; api: ApiFn }) {
  const [data, setData] = useState<{ rsvp: RsvpEntry[]; attendance: AttendanceRecord[] } | null>(null);
  const [error, setError] = useState("");

  const muat = useCallback(() => {
    api<{ rsvp: RsvpEntry[]; attendance: AttendanceRecord[] }>(`/api/admin/sessions/${s.id}`)
      .then((d) => setData({ rsvp: d.rsvp, attendance: d.attendance }))
      .catch((e) => setError(e.message));
  }, [s.id, api]);

  useEffect(() => muat(), [muat]);

  async function batalkan(r: RsvpEntry) {
    if (
      !(await tanya(`${r.name} dikeluarkan dari daftar ngelist sesi ini, dan slotnya bisa dipakai orang lain.`, {
        judul: "Batalkan nama?",
        ya: "Ya, batalkan",
        bahaya: true,
      }))
    )
      return;
    setError("");
    try {
      await api(`/api/admin/sessions/${s.id}/rsvp`, {
        method: "DELETE",
        body: JSON.stringify({ memberId: r.memberId }),
      });
      muat();
      toast(`${r.name} dibatalkan dari daftar`);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const hadirIds = new Set((data?.attendance ?? []).map((a) => a.memberId));
  const rsvpIds = new Set((data?.rsvp ?? []).map((r) => r.memberId));
  const tanpaList = (data?.attendance ?? []).filter((a) => !rsvpIds.has(a.memberId));

  return (
    <div className="mt-2 rounded-xl bg-[var(--accent-soft)]/40 p-3 text-sm">
      <dl className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
        <RinciBaris label="Kegiatan" value={s.title} />
        <RinciBaris label="Kolam" value={s.location} />
        <RinciBaris label="Relawan pelatih" value={s.coaches.join(" + ")} />
        <RinciBaris label="HTM" value={s.fee} />
        <RinciBaris
          label="Kuota"
          value={s.quota > 0 ? `${data ? data.rsvp.length : s.rsvpCount}/${s.quota} terisi` : "Tanpa batas"}
        />
        <RinciBaris label="Presensi" value={s.open ? "Dibuka" : "Ditutup"} />
      </dl>

      {error && <p className="mt-2 text-xs text-[var(--danger)]">{error}</p>}
      {!data && !error && <p className="mt-3 text-xs text-[var(--muted)]">Memuat daftar peserta…</p>}

      {data && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <p className="mb-1 text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
              Ngelist ({data.rsvp.length})
            </p>
            {data.rsvp.length === 0 ? (
              <p className="text-xs text-[var(--muted)]">Belum ada yang ngelist.</p>
            ) : (
              <ol className="list-decimal space-y-0.5 pl-5">
                {data.rsvp.map((r) => (
                  <li key={r.memberId}>
                    {r.name}{" "}
                    <span className={`badge ${r.status === "member" ? "badge-member" : "badge-calon"}`}>
                      {r.status === "member" ? "MEMBER" : "CALON"}
                    </span>
                    {hadirIds.has(r.memberId) ? (
                      <span className="ml-1 text-xs text-green-700">✓ hadir</span>
                    ) : (
                      <button
                        onClick={() => batalkan(r)}
                        title="Batalkan dari daftar ngelist (mis. salah pilih nama)"
                        className="ml-1 text-xs text-[var(--muted)] hover:text-[var(--danger)]"
                      >
                        ✕ batalkan
                      </button>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </div>
          <div>
            <p className="mb-1 text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
              Hadir tanpa ngelist ({tanpaList.length})
            </p>
            {tanpaList.length === 0 ? (
              <p className="text-xs text-[var(--muted)]">—</p>
            ) : (
              <ul className="space-y-0.5">
                {tanpaList.map((a) => (
                  <li key={a.memberId}>
                    {a.name}
                    {a.peran === "pelatih" && <span className="ml-1 text-xs text-[var(--muted)]">(relawan pelatih)</span>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function RinciBaris({ label, value }: { label: string; value?: string }) {
  return (
    <div className="flex gap-2">
      <dt className="w-32 shrink-0 text-xs text-[var(--muted)]">{label}</dt>
      <dd className="text-sm">{value?.trim() || "—"}</dd>
    </div>
  );
}

/**
 * Pilih relawan pelatih dari data Relawan (bisa lebih dari satu).
 * Disimpan sebagai teks "Andri + Maria" seperti sebelumnya.
 */
function PilihRelawan({
  daftar,
  value,
  onChange,
  className = "",
}: {
  daftar: string[];
  value: string;
  onChange: (v: string) => void;
  className?: string;
}) {
  const [ketik, setKetik] = useState("");
  const [fokus, setFokus] = useState(false);
  const terpilih = value
    .split(/\s*\+\s*/)
    .map((x) => x.trim())
    .filter(Boolean);
  const sama = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

  function tambah(nama: string) {
    const n = nama.trim();
    if (!n || terpilih.some((t) => sama(t, n))) return;
    onChange([...terpilih, n].join(" + "));
    setKetik("");
  }
  function buang(nama: string) {
    onChange(terpilih.filter((t) => t !== nama).join(" + "));
  }

  const needle = ketik.trim().toLowerCase();
  const saran = daftar
    .filter((d) => !terpilih.some((t) => sama(t, d)))
    .filter((d) => !needle || d.toLowerCase().includes(needle))
    .slice(0, 8);

  return (
    <div className={`relative ${className}`}>
      <div className="field flex min-h-[2.5rem] flex-wrap items-center gap-1 py-1">
        {terpilih.map((t) => (
          <span key={t} className="flex items-center gap-1 rounded-full bg-[var(--accent-soft)] py-0.5 pl-2 pr-1 text-xs">
            {t}
            <button
              type="button"
              onClick={() => buang(t)}
              className="flex h-4 w-4 items-center justify-center rounded-full hover:bg-red-100 hover:text-[var(--danger)]"
              title="Hapus"
            >
              ✕
            </button>
          </span>
        ))}
        <input
          className="min-w-[5rem] flex-1 bg-transparent text-sm outline-none"
          placeholder={terpilih.length ? "+ relawan" : "Relawan pelatih"}
          value={ketik}
          onChange={(e) => setKetik(e.target.value)}
          onFocus={() => setFokus(true)}
          onBlur={() => setTimeout(() => setFokus(false), 150)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              tambah(saran[0] ?? ketik);
            } else if (e.key === "Backspace" && !ketik && terpilih.length) {
              buang(terpilih[terpilih.length - 1]);
            }
          }}
        />
      </div>
      {fokus && (saran.length > 0 || needle) && (
        <ul className="absolute left-0 right-0 z-20 mt-1 max-h-60 overflow-auto rounded-xl border border-[var(--line)] bg-white py-1 text-sm shadow-lg">
          {saran.map((d) => (
            <li key={d}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => tambah(d)}
                className="w-full px-3 py-1.5 text-left hover:bg-[var(--accent-soft)]"
              >
                {d}
              </button>
            </li>
          ))}
          {needle && !daftar.some((d) => sama(d, ketik.trim())) && (
            <li>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => tambah(ketik)}
                className="w-full px-3 py-1.5 text-left text-xs text-[var(--muted)] hover:bg-[var(--accent-soft)]"
              >
                + Tambah &quot;{ketik.trim()}&quot; (belum ada di data Relawan)
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
