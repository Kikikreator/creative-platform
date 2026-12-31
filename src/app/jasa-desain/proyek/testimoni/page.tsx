import { redirect } from "next/navigation";
import { Star } from "lucide-react";
import { getProjectPortalData } from "@/lib/jasa-desain/project-portal-data";
import TestimonialForm from "../testimonial-form";

export const metadata = { title: "Testimoni | Portal Klien Kiki Kreator" };

export default async function ProjectTestimonialPage() {
  const data = await getProjectPortalData();
  if (data.project.status !== "completed") redirect("/jasa-desain/proyek");

  const review = data.testimonial;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold tracking-tight text-[#17211A]">Rating &amp; testimoni</h1>
      {data.testimonialLookupFailed ? (
        <p role="alert" className="text-sm text-[#64748B]">Testimoni belum dapat dimuat. Silakan muat ulang halaman.</p>
      ) : review ? (
        <article className="w-full max-w-2xl rounded-xl border border-[#E5E7EB] bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1" role="img" aria-label={`${review.rating} dari 5 bintang`}>
              {Array.from({ length: 5 }, (_, index) => (
                <Star key={index} size={19} aria-hidden="true"
                  className={index < review.rating ? "text-[#FFB800]" : "text-[#D6DDD6]"}
                  fill={index < review.rating ? "currentColor" : "none"} />
              ))}
            </div>
            <span aria-hidden="true" className="text-sm tabular-nums text-[#64748B]">{review.rating}/5</span>
          </div>
          <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-[#17211A] [overflow-wrap:anywhere]">{review.testimonial}</p>
        </article>
      ) : (
        <TestimonialForm customerName={data.project.customer_name} customerCity={data.project.customer_city} serviceName={data.project.service_name_snapshot} />
      )}
    </div>
  );
}
