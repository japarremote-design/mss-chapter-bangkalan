import { redirect } from "next/navigation";

/** Halaman lama — dialihkan ke menu Member (yang sudah memakai paging hemat kuota). */
export default function AnggotaPage() {
  redirect("/admin/member");
}
