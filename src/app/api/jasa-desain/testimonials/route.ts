import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { DESIGN_PROJECT_SESSION_COOKIE, sha256 } from "@/lib/jasa-desain/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const token = (await cookies()).get(DESIGN_PROJECT_SESSION_COOKIE)?.value;
  if (!token) return NextResponse.json({ error: "Sesi proyek berakhir. Lacak pesanan kembali." }, { status: 401 });

  const db = createServiceRoleClient();
  const { data: session } = await db.from("design_project_access_sessions")
    .select("project_id").eq("token_hash", sha256(token))
    .is("revoked_at", null).gt("expires_at", new Date().toISOString()).maybeSingle();
  if (!session) return NextResponse.json({ error: "Sesi proyek tidak valid." }, { status: 401 });

  try {
    const body = await request.json();
    const rating = Number(body.rating);
    const testimonial = String(body.testimonial ?? "").trim().slice(0, 1200);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5)
      return NextResponse.json({ error: "Pilih rating antara 1 sampai 5." }, { status: 400 });
    if (testimonial.length < 20)
      return NextResponse.json({ error: "Testimoni minimal 20 karakter." }, { status: 400 });
    const { data: project } = await db.from("design_orders")
      .select("id,request_id,status,customer_name,service_name_snapshot")
      .eq("id", session.project_id).maybeSingle();
    if (!project || project.status !== "completed")
      return NextResponse.json({ error: "Rating dan testimoni tersedia setelah file final diserahkan dan proyek dinyatakan selesai." }, { status: 409 });

    const { data: orderRequest, error: requestError } = project.request_id
      ? await db.from("design_order_requests").select("customer_city").eq("id", project.request_id).maybeSingle()
      : { data: null, error: null };
    if (requestError) console.error("Testimonial customer city lookup failed:", requestError.message);

    const { data: existing, error: existingError } = await db.from("design_testimonials")
      .select("id").eq("project_id", project.id).maybeSingle();
    if (existingError) return NextResponse.json({ error: "Status testimoni belum dapat diperiksa. Silakan coba lagi." }, { status: 503 });
    // Safe retry after a lost response or a submission from another tab.
    const submittedResponse = () => NextResponse.json({ success: true, alreadySubmitted: true, message: "Testimoni untuk proyek ini sudah tersimpan. Terima kasih." }, { status: 200 });
    if (existing) return submittedResponse();

    const { error } = await db.from("design_testimonials").insert({
      project_id: project.id,
      customer_name: project.customer_name,
      customer_city: orderRequest?.customer_city ?? null,
      service_name_snapshot: project.service_name_snapshot,
      rating,
      testimonial,
      status: "pending",
      source: "client_portal",
      consent_confirmed_at: new Date().toISOString(),
    });
    if (error) {
      if (error.code === "23505") {
        const { data: saved, error: lookupError } = await db.from("design_testimonials")
          .select("id").eq("project_id", project.id).maybeSingle();
        if (saved && !lookupError) return submittedResponse();
      }
      return NextResponse.json({ error: "Testimoni belum dapat disimpan. Silakan coba lagi atau hubungi admin." }, { status: 500 });
    }

    await db.from("design_project_events").insert({
      project_id: project.id,
      event_type: "testimonial_submitted",
      title: "Testimoni berhasil dikirim",
      description: "Terima kasih. Rating dan testimoni diterima dan menunggu pemeriksaan admin sebelum ditampilkan di halaman publik.",
      visible_to_customer: true,
    });
    return NextResponse.json({ success: true, message: "Rating dan testimoni berhasil dikirim. Admin akan memeriksa sebelum dipublikasikan." }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Permintaan testimoni tidak valid." }, { status: 400 });
  }
}
