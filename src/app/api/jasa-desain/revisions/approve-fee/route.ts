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
  const { data: session } = await db.from("design_project_access_sessions").select("project_id")
    .eq("token_hash", sha256(token)).is("revoked_at", null)
    .gt("expires_at", new Date().toISOString()).maybeSingle();
  if (!session) return NextResponse.json({ error: "Sesi proyek tidak valid." }, { status: 401 });

  try {
    const body = await request.json();
    const revisionId = String(body.revisionId ?? "");
    if (!revisionId) return NextResponse.json({ error: "Data revisi tidak valid." }, { status: 400 });
    const { data: revision } = await db.from("design_revision_requests")
      .select("id,project_id,revision_number,additional_fee,status")
      .eq("id", revisionId).eq("project_id", session.project_id).maybeSingle();
    if (!revision || revision.status !== "awaiting_payment_approval" || Number(revision.additional_fee) <= 0)
      return NextResponse.json({ error: "Revisi ini tidak sedang menunggu persetujuan biaya." }, { status: 409 });

    const { data: invoice, error: invoiceError } = await db.from("design_invoices").insert({
      project_id: session.project_id, revision_request_id: revision.id,
      invoice_type: "revision", description: `Biaya revisi tambahan ke-${revision.revision_number}`,
      amount: revision.additional_fee, status: "unpaid",
      due_date: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
    }).select("id,invoice_number").single();
    if (invoiceError || !invoice) return NextResponse.json({ error: "Invoice revisi belum dapat diterbitkan." }, { status: 500 });

    const { error: updateError } = await db.from("design_revision_requests")
      .update({ status: "submitted" }).eq("id", revision.id).eq("status", "awaiting_payment_approval");
    if (updateError) {
      await db.from("design_invoices").delete().eq("id", invoice.id);
      return NextResponse.json({ error: "Persetujuan biaya belum dapat disimpan." }, { status: 500 });
    }
    await db.from("design_orders").update({
      status: "revision", updated_at: new Date().toISOString(),
    }).eq("id", session.project_id).eq("status", "waiting_customer_review");

    await db.from("design_project_events").insert({
      project_id: session.project_id, event_type: "revision_fee_approved",
      title: "Biaya revisi disetujui konsumen",
      description: `Invoice ${invoice.invoice_number} diterbitkan setelah persetujuan biaya revisi.`,
      visible_to_customer: true,
    });
    return NextResponse.json({ success: true, message: `Biaya disetujui. Invoice ${invoice.invoice_number} tersedia pada menu Pembayaran.` });
  } catch {
    return NextResponse.json({ error: "Permintaan persetujuan biaya tidak valid." }, { status: 400 });
  }
}
