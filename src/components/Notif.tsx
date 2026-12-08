"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Notifikasi kecil (toast) & kotak konfirmasi bergaya aplikasi — pengganti
 * alert()/confirm() bawaan browser. Murni tampilan, tidak memakai kuota database.
 *
 *   toast("Presensi ditutup")                      // hijau
 *   toast("Gagal menyimpan", "gagal")              // merah
 *   if (!(await tanya("Hapus Siti?", { ya: "Ya, hapus", bahaya: true }))) return;
 */
type Jenis = "sukses" | "gagal" | "info";
type ItemToast = { id: number; pesan: string; jenis: Jenis };
type OpsiTanya = { judul?: string; ya?: string; tidak?: string; bahaya?: boolean };
type ItemTanya = OpsiTanya & { pesan: string; jawab: (v: boolean) => void };

let pasangToast: ((t: ItemToast) => void) | null = null;
let pasangTanya: ((t: ItemTanya) => void) | null = null;
let nomor = 0;

export function toast(pesan: string, jenis: Jenis = "sukses") {
  if (pasangToast) pasangToast({ id: ++nomor, pesan, jenis });
  else if (typeof window !== "undefined") window.alert(pesan);
}

export function tanya(pesan: string, opsi: OpsiTanya = {}): Promise<boolean> {
  return new Promise((jawab) => {
    if (pasangTanya) pasangTanya({ ...opsi, pesan, jawab });
    else jawab(typeof window !== "undefined" ? window.confirm(pesan) : false);
  });
}

const WARNA: Record<Jenis, string> = {
  sukses: "bg-emerald-600",
  gagal: "bg-[var(--danger)]",
  info: "bg-[var(--ink)]",
};
const IKON: Record<Jenis, string> = { sukses: "✓", gagal: "!", info: "i" };

/** Dipasang sekali di layout utama. */
export function NotifHost() {
  const [daftar, setDaftar] = useState<ItemToast[]>([]);
  const [dialog, setDialog] = useState<ItemTanya | null>(null);
  const tombolYa = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    pasangToast = (t) => {
      setDaftar((d) => [...d.slice(-2), t]);
      setTimeout(() => setDaftar((d) => d.filter((x) => x.id !== t.id)), t.jenis === "gagal" ? 5000 : 3000);
    };
    pasangTanya = (t) => setDialog(t);
    return () => {
      pasangToast = null;
      pasangTanya = null;
    };
  }, []);

  useEffect(() => {
    if (!dialog) return;
    tombolYa.current?.focus();
    const tutup = (e: KeyboardEvent) => {
      if (e.key === "Escape") selesai(false);
    };
    window.addEventListener("keydown", tutup);
    return () => window.removeEventListener("keydown", tutup);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dialog]);

  function selesai(v: boolean) {
    dialog?.jawab(v);
    setDialog(null);
  }

  return (
    <>
      {/* Toast: atas-tengah di HP, kanan-atas di layar lebar */}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 top-3 z-[120] flex flex-col items-center gap-2 px-3 sm:items-end sm:pr-5"
      >
        {daftar.map((t) => (
          <div
            key={t.id}
            className={`notif-masuk pointer-events-auto flex max-w-sm items-start gap-2.5 rounded-2xl px-4 py-3 text-sm font-medium text-white shadow-xl ${WARNA[t.jenis]}`}
            onClick={() => setDaftar((d) => d.filter((x) => x.id !== t.id))}
          >
            <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/25 text-xs font-bold">
              {IKON[t.jenis]}
            </span>
            <span>{t.pesan}</span>
          </div>
        ))}
      </div>

      {dialog && (
        <div
          className="fixed inset-0 z-[110] flex items-end justify-center bg-[#10314c]/45 p-4 backdrop-blur-[2px] sm:items-center"
          onClick={() => selesai(false)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            className="notif-naik w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className={`mb-3 flex h-11 w-11 items-center justify-center rounded-full text-lg font-bold ${
                dialog.bahaya ? "bg-red-100 text-[var(--danger)]" : "bg-[var(--accent-soft)] text-[var(--accent)]"
              }`}
            >
              {dialog.bahaya ? "!" : "?"}
            </div>
            <p className="mb-1 text-base font-bold text-[var(--ink)]">{dialog.judul ?? "Konfirmasi"}</p>
            <p className="text-sm text-[var(--muted)]">{dialog.pesan}</p>
            <div className="mt-5 flex gap-2">
              <button onClick={() => selesai(false)} className="btn btn-ghost flex-1">
                {dialog.tidak ?? "Batal"}
              </button>
              <button
                ref={tombolYa}
                onClick={() => selesai(true)}
                className={`btn flex-1 outline-none ${dialog.bahaya ? "bg-[var(--danger)] text-white hover:opacity-90" : "btn-primary"}`}
              >
                {dialog.ya ?? "Ya"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
