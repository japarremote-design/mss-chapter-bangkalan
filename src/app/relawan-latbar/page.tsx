"use client";

import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";

type Sesi = {
  id: string;
  title: string;
  date: string;
  startTime: string;
  location: string;
  coaches: string[];
  fee: string;
  quota: number;
  names: string[];
  linkQr: string;
};

const HARI = ["Ahad", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
function tanggalIndo(iso: string) {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return `${HARI[d.getDay()]}, ${d.getDate()} ${d.toLocaleDateString("id-ID", { month: "long" })}`;
}

export default function RelawanLatbarPage() {
  return (
    <Suspense fallback={<p className="p-8 text-center text-sm text-[var(--muted)]">Memuat…</p>}>
      <RelawanLatbar />
    </Suspense>
  );
}

/**
 * Satu link untuk semua relawan pelatih: jadwal latihan 2 minggu ke depan beserta
 * siapa saja yang sudah ngelist, dan tombol ke layar QR presensi tiap sesi.
 */
function RelawanLatbar() {
  const k = useSearchParams().get("k") ?? "";
  const [data, setData] = useState<{ hariIni: string; sessions: Sesi[] } | null>(null);
  const [error, setError] = useState("");
  const [memuat, setMemuat] = useState(false);
  const [saya, setSaya] = useState("");

  useEffect(() => {
    try {
      setSaya(localStorage.getItem("mss-relawan-saya") ?? "");
    } catch {}
  }, []);

  const muat = useCallback(() => {
    setMemuat(true);
    fetch(`/api/public/relawan-semua?k=${encodeURIComponent(k)}`, { cache: "no-store" })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error);
        setData(d);
        setError("");
      })
      .catch((e) => setError(e.message))
      .finally(() => setMemuat(false));
  }, [k]);

  useEffect(() => muat(), [muat]);

  function pilihSaya(nama: string) {
    setSaya(nama);
    try {
      if (nama) localStorage.setItem("mss-relawan-saya", nama);
      else localStorage.removeItem("mss-relawan-saya");
    } catch {}
  }

  const semuaRelawan = Array.from(new Set((data?.sessions ?? []).flatMap((s) => s.coaches))).sort((a, b) =>
    a.localeCompare(b)
  );
  const tampil = (data?.sessions ?? []).filter(
    (s) => !saya || s.coaches.some((c) => c.toLowerCase() === saya.toLowerCase())
  );
  const perTanggal = new Map<string, Sesi[]>();
  for (const s of tampil) perTanggal.set(s.date, [...(perTanggal.get(s.date) ?? []), s]);

  return (
    <main className="mx-auto max-w-2xl space-y-4 p-4 pb-12">
      <header className="flex items-center gap-3">
        <Image src="/logo.png" alt="MSS" width={40} height={40} />
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-wide text-[var(--muted)]">Khusus relawan pelatih</p>
          <h1 className="font-bold">Jadwal latihan &amp; daftar peserta</h1>
        </div>
        <button onClick={muat} disabled={memuat} className="btn btn-ghost ml-auto px-3 py-1 text-xs">
          {memuat ? "…" : "↻ Muat ulang"}
        </button>
      </header>

      {error && <p className="panel p-4 text-sm text-[var(--danger)]">{error}</p>}
      {!data && !error && <p className="text-center text-sm text-[var(--muted)]">Memuat…</p>}

      {data && semuaRelawan.length > 0 && (
        <div className="panel p-3">
          <p className="mb-2 text-xs text-[var(--muted)]">Tampilkan sesi:</p>
          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => pilihSaya("")}
              className={`rounded-full px-3 py-1 text-xs ${!saya ? "bg-[var(--accent)] text-white" : "bg-[var(--accent-soft)]"}`}
            >
              Semua
            </button>
            {semuaRelawan.map((r) => (
              <button
                key={r}
                onClick={() => pilihSaya(r)}
                className={`rounded-full px-3 py-1 text-xs ${
                  saya.toLowerCase() === r.toLowerCase() ? "bg-[var(--accent)] text-white" : "bg-[var(--accent-soft)]"
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>
      )}

      {data && tampil.length === 0 && (
        <p className="panel p-6 text-center text-sm text-[var(--muted)]">
          {saya ? `Belum ada sesi untuk ${saya} dalam 2 minggu ke depan.` : "Belum ada jadwal dalam 2 minggu ke depan."}
        </p>
      )}

      {[...perTanggal.entries()].map(([tgl, list]) => (
        <section key={tgl} className="space-y-2">
          <h2 className="px-1 text-sm font-bold">
            {tanggalIndo(tgl)}
            {tgl === data?.hariIni && (
              <span className="ml-2 rounded-full bg-[var(--accent)] px-2 py-0.5 text-[10px] text-white">HARI INI</span>
            )}
          </h2>
          {list.map((s) => (
            <div key={s.id} className="panel p-4">
              <div className="flex flex-wrap items-start gap-2">
                <div className="min-w-0">
                  <p className="font-semibold">
                    {s.startTime || "—"}
                    {s.location ? ` · ${s.location}` : ""}
                  </p>
                  <p className="text-xs text-[var(--muted)]">
                    Relawan: {s.coaches.join(" + ") || "—"}
                    {s.fee ? ` · ${s.fee}` : ""}
                  </p>
                </div>
                <span className="ml-auto text-sm">
                  <b>{s.names.length}</b>
                  <span className="text-[var(--muted)]">{s.quota > 0 ? `/${s.quota}` : ""} ikut</span>
                </span>
              </div>
              {s.names.length === 0 ? (
                <p className="mt-3 text-xs text-[var(--muted)]">Belum ada yang ngelist.</p>
              ) : (
                <ol className="mt-3 list-decimal space-y-0.5 pl-6 text-sm">
                  {s.names.map((n, i) => (
                    <li key={`${n}-${i}`}>{n}</li>
                  ))}
                </ol>
              )}
              <a href={s.linkQr} className="btn btn-primary mt-3 w-full text-sm">
                Buka layar QR presensi
              </a>
            </div>
          ))}
        </section>
      ))}

      <p className="text-center text-xs text-[var(--muted)]">
        Link ini khusus relawan pelatih. Jangan dibagikan ke peserta.
      </p>
    </main>
  );
}
