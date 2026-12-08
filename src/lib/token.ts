import "server-only";
import { createHmac, timingSafeEqual } from "crypto";

/** QR sesi berganti tiap 20 detik supaya tidak bisa "dititip" lewat screenshot. */
export const TOKEN_WINDOW_MS = 20_000;

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s) throw new Error("SESSION_SECRET belum diisi di environment variables.");
  return s;
}

function sign(sessionId: string, window: number): string {
  return createHmac("sha256", secret())
    .update(`${sessionId}:${window}`)
    .digest("base64url")
    .slice(0, 16);
}

export function currentToken(sessionId: string, now = Date.now()): string {
  return sign(sessionId, Math.floor(now / TOKEN_WINDOW_MS));
}

/** Terima token window sekarang dan 2 window sebelumnya (toleransi ~1 menit). */
export function verifyToken(sessionId: string, token: string, now = Date.now()): boolean {
  if (!token) return false;
  const w = Math.floor(now / TOKEN_WINDOW_MS);
  for (const candidate of [sign(sessionId, w), sign(sessionId, w - 1), sign(sessionId, w - 2)]) {
    const a = Buffer.from(candidate);
    const b = Buffer.from(token);
    if (a.length === b.length && timingSafeEqual(a, b)) return true;
  }
  return false;
}

/**
 * Token permanen untuk link yang dibagikan ke grup WhatsApp (jadwal mingguan).
 * Tidak berganti waktu — supaya link yang sudah dishare tetap valid seminggu penuh —
 * tapi tetap ditandatangani agar orang luar tidak bisa menebak URL-nya.
 */
export function linkToken(id: string): string {
  return createHmac("sha256", secret()).update(`link:${id}`).digest("base64url").slice(0, 12);
}

export function verifyLinkToken(id: string, token: string): boolean {
  if (!token) return false;
  const a = Buffer.from(linkToken(id));
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Bukti "ini memang saya" untuk member yang namanya kembar dengan member lain.
 * Diberikan setelah ia mengetik 4 digit terakhir nomor WhatsApp-nya dengan benar,
 * lalu disimpan di HP-nya bersama pilihan "siapa saya".
 */
export function buktiMember(memberId: string): string {
  return createHmac("sha256", secret()).update(`me:${memberId}`).digest("base64url").slice(0, 16);
}

export function verifyBuktiMember(memberId: string, bukti: string): boolean {
  if (!bukti) return false;
  const a = Buffer.from(buktiMember(memberId));
  const b = Buffer.from(bukti);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Token link relawan untuk SEMUA jadwal. Versi dinaikkan admin untuk mematikan link lama. */
export function tokenRelawanSemua(versi: number): string {
  return linkToken(`relawan-semua:${versi}`);
}

export function verifyRelawanSemua(versi: number, token: string): boolean {
  if (!token) return false;
  const a = Buffer.from(tokenRelawanSemua(versi));
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}
