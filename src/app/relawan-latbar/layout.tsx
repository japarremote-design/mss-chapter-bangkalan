import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Jadwal Relawan Pelatih — MSS Bangkalan",
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
