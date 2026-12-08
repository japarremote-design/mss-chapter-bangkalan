/** @type {import('next').NextConfig} */
// Penanda versi aplikasi (berganti tiap deploy) — dipakai untuk memberi tahu HP
// yang masih membuka versi lama supaya memuat ulang.
const APP_VERSI = (process.env.VERCEL_GIT_COMMIT_SHA || String(Date.now())).slice(0, 12);

const nextConfig = {
  reactStrictMode: true,
  env: { APP_VERSI },
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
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
