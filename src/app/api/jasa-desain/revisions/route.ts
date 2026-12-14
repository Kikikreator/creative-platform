import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { DESIGN_PROJECT_SESSION_COOKIE, sha256 } from "@/lib/jasa-desain/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function cleanLinks(value: unknown) {
  if (!Array.isArray(value)) return [] as string[];
  return value.slice(0, 5).flatMap((item) => {
    if (typeof item !== "string") return [];
    try { const url = new URL(item.trim()); return ["https:", "http:"].includes(url.protocol) ? [url.toString()] : []; }
    catch { return []; }
  });
}

export async function POST(request: Request) {
  const token = (await cookies()).get(DESIGN_PROJECT_SESSION_COOKIE)?.value;
  if (!token) return NextResponse.json({ error: "Sesi proyek berakhir. Lacak pesanan kembali." }, { status: 401 });
  const db = createServiceRoleClient();
  const { data: session } = await db.from("design_project_access_sessions").select("project_id")
    .eq("token_hash", sha256(token)).is("revoked_at", null).gt("expires_at", new Date().toISOString()).maybeSingle();
  if (!session) return NextResponse.json({ error: "Sesi proyek tidak valid." }, { status: 401 });

  try {
    const body = await request.json();
    const description = String(body.description ?? "").trim().slice(0, 3000);
    const links = cleanLinks(body.attachmentLinks);
    if (description.length < 8) return NextResponse.json({ error: "Jelaskan perubahan yang diminta minimal 8 karakter." }, { status: 400 });

    const { data: project } = await db.from("design_orders")
      .select("id,status,free_revision_count,additional_revision_fee,project_code")
      .eq("id", session.project_id).maybeSingle();
    if (!project || !["waiting_customer_review", "revision"].includes(project.status)) {
      return NextResponse.json({ error: "Pengajuan revisi belum dibuka. Tunggu preview desain dari tim." }, { status: 409 });
    }

    const { data: activeRevision } = await db.from("design_revision_requests")
      .select("id")
      .eq("project_id", project.id)
      .in("status", ["awaiting_payment_approval", "submitted", "reviewed", "in_progress"])
      .order("requested_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (activeRevision) {
      return NextResponse.json({ error: "Masih ada revisi sebelumnya yang sedang diproses. Tunggu preview terbaru sebelum mengajukan revisi berikutnya." }, { status: 409 });
    }

    const { count } = await db.from("design_revision_requests").select("id", { count: "exact", head: true })
      .eq("project_id", project.id).neq("status", "rejected");
    const revisionNumber = (count ?? 0) + 1;
    const fee = revisionNumber > project.free_revision_count ? Number(project.additional_revision_fee) : 0;

    const { data: revision, error: revisionError } = await db.from("design_revision_requests").insert({
      project_id: project.id,
      revision_number: revisionNumber,
      description,
      attachment_paths: links,
      additional_fee: fee,
      status: fee > 0 ? "awaiting_payment_approval" : "submitted",
    }).select("id").single();
    if (revisionError || !revision) {
      console.error("Design revision insert failed:", {
        projectId: project.id,
        code: revisionError?.code ?? null,
        message: revisionError?.message ?? "Insert returned no revision row",
        details: revisionError?.details ?? null,
        hint: revisionError?.hint ?? null,
      });
      return NextResponse.json(
        { error: "Pengajuan revisi belum dapat disimpan. Silakan coba kembali setelah beberapa saat." },
        { status: 500 },
      );
    }

    if (fee === 0) {
      const { error: projectUpdateError } = await db.from("design_orders")
        .update({ status: "revision", updated_at: new Date().toISOString() })
        .eq("id", project.id);
      if (projectUpdateError) {
        console.error("Design revision project status update failed:", {
          projectId: project.id,
          revisionId: revision.id,
          code: projectUpdateError.code,
          message: projectUpdateError.message,
          details: projectUpdateError.details,
          hint: projectUpdateError.hint,
        });
      }
    }

    const { error: eventInsertError } = await db.from("design_project_events").insert({
      project_id: project.id,
      event_type: "revision_requested",
      title: `Pengajuan revisi ke-${revisionNumber}`,
      description: fee > 0 ? `Biaya revisi tambahan ${new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(fee)} menunggu persetujuan konsumen.` : "Permintaan revisi telah diterima oleh tim desain.",
      visible_to_customer: true,
    });
    if (eventInsertError) {
      console.error("Design revision event insert failed:", {
        projectId: project.id,
        revisionId: revision.id,
        code: eventInsertError.code,
        message: eventInsertError.message,
        details: eventInsertError.details,
        hint: eventInsertError.hint,
      });
    }

    return NextResponse.json({ success: true, revisionNumber, fee, message: fee > 0 ? "Pengajuan diterima. Silakan setujui biaya revisi sebelum invoice diterbitkan." : "Pengajuan revisi berhasil dikirim." }, { status: 201 });
  } catch (error) {
    console.error("Design revision request error:", error);
    return NextResponse.json({ error: "Terjadi kendala saat mengirim revisi." }, { status: 500 });
  }
}
