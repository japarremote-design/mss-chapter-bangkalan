import { nomorWa } from "@/lib/config";

/**
 * Nomor WhatsApp yang bisa diklik → langsung membuka chat WhatsApp ke nomor itu.
 * Format apa pun ("0812-…", "+62 812 …", "812…") dirapikan dulu supaya link tidak error.
 */
export function NomorWa({ nomor, className = "" }: { nomor?: string | null; className?: string }) {
  const teks = (nomor ?? "").trim();
  if (!teks) return <span className={className}>—</span>;
  const n = nomorWa(teks);
  if (!n) {
    return (
      <span className={className} title="Format nomor tidak dikenali — cek lagi datanya">
        {teks} <span className="text-[var(--danger)]">⚠</span>
      </span>
    );
  }
  return (
    <a
      href={`https://wa.me/${n}`}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      className={`text-[var(--accent)] underline decoration-dotted underline-offset-2 ${className}`}
      title="Chat WhatsApp"
    >
      {teks}
    </a>
  );
}
