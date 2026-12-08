/** @type {import('next').NextConfig} */
// Penanda versi aplikasi (berganti tiap deploy) — dipakai untuk memberi tahu HP
// yang masih membuka versi lama supaya memuat ulang.
const APP_VERSI = (process.env.VERCEL_GIT_COMMIT_SHA || String(Date.now())).slice(0, 12);

// Batasi sumber skrip/koneksi/frame. 'unsafe-inline' diperlukan Next.js untuk
// skrip hidrasi; 'unsafe-eval' hanya saat development.
const DEV = process.env.NODE_ENV !== "production";
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${DEV ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "media-src 'self' blob: data:",
  "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://*.firebaseapp.com" + (DEV ? " ws: http://127.0.0.1:*" : ""),
  "frame-src 'self' https://*.firebaseapp.com",
  "worker-src 'self' blob:",
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const nextConfig = {
  reactStrictMode: true,
  env: { APP_VERSI },
  poweredByHeader: false,
  async headers() {
    return [
      {
        // Data admin & data pribadi tidak boleh disimpan di cache browser/CDN.
        source: "/api/admin/:path*",
        headers: [{ key: "Cache-Control", value: "private, no-store, max-age=0" }],
      },
      {
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy", value: CSP },
          // Cegah halaman dimuat di dalam situs lain (clickjacking).
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          // Link berisi token (?k=…) tidak ikut terkirim ke situs lain lewat Referer.
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Kamera hanya untuk scan QR di situs ini sendiri.
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
        ],
      },
    ];
  },
};

export default nextConfig;
