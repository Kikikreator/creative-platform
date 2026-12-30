import { redirect } from "next/navigation";

// Semua pembuatan dan publikasi materi dilakukan di satu halaman.
export default function MentorPublicationPage() {
  redirect("/mentor/materi");
}
