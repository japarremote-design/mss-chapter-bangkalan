const B = process.env.BASE ?? "http://localhost:3323";
const E = "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1";
async function akun(email) {
  const r = await fetch(`${E}/accounts:signUp?key=fake`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password: "sandi-tes-123", returnSecureToken: true }) });
  const d = await r.json();
  if (d.idToken) return d.idToken;
  const r2 = await fetch(`${E}/accounts:signInWithPassword?key=fake`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password: "sandi-tes-123", returnSecureToken: true }) });
  return (await r2.json()).idToken;
}
const hasil = [];
async function uji(nama, harap, fn) {
  try {
    const r = await fn();
    const teks = await r.text();
    const ok = Array.isArray(harap) ? harap.includes(r.status) : r.status === harap;
    hasil.push({ ok, nama, status: r.status, info: teks.slice(0, 90).replace(/\s+/g, " ") });
  } catch (e) { hasil.push({ ok: false, nama, status: "ERR", info: String(e).slice(0, 90) }); }
}
const tokenBukan = await akun("bukan@tes.local");
const tokenPalsu = "eyJhbGciOiJub25lIn0.eyJlbWFpbCI6ImFkbWluQHRlcy5sb2NhbCJ9.";
const adminGet = ["/api/admin/members","/api/admin/cadangan","/api/admin/pengaturan","/api/admin/ringkasan","/api/admin/weeks","/api/admin/sessions","/api/admin/pelatih","/api/admin/jadwal","/api/admin/pusat","/api/admin/sessions/X","/api/admin/members/X/pusat-link"];
for (const p of adminGet) {
  await uji(`Tanpa login GET ${p}`, 401, () => fetch(B + p));
  await uji(`Token palsu GET ${p}`, 401, () => fetch(B + p, { headers: { authorization: `Bearer ${tokenPalsu}` } }));
  await uji(`Bukan admin GET ${p}`, 403, () => fetch(B + p, { headers: { authorization: `Bearer ${tokenBukan}` } }));
}
const adminWrite = [["POST","/api/admin/members"],["PATCH","/api/admin/members/X"],["DELETE","/api/admin/members/X"],["PATCH","/api/admin/members/X/verifikasi"],["POST","/api/admin/members/import"],["POST","/api/admin/pengaturan"],["DELETE","/api/admin/sessions/X/rsvp"],["POST","/api/admin/sessions/X/scan"],["POST","/api/admin/weeks"],["DELETE","/api/admin/pusat"],["POST","/api/admin/members/tandai-lapor"]];
for (const [m,p] of adminWrite) {
  await uji(`Tanpa login ${m} ${p}`, 401, () => fetch(B + p, { method: m, body: "{}", headers: { "content-type": "application/json" } }));
  await uji(`Bukan admin ${m} ${p}`, 403, () => fetch(B + p, { method: m, body: "{}", headers: { "content-type": "application/json", authorization: `Bearer ${tokenBukan}` } }));
}
// Link bertoken tanpa / dengan token salah
for (const p of ["/api/public/week/X?k=salah","/api/public/relawan/X?k=salah","/api/public/session/X?k=salah"]) {
  await uji(`Token link salah ${p}`, [401,403], () => fetch(B + p));
}
await uji("relawan kuota token salah", [401,403], () => fetch(B + "/api/public/relawan/X/kuota", { method: "POST", body: JSON.stringify({ k: "salah", tambah: 5 }), headers: { "content-type": "application/json" } }));
await uji("relawan scan token salah", [401,403], () => fetch(B + "/api/public/relawan/X/scan", { method: "POST", body: JSON.stringify({ k: "salah", code: "MSS-AAAAAA" }), headers: { "content-type": "application/json" } }));
await uji("checkin token QR salah", [400,401,403], () => fetch(B + "/api/public/checkin", { method: "POST", body: JSON.stringify({ sessionId: "X", token: "salah", memberId: "Y" }), headers: { "content-type": "application/json" } }));
await uji("rsvp ikut tanpa bukti", [400,401,403], () => fetch(B + "/api/public/rsvp", { method: "POST", body: JSON.stringify({ action: "ikut", weekId: "W", k: "salah", sessionId: "S", memberId: "M" }), headers: { "content-type": "application/json" } }));
await uji("rsvp GET tanpa bukti", [401,403], () => fetch(B + "/api/public/rsvp?weekId=W&memberId=M&k=salah"));
// URL / body rusak
await uji("URL rusak", [400,404], () => fetch(B + "/api/public/week/%E0%A4%A?k=x"));
await uji("Body bukan JSON (daftar-member)", [400], () => fetch(B + "/api/public/daftar-member", { method: "POST", body: "{rusak", headers: { "content-type": "application/json" } }));
await uji("Body bukan JSON (rsvp)", [400], () => fetch(B + "/api/public/rsvp", { method: "POST", body: "{rusak", headers: { "content-type": "application/json" } }));
// Origin situs lain ke endpoint tulis publik
await uji("Origin asing → daftar", [400,403], () => fetch(B + "/api/public/daftar", { method: "POST", body: "{}", headers: { "content-type": "application/json", origin: "https://jahat.example" } }));
// Perbaikan audit
const tokenAdmin = await akun("admin@tes.local");
await uji("Admin: body JSON rusak → 400", 400, () => fetch(B + "/api/admin/members", { method: "POST", body: "{rusak", headers: { "content-type": "application/json", authorization: `Bearer ${tokenAdmin}` } }));
await uji("Publik: body JSON rusak → 400", 400, () => fetch(B + "/api/public/cek-hp", { method: "POST", body: "{rusak", headers: { "content-type": "application/json" } }));
await uji("Publik: body raksasa → 413", 413, () => fetch(B + "/api/public/cek-hp", { method: "POST", body: JSON.stringify({ x: "a".repeat(50_000) }), headers: { "content-type": "application/json" } }));
await uji("Daftar: nama 500 huruf → 400", 400, () => fetch(B + "/api/public/daftar-member", { method: "POST", body: JSON.stringify({ name: "a".repeat(500), phone: "081234567890" }), headers: { "content-type": "application/json" } }));
await uji("Daftar: jebakan bot diabaikan (200 tanpa simpan)", 200, () => fetch(B + "/api/public/daftar-member", { method: "POST", body: JSON.stringify({ name: "Bot", phone: "081234567890", situs_web: "http://spam" }), headers: { "content-type": "application/json", "x-real-ip": "7.7.7.7" } }));
{
  let terakhir = 0;
  for (let i = 0; i < 22; i++) {
    const r = await fetch(B + "/api/public/daftar-member", { method: "POST", body: JSON.stringify({ name: "Bot", phone: "081234567890", situs_web: "x" }), headers: { "content-type": "application/json", "x-real-ip": "6.6.6.6" } });
    terakhir = r.status; await r.text();
  }
  hasil.push({ ok: terakhir === 429, nama: "Daftar: spam beruntun dari 1 perangkat → 429", status: terakhir, info: "" });
}
const hAdmin = await fetch(B + "/api/admin/members");
hasil.push({ ok: (hAdmin.headers.get("cache-control") ?? "").includes("no-store"), nama: "Admin API no-store", status: hAdmin.headers.get("cache-control"), info: "" });
const hRoot = await fetch(B + "/");
hasil.push({ ok: Boolean(hRoot.headers.get("content-security-policy")), nama: "CSP aktif", status: hRoot.status, info: (hRoot.headers.get("content-security-policy") ?? "").slice(0, 60) });

// Header keamanan
const h = await fetch(B + "/");
const hh = Object.fromEntries(["x-frame-options","x-content-type-options","referrer-policy","permissions-policy","strict-transport-security","content-security-policy"].map(k => [k, h.headers.get(k)]));
const api = await fetch(B + "/api/public/pengaturan");
console.log("HEADER /:", JSON.stringify(hh));
console.log("cache-control API publik pengaturan:", api.headers.get("cache-control"));
let lolos = 0;
for (const x of hasil) { if (x.ok) lolos++; else console.log("GAGAL:", x.nama, x.status, x.info); }
console.log(`\n${lolos}/${hasil.length} uji lolos`);
for (const x of hasil.filter(x=>x.ok && !x.nama.startsWith("Tanpa login") && !x.nama.startsWith("Token palsu") && !x.nama.startsWith("Bukan admin"))) console.log("ok:", x.nama, x.status, x.info);
