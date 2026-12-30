import { redirect } from "next/navigation";

// Tautan lama tetap berfungsi, tetapi tidak ada lagi antrean persetujuan.
export default function AdminMentorPublicationPage() {
  redirect("/admin/materi");
}
