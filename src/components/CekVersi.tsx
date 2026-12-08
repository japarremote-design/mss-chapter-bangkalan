"use client";

import { useEffect, useState } from "react";

const VERSI_INI = process.env.APP_VERSI ?? "";
const JEDA_MS = 5 * 60_000;

/** Ada isian yang sedang diketik? Jangan muat ulang otomatis supaya tidak hilang. */
function sedangMengisi() {
  const el = document.activeElement;
  if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT")) return true;
  return Array.from(document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input, textarea")).some(
    (x) => x.type !== "hidden" && x.type !== "checkbox" && x.type !== "radio" && x.value.trim() !== ""
  );
}

/**
 * Menyamakan versi aplikasi di HP dengan versi di server.
 * Saat ada deploy baru: kalau halaman baru dibuka lagi (kembali dari aplikasi lain)
 * dan tidak sedang mengisi formulir → muat ulang otomatis; selain itu muncul
 * tombol "Muat ulang". Pengecekan tidak memakai kuota database.
 */
export function CekVersi() {
  const [adaBaru, setAdaBaru] = useState(false);

  useEffect(() => {
    if (!VERSI_INI) return;
    let terakhir = 0;

    async function cek(bolehOtomatis: boolean) {
      if (Date.now() - terakhir < 30_000) return;
      terakhir = Date.now();
      try {
        const r = await fetch(`/api/versi?t=${Date.now()}`, { cache: "no-store" });
        const d = await r.json();
        if (!d.versi || d.versi === VERSI_INI) return;
        if (bolehOtomatis && !sedangMengisi()) window.location.reload();
        else setAdaBaru(true);
      } catch {
        // offline / gagal: coba lagi nanti
      }
    }

    const saatTerlihat = () => {
      if (document.visibilityState === "visible") cek(true);
    };
    document.addEventListener("visibilitychange", saatTerlihat);
    const t = setInterval(() => {
      if (document.visibilityState === "visible") cek(false);
    }, JEDA_MS);
    cek(true);
    return () => {
      document.removeEventListener("visibilitychange", saatTerlihat);
      clearInterval(t);
    };
  }, []);

  if (!adaBaru) return null;
  return (
    <div className="notif-naik fixed inset-x-3 bottom-3 z-[115] mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-[var(--ink)] px-4 py-3 text-sm text-white shadow-2xl">
      <span className="flex-1">Ada versi baru aplikasi.</span>
      <button
        onClick={() => window.location.reload()}
        className="rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-[var(--ink)]"
      >
        Muat ulang
      </button>
    </div>
  );
}
