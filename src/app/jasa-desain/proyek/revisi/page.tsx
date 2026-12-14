import { redirect } from "next/navigation";

export const metadata = { title: "Desain & Revisi | Portal Klien Kiki Kreator" };

export default function ProjectRevisionPage() {
  redirect("/jasa-desain/proyek/desain?tab=revisi");
}
