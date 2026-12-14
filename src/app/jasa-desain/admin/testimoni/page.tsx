import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getDesignAdminContext } from "@/lib/jasa-desain/auth-server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import TestimonialManager from "./testimonial-manager";

export const metadata = { title: "Moderasi Testimoni | Admin Kiki Kreator" };

export default async function AdminTestimonialsPage() {
  await connection();
  const context = await getDesignAdminContext();
  if (!context) redirect("/jasa-desain/login?next=%2Fjasa-desain%2Fadmin%2Ftestimoni");

  const db = createServiceRoleClient();
  const { data, error } = await db.from("design_testimonials")
    .select("id,project_id,customer_name,customer_city,service_name_snapshot,rating,testimonial,submitted_at,status,source")
    .order("submitted_at", { ascending: false }).limit(500);

  return <div className="w-full text-[#17211A]">
    {error
      ? <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700">Tabel testimoni belum dapat dimuat: {error.message}. Pastikan migration testimoni sudah diterapkan.</div>
      : <TestimonialManager rows={data ?? []}/>
    }
  </div>;
}
