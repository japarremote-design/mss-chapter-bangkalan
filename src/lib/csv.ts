/**
 * Satu sel CSV yang aman:
 * - tanda kutip di-escape;
 * - isian yang diawali = + - @ (atau tab/enter) diberi petik di depan supaya
 *   tidak dijalankan sebagai rumus saat dibuka di Excel/Google Sheets.
 */
export function selCsv(nilai: unknown): string {
  let s = String(nilai ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export function barisCsv(baris: unknown[][]): string {
  return baris.map((r) => r.map(selCsv).join(",")).join("\n");
}
