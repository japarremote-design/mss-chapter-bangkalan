"use client";

import Image from "next/image";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { toast } from "@/components/Notif";

type Sesi = {
  id: string;
  title: string;
  date: string;
  startTime?: string;
  location?: string;
  coaches: string[];
  fee?: string;
  quota: number;
  rsvpCount: number;
  open: boolean;
  full: boolean;
  lewat?: boolean;
  absen?: string;
  tambahan?: boolean;
  names: string[];
};
type Week = { id: string; label: string; open: boolean };
type Verifikasi = "menunggu" | "disetujui" | "ditunda" | "ditolak";
type Kandidat = {
  id: string;
  name: string;
  status: "calon" | "member";
  verifikasi?: Verifikasi;
  catatan?: string;
  kembar?: boolean;
};
type Saya = { id: string; name: string; verifikasi?: Verifikasi; catatan?: string; bukti?: string };

const HARI = ["Ahad", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

function tanggalIndo(iso: string) {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return `${HARI[d.getDay()]}, ${d.getDate()} ${d.toLocaleDateString("id-ID", { month: "long" })}`;
}

export default function IkutPage() {
  return (
    <Suspense fallback={<Center>Memuat…</Center>}>
      <Ikut />
    </Suspense>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center px-5 text-sm text-[var(--muted)]">
      {children}
    </main>
  );
}

function Ikut() {
  const { id: weekId } = useParams<{ id: string }>();
  const token = useSearchParams().get("k") ?? "";

  const [week, setWeek] = useState<Week | null>(null);
  const [sessions, setSessions] = useState<Sesi[]>([]);
  const [joined, setJoined] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");

  // Siapa saya — disimpan di HP supaya tidak perlu cari nama tiap buka link.
  const [me, setMe] = useState<Saya | null>(null);
  const [jamTambahan, setJamTambahan] = useState("18.00");
  // Calon "saya" yang menunggu konfirmasi 4 digit terakhir WA.
  const [konfirmasi, setKonfirmasi] = useState<Saya | null>(null);
  const [digit, setDigit] = useState("");
  const [cekDigit, setCekDigit] = useState(false);
  const [pesanDigit, setPesanDigit] = useState("");
  const [q, setQ] = useState("");
  const [kandidat, setKandidat] = useState<Kandidat[]>([]);

  const post = useCallback(
    async (payload: Record<string, unknown>) => {
      const res = await fetch("/api/public/rsvp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ weekId, token, ...payload }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Terjadi kesalahan.");
      return data;
    },
    [weekId, token]
  );

  const muatSesi = useCallback((segar = false) => {
    // segar: lewati cache edge (setelah aksi sendiri, supaya nama langsung terlihat).
    // Selama 2 menit setelah ikut/batal, buka-ulang halaman juga melewati cache,
    // supaya tidak sempat tampil data lama.
    try {
      if (Number(localStorage.getItem(`mss-segar-${weekId}`) ?? 0) > Date.now()) segar = true;
    } catch {}
    fetch(`/api/public/week/${weekId}?k=${encodeURIComponent(token)}${segar ? `&t=${Date.now()}` : ""}`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error);
        setWeek(d.week);
        setSessions(d.sessions);
        if (d.jamTambahan) setJamTambahan(d.jamTambahan);
      })
      .catch((e) => setError(e.message));
  }, [weekId, token]);

  useEffect(() => {
    muatSesi();
    try {
      const saved = localStorage.getItem("mss-me");
      if (saved) setMe(JSON.parse(saved));
    } catch {}
  }, [muatSesi]);

  // Sesi mana yang sudah diikuti orang ini
  useEffect(() => {
    if (!me) return;
    // Pilihan lama di HP (sebelum ada konfirmasi WA) → minta konfirmasi dulu.
    if (!me.bukti) {
      mintaKonfirmasi(me);
      return;
    }
    fetch(
      `/api/public/rsvp?weekId=${weekId}&memberId=${me.id}&k=${encodeURIComponent(token)}&bukti=${encodeURIComponent(me.bukti)}`
    )
      .then((r) => r.json())
      .then((d) => {
        if (d.perluKonfirmasi) {
          mintaKonfirmasi(me);
          return;
        }
        setJoined(d.joined ?? []);
        // Perbarui status verifikasi yang tersimpan di HP.
        if (d.verifikasi && d.verifikasi !== me.verifikasi) {
          const segar = { ...me, verifikasi: d.verifikasi, catatan: d.catatan ?? "" };
          setMe(segar);
          try {
            localStorage.setItem("mss-me", JSON.stringify(segar));
          } catch {}
        }
      })
      .catch(() => {});
  }, [me, weekId, token]);

  // Pencarian nama
  useEffect(() => {
    if (q.trim().length < 2) {
      setKandidat([]);
      return;
    }
    const t = setTimeout(() => {
      post({ action: "cari", q })
        .then((d) => setKandidat(d.members ?? []))
        .catch(() => {});
    }, 250);
    return () => clearTimeout(t);
  }, [q, post]);

  function mintaKonfirmasi(m: Saya) {
    setMe(null);
    setJoined([]);
    try {
      localStorage.removeItem("mss-me");
    } catch {}
    setKonfirmasi(m);
    setDigit("");
    setPesanDigit("");
    setQ("");
    setKandidat([]);
  }

  function pilih(k: Kandidat) {
    const m: Saya = { id: k.id, name: k.name };
    mintaKonfirmasi(m);
  }

  async function kirimDigit() {
    if (!konfirmasi) return;
    setCekDigit(true);
    setPesanDigit("");
    try {
      const d = await post({ action: "konfirmasi", memberId: konfirmasi.id, digit });
      const m: Saya = {
        ...konfirmasi,
        bukti: d.bukti as string,
        verifikasi: d.verifikasi as Verifikasi,
        catatan: (d.catatan as string) ?? "",
      };
      setKonfirmasi(null);
      setDigit("");
      pilihSaya(m);
    } catch (e) {
      setPesanDigit((e as Error).message);
    } finally {
      setCekDigit(false);
    }
  }

  function pilihSaya(m: Saya) {
    setMe(m);
    try {
      localStorage.setItem("mss-me", JSON.stringify(m));
    } catch {}
    setQ("");
    setKandidat([]);
  }

  const belumLolos = Boolean(me?.verifikasi && me.verifikasi !== "disetujui");

  async function toggle(s: Sesi) {
    if (!me) return;
    setBusyId(s.id);
    setError("");
    const sudah = joined.includes(s.id);
    try {
      await post({ action: sudah ? "batal" : "ikut", sessionId: s.id, memberId: me.id, bukti: me.bukti });
      setJoined((prev) => (sudah ? prev.filter((x) => x !== s.id) : [...prev, s.id]));
      toast(sudah ? "Kamu batal ikut sesi ini" : "Namamu sudah masuk daftar ✓", sudah ? "info" : "sukses");
      // Perbarui angka & daftar nama langsung di layar…
      setSessions((prev) =>
        prev.map((x) => {
          if (x.id !== s.id) return x;
          const names = sudah
            ? (() => {
                const i = x.names.lastIndexOf(me.name);
                return i >= 0 ? [...x.names.slice(0, i), ...x.names.slice(i + 1)] : x.names;
              })()
            : [...x.names, me.name];
          return { ...x, rsvpCount: x.rsvpCount + (sudah ? -1 : 1), names };
        })
      );
      // …lalu ambil data terbaru dari server (lewati cache).
      try {
        localStorage.setItem(`mss-segar-${weekId}`, String(Date.now() + 120_000));
      } catch {}
      muatSesi(true);
    } catch (err) {
      setError((err as Error).message);
      toast((err as Error).message, "gagal");
      muatSesi(true);
    } finally {
      setBusyId("");
    }
  }

  if (error && !week) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-5">
        <div className="panel p-6 text-center">
          <p className="text-3xl">⚠️</p>
          <p className="mt-3 text-sm">{error}</p>
        </div>
      </main>
    );
  }
  if (!week) return <Center>Memuat…</Center>;

  return (
    <main className="wave-top min-h-screen px-5 py-8">
      <div className="mx-auto max-w-md">
        <div className="mb-5 flex items-center gap-3">
          <Image src="/logo.png" alt="MSS" width={44} height={44} />
          <div>
            <p className="text-xs uppercase tracking-wide text-[var(--muted)]">
              Daftar ikut latihan
            </p>
            <h1 className="font-bold">{week.label}</h1>
          </div>
        </div>

        {/* Langkah 1: siapa kamu — hanya yang sudah terdata yang bisa ngelist */}
        {!me && konfirmasi ? (
          <div className="panel p-5">
            <p className="mb-1 text-sm font-semibold">Benar kamu {konfirmasi.name}?</p>
            <p className="mb-3 text-xs text-[var(--muted)]">
              Supaya tidak tertukar dengan nama yang mirip, ketik <b>4 digit terakhir</b> nomor WhatsApp
              yang kamu pakai waktu mendaftar. Cukup sekali di HP ini.
            </p>
            <input
              autoFocus
              className="field text-center text-lg tracking-[0.5em]"
              inputMode="numeric"
              maxLength={4}
              placeholder="••••"
              value={digit}
              onChange={(e) => setDigit(e.target.value.replace(/\D/g, "").slice(0, 4))}
              onKeyDown={(e) => {
                if (e.key === "Enter" && digit.length === 4) kirimDigit();
              }}
            />
            {pesanDigit && <p className="mt-2 text-sm text-[var(--danger)]">{pesanDigit}</p>}
            <button
              onClick={kirimDigit}
              disabled={digit.length !== 4 || cekDigit}
              className="btn btn-primary mt-3 w-full"
            >
              {cekDigit ? "Memeriksa…" : "Konfirmasi"}
            </button>
            <button
              onClick={() => {
                setKonfirmasi(null);
                setDigit("");
                setPesanDigit("");
              }}
              className="mt-2 w-full text-xs text-[var(--accent)]"
            >
              ← Pilih nama lain
            </button>
          </div>
        ) : !me ? (
          <div className="panel p-5">
            <p className="mb-1 text-sm font-semibold">Siapa nama kamu?</p>
            <p className="mb-3 text-xs text-[var(--muted)]">
              Ketik nama seperti yang kamu tulis waktu mendaftar.
            </p>
            <input
              autoFocus
              className="field"
              placeholder="Ketik nama, minimal 2 huruf…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <ul className="mt-2 divide-y divide-[var(--line)]">
              {kandidat.map((k) => (
                <li key={k.id}>
                  <button
                    onClick={() => pilih(k)}
                    className="flex w-full items-center gap-2 py-2.5 text-left hover:text-[var(--accent)]"
                  >
                    <span className="font-medium">{k.name}</span>
                    <span className={`badge ml-auto ${k.status === "member" ? "badge-member" : "badge-calon"}`}>
                      {k.status === "member" ? "MEMBER" : "CALON"}
                    </span>
                  </button>
                </li>
              ))}
            </ul>

            {q.trim().length >= 2 && kandidat.length === 0 && (
              <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
                <p className="font-semibold">Namamu belum ada di data MSS.</p>
                <p className="mt-1 text-xs">
                  Daftar dulu sebentar (sekitar 2 menit), lalu buka kembali link jadwal ini untuk
                  ngelist. Data ini dipakai relawan pelatih supaya tahu cara mendampingimu di kolam.
                </p>
                <a href="/daftar" target="_blank" rel="noopener noreferrer" className="btn btn-primary mt-3 w-full">
                  Daftar dulu di sini →
                </a>
                <p className="mt-2 text-xs">
                  Sudah pernah daftar tapi tidak ketemu? Coba ejaan lain, atau hubungi relawan
                  pelatih untuk dicarikan.
                </p>
              </div>
            )}

            {error && <p className="mt-3 text-sm text-[var(--danger)]">{error}</p>}
          </div>
        ) : (
          <>
            <div className="panel mb-4 flex items-center gap-2 p-3 text-sm">
              <span className="text-[var(--muted)]">Kamu:</span>
              <span className="font-semibold">{me.name}</span>
              <button
                onClick={() => {
                  setMe(null);
                  setJoined([]);
                  try {
                    localStorage.removeItem("mss-me");
                  } catch {}
                }}
                className="ml-auto text-xs text-[var(--accent)]"
              >
                Bukan saya
              </button>
            </div>

            {error && (
              <p className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {error}
              </p>
            )}

            {belumLolos ? (
              <div className="panel border-amber-300 bg-amber-50 p-5 text-sm text-amber-900">
                <p className="text-2xl">⏳</p>
                <p className="mt-2 font-bold">
                  {me.verifikasi === "menunggu"
                    ? "Pendaftaranmu sedang diverifikasi pengurus"
                    : me.verifikasi === "ditunda"
                      ? "Keikutsertaanmu ditunda sementara"
                      : "Belum bisa ikut latihan"}
                </p>
                <p className="mt-1 text-xs">
                  {me.verifikasi === "menunggu"
                    ? "Pengurus memeriksa dulu data kesehatan dan kemampuan renang tiap pendaftar demi keamanan di kolam. Setelah disetujui, buka lagi halaman ini untuk ngelist."
                    : "Silakan hubungi admin MSS untuk keterangan lebih lanjut."}
                </p>
                {me.catatan && (
                  <p className="mt-2 rounded-lg bg-white/70 p-2 text-xs">
                    Catatan pengurus: {me.catatan}
                  </p>
                )}
              </div>
            ) : (
              <>
            <p className="mb-2 text-sm text-[var(--muted)]">
              Pilih <b>satu</b> sesi yang mau kamu ikuti minggu ini:
            </p>
            {joined.length > 0 && (
              <p className="mb-3 rounded-lg bg-[var(--accent-soft)] p-2 text-xs text-[var(--ink)]">
                Kamu sudah memilih 1 sesi. Mau ganti? Tekan <b>Batal ikut</b> dulu di sesi itu, lalu pilih sesi lain.
                Mulai <b>H-1 pukul {jamTambahan}</b>, sesi yang masih ada slot boleh kamu ikuti sebagai <b>tambahan</b>.
              </p>
            )}

            <div className="space-y-3">
              {sessions.map((s) => {
                const ikut = joined.includes(s.id);
                const penuh = s.quota > 0 && s.rsvpCount >= s.quota && !ikut;
                const lewat = Boolean(s.lewat);
                // Satu orang hanya bisa ikut 1 sesi per jadwal.
                const pilihLain = joined.length > 0 && !ikut && !s.tambahan;
                const ikutTambahan = joined.length > 0 && !ikut && Boolean(s.tambahan);
                return (
                  <div key={s.id} className="panel p-4">
                    <div className="flex items-start gap-3">
                      <div className="min-w-0">
                        <p className="font-bold">{tanggalIndo(s.date)}</p>
                        <p className="text-sm font-medium">{s.startTime || "-"}</p>
                        <p className="text-sm text-[var(--muted)]">
                          Kolam {s.location || s.title}
                        </p>
                        {s.coaches.length > 0 && (
                          <p className="text-xs text-[var(--muted)]">
                            Relawan pelatih: {s.coaches.join(" + ")}
                          </p>
                        )}
                        {s.fee && <p className="text-xs text-[var(--muted)]">HTM: {s.fee}</p>}
                        <p className="mt-1 text-xs font-semibold text-[var(--accent)]">
                          {s.quota > 0
                            ? `${s.rsvpCount}/${s.quota} terisi · sisa ${Math.max(
                                0,
                                s.quota - s.rsvpCount
                              )} slot`
                            : `${s.rsvpCount} orang sudah ikut`}
                        </p>
                      </div>
                      <button
                        disabled={busyId === s.id || lewat || (penuh && !ikut) || !s.open || pilihLain || busyId !== ""}
                        onClick={() => toggle(s)}
                        className={`btn ml-auto shrink-0 px-3 py-1.5 text-xs ${
                          ikut ? "btn-ghost" : "btn-primary"
                        }`}
                      >
                        {busyId === s.id
                          ? "…"
                          : lewat
                            ? "Sudah lewat"
                            : ikut
                              ? "Batal ikut"
                              : pilihLain
                                ? "Sudah pilih sesi lain"
                                : penuh
                                  ? "Penuh"
                                  : ikutTambahan
                                    ? "Ikut (tambahan)"
                                    : "Ikut"}
                      </button>
                    </div>
                    {s.absen && !lewat && (
                      <p className="mt-3 text-center text-xs text-[var(--muted)]">
                        Absen kehadiran dibuka {s.absen}
                      </p>
                    )}
                    {lewat && (
                      <p className="mt-3 rounded-lg bg-[var(--line)] p-2 text-center text-xs text-[var(--muted)]">
                        Sesi ini sudah berlalu.
                      </p>
                    )}
                    {ikut && !lewat && (
                      <p className="mt-3 rounded-lg bg-[var(--accent-soft)] p-2 text-center text-xs font-semibold text-[var(--accent)]">
                        ✓ Namamu sudah masuk daftar
                      </p>
                    )}

                    {s.names.length > 0 && (
                      <details className="mt-3">
                        <summary className="cursor-pointer text-xs text-[var(--muted)]">
                          Lihat daftar nama ({s.names.length})
                        </summary>
                        <ol className="mt-2 list-decimal space-y-0.5 pl-5 text-xs text-[var(--muted)]">
                          {s.names.map((n, idx) => (
                            <li key={`${n}-${idx}`}>{n}</li>
                          ))}
                        </ol>
                      </details>
                    )}
                  </div>
                );
              })}
              {sessions.length === 0 && (
                <p className="panel p-6 text-center text-sm text-[var(--muted)]">
                  Belum ada sesi di jadwal ini.
                </p>
              )}
            </div>
              </>
            )}

            <div className="panel mt-5 p-4 text-xs text-[var(--muted)]">
              <p className="mb-1 font-semibold text-[var(--ink)]">Ingat ya:</p>
              <p>
                Presensi di kolam <b>hanya bisa untuk yang sudah ngelist di sini</b>. Saat latihan,
                scan QR yang ditunjukkan relawan pelatih.
              </p>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
