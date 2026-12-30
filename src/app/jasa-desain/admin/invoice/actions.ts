"use server";

import { revalidatePath } from "next/cache";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { workflowError } from "@/lib/jasa-desain/project-session";
import { getDesignAdminContext } from "@/lib/jasa-desain/auth-server";

export async function issueFinalInvoice(projectId: string) {
  const context = await getDesignAdminContext();
  if (!context) return { success: false, message: "Sesi admin Jasa Desain tidak ditemukan." };
  if (!projectId) return { success: false, message: "Proyek tidak valid." };

  const { data, error } = await createServiceRoleClient().rpc("design_issue_final_v2", {
    p_project_id: projectId, p_approve_preview: false,
  });
  if (error || !data) return { success: false, message: workflowError(error, "Invoice pelunasan belum dapat diterbitkan.") };
  revalidatePath("/jasa-desain/admin/invoice");
  revalidatePath("/jasa-desain/admin/proyek");
  revalidatePath("/jasa-desain/proyek", "layout");
  return { success: true, message: String(data.message ?? "Invoice pelunasan tersedia.") };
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

  const { data, error } = await context.supabase.rpc("design_verify_invoice_v2", {
    p_invoice_id: invoiceId,
    p_decision: decision,
    p_note: note,
  });

  if (error || !data?.success) return { success: false, message: workflowError(error, "Verifikasi pembayaran belum berhasil.") };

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
