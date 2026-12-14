"use server";

import { revalidatePath } from "next/cache";
import { getDesignAdminContext } from "@/lib/jasa-desain/auth-server";

export async function reviewDesignerWithdrawal(formData: FormData) {
  const context = await getDesignAdminContext();
  if (!context) return { success: false, message: "Sesi admin Jasa Desain tidak ditemukan." };

  const withdrawalId = String(formData.get("withdrawalId") ?? "").trim();
  const decision = String(formData.get("decision") ?? "");
  const note = String(formData.get("note") ?? "").trim().slice(0, 500);

  if (!withdrawalId || !["approve", "reject", "paid"].includes(decision)) {
    return { success: false, message: "Data pengajuan penarikan tidak valid." };
  }

  const { error } = await context.supabase.rpc("review_design_designer_withdrawal", {
    p_withdrawal_id: withdrawalId,
    p_decision: decision,
    p_note: note,
  });

  if (error) return { success: false, message: error.message };

  revalidatePath("/jasa-desain/admin/pendapatan");
  revalidatePath("/jasa-desain/desainer/pendapatan");
  revalidatePath("/jasa-desain/admin");
  return { success: true, message: decision === "paid" ? "Penarikan ditandai sudah dibayarkan." : decision === "approve" ? "Pengajuan penarikan disetujui." : "Pengajuan penarikan ditolak." };
}
