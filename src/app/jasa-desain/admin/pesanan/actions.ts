"use server";

import { revalidatePath } from "next/cache";
import { getDesignAdminContext } from "@/lib/jasa-desain/auth-server";

export type AdminActionResult = { success: boolean; message: string; data?: Record<string, unknown> };

async function getAdminClient() {
  const context = await getDesignAdminContext();
  return context?.supabase ?? null;
}

export async function createProjectFromRequest(formData: FormData): Promise<AdminActionResult> {
  const supabase = await getAdminClient();
  if (!supabase) return { success: false, message: "Akses admin tidak ditemukan." };
  const requestId = String(formData.get("requestId") ?? "");
  const designerValue = String(formData.get("designerId") ?? "");
  const startDate = String(formData.get("startDate") ?? "");
  const dueDate = String(formData.get("dueDate") ?? "");
  const totalValue = String(formData.get("totalAmount") ?? "").trim();
  const pricingMode = String(formData.get("pricingMode") ?? "fixed");
  const outputSummary = String(formData.get("outputSummary") ?? "").trim();
  const estimatedDaysValue = String(formData.get("estimatedDays") ?? "").trim();
  const freeRevisionValue = String(formData.get("freeRevisionCount") ?? "").trim();
  const revisionFeeValue = String(formData.get("additionalRevisionFee") ?? "").trim();
  const estimatedDays = estimatedDaysValue ? Number(estimatedDaysValue) : null;
  const freeRevisionCount = freeRevisionValue ? Number(freeRevisionValue) : null;
  const additionalRevisionFee = revisionFeeValue ? Number(revisionFeeValue) : null;
  const note = String(formData.get("adminNote") ?? "").trim().slice(0, 2000);
  const totalAmount = totalValue ? Number(totalValue) : null;

  if (!requestId) return { success: false, message: "Permintaan tidak valid." };
  if (!designerValue) return { success: false, message: "Pilih desainer sebelum menerbitkan invoice agar penugasan tidak terputus." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
    return { success: false, message: "Tanggal mulai dan target selesai wajib ditentukan." };
  }
  if (dueDate < startDate) return { success: false, message: "Target selesai tidak boleh sebelum tanggal mulai." };
  if (pricingMode === "custom") {
    if (!Number.isSafeInteger(totalAmount) || Number(totalAmount) <= 0) return { success: false, message: "Harga custom harus berupa nominal rupiah positif." };
    if (!outputSummary || !Number.isInteger(estimatedDays) || Number(estimatedDays) < 1 || !Number.isInteger(freeRevisionCount) || Number(freeRevisionCount) < 0 || !Number.isSafeInteger(additionalRevisionFee) || Number(additionalRevisionFee) < 0) {
      return { success: false, message: "Output, estimasi, kuota revisi, dan biaya revisi custom wajib diisi dengan benar." };
    }
  }

  const { data, error } = await supabase.rpc("create_design_project_from_request", {
    p_request_id: requestId,
    p_assigned_designer_id: designerValue || null,
    p_start_date: startDate || null,
    p_target_completion_date: dueDate || null,
    p_total_amount: totalAmount,
    p_admin_note: note,
    p_output_summary: pricingMode === "custom" ? outputSummary : null,
    p_estimated_days: pricingMode === "custom" ? estimatedDays : null,
    p_free_revision_count: pricingMode === "custom" ? freeRevisionCount : null,
    p_additional_revision_fee: pricingMode === "custom" ? additionalRevisionFee : null,
  });
  if (error) return { success: false, message: error.message };
  revalidatePath("/jasa-desain/admin/pesanan");
  revalidatePath("/jasa-desain/admin");
  revalidatePath("/jasa-desain/kalender");
  revalidatePath("/jasa-desain/desainer");
  return { success: true, message: "Proyek dibuat, penugasan tersimpan, dan invoice awal diterbitkan. Klien dapat memilih DP atau pembayaran penuh melalui portal.", data: data as Record<string, unknown> };
}

export async function markRequestReviewed(requestId: string): Promise<AdminActionResult> {
  const supabase = await getAdminClient();
  if (!supabase) return { success: false, message: "Akses admin tidak ditemukan." };
  if (!requestId) return { success: false, message: "Permintaan tidak valid." };
  const { error } = await supabase.from("design_order_requests").update({ status: "reviewed" }).eq("id", requestId).eq("status", "submitted");
  if (error) return { success: false, message: error.message };
  revalidatePath("/jasa-desain/admin/pesanan");
  return { success: true, message: "Permintaan ditandai sudah ditinjau." };
}
