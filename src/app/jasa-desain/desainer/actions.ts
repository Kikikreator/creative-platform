"use server";

import { revalidatePath } from "next/cache";
import { getDesignDesignerContext } from "@/lib/jasa-desain/auth-server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export async function updateDesignerProjectProgress(formData: FormData) {
  const context = await getDesignDesignerContext();
  if (!context) return { success: false, message: "Sesi desainer Jasa Desain tidak ditemukan." };
  const { supabase, user } = context;
  const { data: team } = await supabase.from("design_team_members").select("id").eq("auth_user_id", user.id).eq("is_active", true).maybeSingle();
  if (!team) return { success: false, message: "Akun ini belum terdaftar sebagai desainer aktif." };
  const projectId = String(formData.get("projectId") ?? "");
  const progress = Number(formData.get("progress"));
  const status = String(formData.get("status") ?? "in_progress");
  if (!projectId || !Number.isInteger(progress) || progress < 0 || progress > 100) return { success: false, message: "Data progres tidak valid." };
  const allowed = new Set(["scheduled", "in_progress", "revision", "on_hold"]);
  if (!allowed.has(status)) return { success: false, message: "Status proyek tidak valid." };
  const adminDb = createServiceRoleClient();
  const { data: currentProject, error: projectLookupError } = await adminDb
    .from("design_orders")
    .select("status")
    .eq("id", projectId)
    .eq("assigned_designer_id", team.id)
    .maybeSingle();
  if (projectLookupError) return { success: false, message: `Gagal memeriksa penugasan proyek: ${projectLookupError.message}` };
  if (!currentProject) return { success: false, message: "Proyek tidak ditemukan pada penugasan akun ini." };
  if (!["scheduled", "in_progress", "revision", "on_hold"].includes(currentProject.status)) {
    return { success: false, message: "Status proyek ini tidak dapat diubah dari workspace desainer." };
  }
  if (currentProject.status === "revision") {
    const { count: unpaidRevisionInvoices } = await adminDb.from("design_invoices").select("id", { count: "exact", head: true }).eq("project_id", projectId).eq("invoice_type", "revision").in("status", ["unpaid", "proof_submitted", "rejected"]);
    if ((unpaidRevisionInvoices ?? 0) > 0) return { success: false, message: "Revisi tambahan menunggu pembayaran terverifikasi sebelum dikerjakan." };
    const { data: activeRevision } = await adminDb.from("design_revision_requests")
      .select("id")
      .eq("project_id", projectId)
      .in("status", ["submitted", "reviewed"])
      .order("requested_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (activeRevision) {
      const { error: revisionUpdateError } = await adminDb
        .from("design_revision_requests")
        .update({ status: "in_progress" })
        .eq("id", activeRevision.id);
      if (revisionUpdateError) return { success: false, message: `Status revisi belum berhasil diperbarui: ${revisionUpdateError.message}` };
    }
  }
  const { data: updatedProject, error: updateError } = await adminDb.from("design_orders")
    .update({ progress_percent: progress, status, updated_at: new Date().toISOString() })
    .eq("id", projectId)
    .eq("assigned_designer_id", team.id)
    .select("id")
    .maybeSingle();
  if (updateError) {
    if (updateError.code === "42501" || /permission denied/i.test(updateError.message)) {
      return { success: false, message: "Database belum memberikan izin pembaruan progres kepada service role. Terapkan migration izin progres desainer, lalu coba kembali." };
    }
    return { success: false, message: updateError.message };
  }
  if (!updatedProject) return { success: false, message: "Proyek tidak lagi berada pada penugasan akun ini. Muat ulang halaman dan coba kembali." };

  const { error: eventError } = await adminDb.from("design_project_events").insert({
    project_id: projectId,
    event_type: "progress_updated",
    title: "Progres proyek diperbarui",
    description: `Tim desain memperbarui progres menjadi ${progress}% dengan status ${status.replaceAll("_", " ")}.`,
    visible_to_customer: true,
    created_by: user.id,
  });
  revalidatePath("/jasa-desain/desainer");
  revalidatePath("/jasa-desain/desainer/kalender");
  revalidatePath("/jasa-desain/desainer/pengiriman");
  revalidatePath("/jasa-desain/proyek");
  if (eventError) {
    return { success: true, message: `Progres berhasil diperbarui, tetapi riwayat aktivitas belum tercatat: ${eventError.message}` };
  }
  return { success: true, message: "Progres proyek berhasil diperbarui." };
}


export async function requestDesignerWithdrawal(formData: FormData) {
  const context = await getDesignDesignerContext();
  if (!context) return { success: false, message: "Sesi desainer Jasa Desain tidak ditemukan." };

  const amount = Number(formData.get("amount"));
  const bankName = String(formData.get("bankName") ?? "").trim();
  const accountName = String(formData.get("accountName") ?? "").trim();
  const accountNumber = String(formData.get("accountNumber") ?? "").replace(/\D/g, "");

  if (!Number.isSafeInteger(amount) || amount < 10000) return { success: false, message: "Penarikan minimum Rp10.000." };
  if (/(?:dana|ovo|gopay|go\s?pay|shopeepay|linkaja|e-?wallet)/i.test(bankName)) return { success: false, message: "Penarikan hanya diproses ke rekening bank, bukan e-wallet." };
  if (bankName.length < 2 || accountName.length < 3 || accountNumber.length < 6 || accountNumber.length > 30) {
    return { success: false, message: "Lengkapi data rekening dengan benar." };
  }

  const { error } = await context.supabase.rpc("request_design_designer_withdrawal", {
    p_amount: amount,
    p_bank_name: bankName,
    p_account_name: accountName,
    p_account_number: accountNumber,
  });

  if (error) return { success: false, message: error.message };
  revalidatePath("/jasa-desain/desainer/pendapatan");
  revalidatePath("/jasa-desain/admin/pendapatan");
  return { success: true, message: "Pengajuan penarikan berhasil dikirim dan menunggu pemeriksaan admin." };
}
