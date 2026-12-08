// Tes otomatis untuk perbaikan audit keamanan. Jalankan: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { selCsv, barisCsv } from "../src/lib/csv";
import { nomorWa, waLink } from "../src/lib/config";
import {
  bacaJson,
  batasiIp,
  cekPanjang,
  kenaJebakan,
  masihDiblokir,
  tambahSalah,
  MAKS_SALAH,
  JEDA_SALAH_MS,
} from "../src/lib/validasi";
import { tambahanTerbuka } from "../src/lib/waktu";

const req = (body: string, ip = "1.2.3.4") =>
  new Request("http://x/api", { method: "POST", body, headers: { "x-real-ip": ip } });

async function status(p: Promise<unknown>): Promise<number | "ok"> {
  try {
    await p;
    return "ok";
  } catch (e) {
    return (e as { status?: number }).status ?? 0;
  }
}

test("CSV: rumus Excel dinetralkan", () => {
  assert.equal(selCsv("=HYPERLINK(\"http://jahat\")"), `"'=HYPERLINK(""http://jahat"")"`);
  assert.equal(selCsv("+628123"), `"'+628123"`);
  assert.equal(selCsv("-1"), `"'-1"`);
  assert.equal(selCsv("@SUM(A1)"), `"'@SUM(A1)"`);
  assert.equal(selCsv("Siti Aisyah"), `"Siti Aisyah"`);
  assert.equal(barisCsv([["a", 'b"c']]), `"a","b""c"`);
});

test("Nomor WA dirapikan ke format wa.me", () => {
  assert.equal(nomorWa("0812-3456-7890"), "6281234567890");
  assert.equal(nomorWa("+62 812 3456 7890"), "6281234567890");
  assert.equal(nomorWa("812345678901"), "62812345678901");
  assert.equal(nomorWa("6208123456789"), "628123456789");
  assert.equal(nomorWa("0812 3456 7890 / 0857 1111 2222"), "6281234567890");
  assert.equal(nomorWa("123"), "");
  assert.match(waLink("0812-3456-7890", "hai"), /^https:\/\/wa\.me\/6281234567890\?text=hai$/);
});

test("Body JSON rusak → 400, terlalu besar → 413", async () => {
  assert.equal(await status(bacaJson(req("{rusak"))), 400);
  assert.equal(await status(bacaJson(req("[1,2]"))), 400);
  assert.equal(await status(bacaJson(req("x".repeat(30_000)))), 413);
  assert.equal(await status(bacaJson(req(JSON.stringify({ name: "Siti" })))), "ok");
});

test("Isian kepanjangan ditolak (nama, nomor, teks umum, bersarang)", () => {
  assert.throws(() => cekPanjang({ name: "a".repeat(81) }), { status: 400 });
  assert.throws(() => cekPanjang({ phone: "1".repeat(26) }), { status: 400 });
  assert.throws(() => cekPanjang({ healthNotes: "a".repeat(1001) }), { status: 400 });
  assert.throws(() => cekPanjang({ tft: { catatan: "a".repeat(1001) } }), { status: 400 });
  assert.doesNotThrow(() => cekPanjang({ name: "Siti Aisyah", healthNotes: "Asma ringan" }));
});

test("Jebakan bot: kiriman berisi field tersembunyi dikenali", () => {
  assert.equal(kenaJebakan({ situs_web: "http://spam" }), true);
  assert.equal(kenaJebakan({ situs_web: "" }), false);
  assert.equal(kenaJebakan({}), false);
});

test("Batas kiriman per perangkat", () => {
  const r = req("{}", "9.9.9.9");
  for (let i = 0; i < 3; i++) batasiIp(r, "uji", 3, 60_000, 1000 + i);
  assert.throws(() => batasiIp(r, "uji", 3, 60_000, 1005), { status: 429 });
  // perangkat lain tidak ikut terkunci
  assert.doesNotThrow(() => batasiIp(req("{}", "8.8.8.8"), "uji", 3, 60_000, 1005));
  // setelah jendela lewat, boleh lagi
  assert.doesNotThrow(() => batasiIp(r, "uji", 3, 60_000, 1000 + 61_000));
});

test("Batas salah ketik 4 digit: terkunci setelah 5x, lepas setelah 15 menit", () => {
  let c = null as ReturnType<typeof tambahSalah> | null;
  const t0 = 1_000_000;
  for (let i = 0; i < MAKS_SALAH; i++) c = tambahSalah(c, t0 + i);
  assert.equal(masihDiblokir(c, t0 + 10), true);
  assert.equal(masihDiblokir(c, t0 + MAKS_SALAH + JEDA_SALAH_MS), false);
  // salah lagi setelah jeda → hitungan mulai dari 1
  assert.equal(tambahSalah(c, t0 + MAKS_SALAH + JEDA_SALAH_MS).n, 1);
});

test("Peserta tambahan dibuka H-1 pukul 18.00 WIB", () => {
  const t = (iso: string) => Date.parse(iso);
  assert.equal(tambahanTerbuka("2026-12-12", "18:00", t("2026-12-11T10:59:00Z")), false);
  assert.equal(tambahanTerbuka("2026-12-12", "18:00", t("2026-12-11T11:00:00Z")), true);
});
