import { redirect } from "next/navigation";
import { getProjectPortalData } from "@/lib/jasa-desain/project-portal-data";
import TestimonialForm from "../testimonial-form";

export const metadata = { title: "Testimoni | Portal Klien Kiki Kreator" };
export default async function ProjectTestimonialPage() {
  const data = await getProjectPortalData();
  if (data.project.status !== "completed") redirect("/jasa-desain/proyek");
  if (data.testimonialStatus) return <div className="space-y-3">
    <h1 className="text-2xl font-bold tracking-tight text-[#17211A]">Rating & testimoni</h1>
    <div className="max-w-2xl rounded-xl border border-[#E5E7EB] bg-white p-5">
      <strong className="text-sm text-[#17211A]">Testimoni sudah dikirim</strong>
      <p className="mt-2 text-sm text-[#64748B]">{data.testimonialStatus === "published" ? "Testimoni Anda telah disetujui dan ditampilkan di halaman publik." : data.testimonialStatus === "pending" ? "Testimoni Anda sedang diperiksa admin sebelum ditampilkan di halaman publik." : "Testimoni sebelumnya tidak diterbitkan. Hubungi admin jika ingin meminta peninjauan."}</p>
    </div>
  </div>;
  return <div className="space-y-4">
    <div><h1 className="text-2xl font-bold tracking-tight text-[#17211A]">Rating & testimoni</h1>
    <p className="mt-1 text-sm text-[#64748B]">Bagikan penilaian setelah proyek {data.project.project_code} selesai dan file final diterima.</p></div>
    <TestimonialForm customerName={data.project.customer_name} customerCity={data.project.customer_city} serviceName={data.project.service_name_snapshot} />
  </div>;
}
