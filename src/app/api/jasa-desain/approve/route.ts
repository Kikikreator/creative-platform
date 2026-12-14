import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { DESIGN_PROJECT_SESSION_COOKIE, sha256 } from "@/lib/jasa-desain/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  const token = (await cookies()).get(DESIGN_PROJECT_SESSION_COOKIE)?.value;
  if (!token) return NextResponse.json({ error: "Sesi proyek berakhir. Lacak pesanan kembali." }, { status: 401 });

  const db = createServiceRoleClient();
  const { data: session, error: sessionError } = await db.from("design_project_access_sessions")
    .select("project_id")
    .eq("token_hash", sha256(token))
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (sessionError || !session) return NextResponse.json({ error: "Sesi proyek tidak valid." }, { status: 401 });

  const { data: project, error: projectError } = await db.from("design_orders")
    .select("id,status,project_code,total_amount,dp_amount,payment_plan,amount_paid,progress_percent")
    .eq("id", session.project_id)
    .maybeSingle();
  if (projectError || !project) return NextResponse.json({ error: "Data proyek tidak dapat ditemukan." }, { status: 404 });

  // Make repeated approval requests safe. A client who has already approved
  // should see the existing payment stage rather than create another invoice.
  if (project.status === "waiting_final_payment") {
    const { data: existingFinal } = await db.from("design_invoices")
      .select("invoice_number,amount,status")
      .eq("project_id", project.id)
      .eq("invoice_type", "final")
      .neq("status", "void")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (existingFinal) {
      return NextResponse.json({
        success: true,
        message: `Desain sudah disetujui. Invoice pelunasan ${existingFinal.invoice_number} sebesar Rp${Number(existingFinal.amount).toLocaleString("id-ID")} tersedia di menu Pembayaran.`,
      });
    }
  }
  if (["waiting_final_delivery", "completed"].includes(project.status)) {
    return NextResponse.json({ success: true, message: "Desain sudah disetujui dan seluruh pembayaran telah diselesaikan." });
  }
  if (project.status !== "waiting_customer_review") {
    return NextResponse.json({ error: "Proyek belum berada pada tahap persetujuan desain." }, { status: 409 });
  }

  const { count: previewCount, error: previewError } = await db.from("design_project_files")
    .select("id", { count: "exact", head: true })
    .eq("project_id", project.id)
    .eq("file_category", "preview")
    .eq("visible_to_customer", true);
  if (previewError) return NextResponse.json({ error: "Preview desain belum dapat diperiksa. Silakan coba kembali." }, { status: 500 });
  if (!previewCount) return NextResponse.json({ error: "Preview desain belum tersedia untuk disetujui." }, { status: 409 });

  const totalAmount = Math.max(0, Math.round(Number(project.total_amount) || 0));
  const amountPaid = Math.max(0, Math.round(Number(project.amount_paid) || 0));
  const remaining = Math.max(totalAmount - amountPaid, 0);
  const isDpPlan = project.payment_plan === "dp";

  if (isDpPlan && Number(project.dp_amount) > 0 && amountPaid < Number(project.dp_amount)) {
    return NextResponse.json({ error: "Pembayaran DP belum diverifikasi. Persetujuan desain belum dapat dilanjutkan." }, { status: 409 });
  }
  if (!isDpPlan && remaining > 0) {
    return NextResponse.json({ error: "Pembayaran penuh belum diverifikasi. Persetujuan desain belum dapat dilanjutkan." }, { status: 409 });
  }

  const { data: existingFinal, error: existingFinalError } = await db.from("design_invoices")
    .select("id,invoice_number,amount,status")
    .eq("project_id", project.id)
    .eq("invoice_type", "final")
    .neq("status", "void")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (existingFinalError) return NextResponse.json({ error: "Data invoice pelunasan belum dapat diperiksa." }, { status: 500 });

  const nextStatus = remaining > 0 ? "waiting_final_payment" : "waiting_final_delivery";
  const now = new Date().toISOString();

  // Compare-and-set prevents two concurrent approval requests from issuing
  // duplicate final invoices for the same project.
  const { data: claimedProject, error: claimError } = await db.from("design_orders")
    .update({ status: nextStatus, progress_percent: 100, updated_at: now })
    .eq("id", project.id)
    .eq("status", "waiting_customer_review")
    .select("id")
    .maybeSingle();
  if (claimError) return NextResponse.json({ error: "Persetujuan desain belum dapat disimpan." }, { status: 500 });
  if (!claimedProject) {
    return NextResponse.json({ error: "Status proyek baru saja berubah. Muat ulang portal untuk melihat tahap terbaru." }, { status: 409 });
  }

  let finalInvoice = existingFinal;
  let createdFinalInvoice = false;
  if (remaining > 0 && !finalInvoice) {
    const dueDate = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    const { data: insertedInvoice, error: invoiceError } = await db.from("design_invoices").insert({
      project_id: project.id,
      invoice_type: "final",
      description: `Pelunasan proyek ${project.project_code}`,
      amount: remaining,
      status: "unpaid",
      due_date: dueDate,
    }).select("id,invoice_number,amount,status").single();

    if (invoiceError || !insertedInvoice) {
      const { error: rollbackError } = await db.from("design_orders")
        .update({ status: "waiting_customer_review", progress_percent: project.progress_percent, updated_at: new Date().toISOString() })
        .eq("id", project.id)
        .eq("status", "waiting_final_payment");
      if (rollbackError) console.error("Approval status rollback failed after final invoice creation error:", rollbackError.message);
      console.error("Automatic final invoice creation failed:", invoiceError?.message ?? "Invoice insert returned no row");
      return NextResponse.json({ error: "Desain belum dapat disetujui karena invoice pelunasan gagal diterbitkan. Silakan coba kembali atau hubungi admin." }, { status: 500 });
    }
    finalInvoice = insertedInvoice;
    createdFinalInvoice = true;
  }

  const approvalDescription = remaining > 0 && finalInvoice
    ? `Preview disetujui. Invoice pelunasan ${finalInvoice.invoice_number} diterbitkan sebesar Rp${Number(finalInvoice.amount).toLocaleString("id-ID")}. Silakan selesaikan pembayaran melalui menu Pembayaran.`
    : "Preview disetujui dan seluruh pembayaran telah lunas. Desainer dapat menyiapkan file final.";

  const eventRows = [{
    project_id: project.id,
    event_type: "design_approved",
    title: "Desain disetujui konsumen",
    description: approvalDescription,
    visible_to_customer: true,
  }];
  if (createdFinalInvoice && finalInvoice) {
    eventRows.push({
      project_id: project.id,
      event_type: "final_invoice_issued",
      title: "Invoice pelunasan diterbitkan",
      description: `Invoice ${finalInvoice.invoice_number} diterbitkan otomatis sebesar Rp${Number(finalInvoice.amount).toLocaleString("id-ID")}.`,
      visible_to_customer: true,
    });
  }
  const { error: eventError } = await db.from("design_project_events").insert(eventRows);
  if (eventError) console.error("Design approval event insert failed:", eventError.message);

  revalidatePath("/jasa-desain/proyek");
  revalidatePath("/jasa-desain/proyek/pembayaran");
  revalidatePath("/jasa-desain/admin/invoice");
  revalidatePath("/jasa-desain/admin/proyek");
  revalidatePath("/jasa-desain/desainer");
  revalidatePath("/jasa-desain/desainer/pengiriman");

  return NextResponse.json({
    success: true,
    message: remaining > 0 && finalInvoice
      ? `Desain disetujui. Invoice pelunasan sebesar Rp${Number(finalInvoice.amount).toLocaleString("id-ID")} sudah tersedia di menu Pembayaran.`
      : "Desain disetujui. Pembayaran sudah lunas; file final akan disiapkan desainer.",
  }, { headers: { "Cache-Control": "no-store" } });
}
