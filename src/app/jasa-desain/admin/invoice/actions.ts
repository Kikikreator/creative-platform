"use server";

import { revalidatePath } from "next/cache";
import { getDesignAdminContext } from "@/lib/jasa-desain/auth-server";

export async function issueFinalInvoice(projectId: string) {
  const context = await getDesignAdminContext();
  if (!context) return { success: false, message: "Sesi admin Jasa Desain tidak ditemukan." };
  if (!projectId) return { success: false, message: "Proyek tidak valid." };

  const supabase = context.supabase;
  const { data: project, error: projectError } = await supabase.from("design_orders")
    .select("id,project_code,total_amount,amount_paid,payment_plan,status")
    .eq("id", projectId)
    .maybeSingle();
  if (projectError || !project) return { success: false, message: "Proyek tidak ditemukan." };
  if (project.status !== "waiting_final_payment") {
    return { success: false, message: "Invoice pelunasan hanya dapat diterbitkan setelah konsumen menyetujui preview desain." };
  }
  if (project.payment_plan !== "dp") {
    return { success: false, message: "Proyek ini tidak menggunakan skema pembayaran DP." };
  }

  const { data: existing, error: existingError } = await supabase.from("design_invoices")
    .select("invoice_number,amount,status")
    .eq("project_id", project.id)
    .eq("invoice_type", "final")
    .neq("status", "void")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (existingError) return { success: false, message: "Data invoice pelunasan belum dapat diperiksa." };
  if (existing) {
    return { success: true, message: `Invoice pelunasan ${existing.invoice_number} sudah tersedia sebesar Rp${Number(existing.amount).toLocaleString("id-ID")} (${existing.status === "paid" ? "lunas" : existing.status === "proof_submitted" ? "menunggu verifikasi" : "menunggu pembayaran klien"}).` };
  }

  const remaining = Math.max(Number(project.total_amount) - Number(project.amount_paid), 0);
  if (remaining <= 0) return { success: false, message: "Tidak ada sisa tagihan proyek." };

  const { data: invoice, error: invoiceError } = await supabase.from("design_invoices").insert({
    project_id: project.id,
    invoice_type: "final",
    description: `Pelunasan proyek ${project.project_code}`,
    amount: remaining,
    status: "unpaid",
    due_date: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
  }).select("invoice_number,amount").single();
  if (invoiceError || !invoice) return { success: false, message: invoiceError?.message ?? "Invoice gagal dibuat." };

  const { error: eventError } = await supabase.from("design_project_events").insert({
    project_id: project.id,
    event_type: "final_invoice_issued",
    title: "Invoice pelunasan diterbitkan",
    description: `Invoice ${invoice.invoice_number} diterbitkan untuk pelunasan proyek.`,
    visible_to_customer: true,
    created_by: context.user.id,
  });
  if (eventError) console.error("Final invoice event insert failed:", eventError.message);

  revalidatePath("/jasa-desain/admin/invoice");
  revalidatePath("/jasa-desain/admin/proyek");
  revalidatePath("/jasa-desain/proyek");
  revalidatePath("/jasa-desain/proyek/pembayaran");
  return { success: true, message: `Invoice pelunasan ${invoice.invoice_number} berhasil diterbitkan sebesar Rp${Number(invoice.amount).toLocaleString("id-ID")}.` };
}

export async function verifyDesignInvoice(formData: FormData) {
  const context = await getDesignAdminContext();
  if (!context) return { success: false, message: "Sesi admin Jasa Desain tidak ditemukan." };

  const invoiceId = String(formData.get("invoiceId") ?? "").trim();
  const decision = String(formData.get("decision") ?? "");
  const note = String(formData.get("note") ?? "").trim().slice(0, 300);

  if (!invoiceId || !["approve", "reject"].includes(decision)) {
    return { success: false, message: "Data verifikasi tidak valid." };
  }

  const { data, error } = await context.supabase.rpc("verify_design_invoice", {
    p_invoice_id: invoiceId,
    p_decision: decision,
    p_note: note,
  });

  if (error) return { success: false, message: error.message };

  revalidatePath("/jasa-desain/admin");
  revalidatePath("/jasa-desain/admin/pesanan");
  revalidatePath("/jasa-desain/admin/proyek");
  revalidatePath("/jasa-desain/admin/pendapatan");
  revalidatePath("/jasa-desain/admin/analisis");
  revalidatePath("/jasa-desain/admin/invoice");
  revalidatePath("/jasa-desain/desainer");
  revalidatePath("/jasa-desain/desainer/pendapatan");
  revalidatePath("/jasa-desain/desainer/pengiriman");
  revalidatePath("/jasa-desain/proyek");
  revalidatePath("/jasa-desain/proyek/pembayaran");

  return {
    success: true,
    message: decision === "approve"
      ? "Pembayaran berhasil diverifikasi dan pembagian fee desainer dicatat."
      : "Bukti pembayaran ditolak. Konsumen dapat mengunggah ulang bukti pembayaran.",
    data: data as Record<string, unknown>,
  };
}
