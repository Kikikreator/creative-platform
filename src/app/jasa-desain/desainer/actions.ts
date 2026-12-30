"use server";

import { revalidatePath } from "next/cache";
import { getDesignDesignerContext } from "@/lib/jasa-desain/auth-server";
import { workflowError } from "@/lib/jasa-desain/project-session";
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
  const { data, error } = await createServiceRoleClient().rpc("design_update_progress_v2", {
    p_project_id: projectId, p_team_id: team.id, p_user_id: user.id,
    p_progress: progress, p_status: status,
  });
  if (error || !data?.success) return { success: false, message: workflowError(error, "Progres belum dapat diperbarui.") };
  revalidatePath("/jasa-desain/desainer");
  revalidatePath("/jasa-desain/desainer/kalender");
  revalidatePath("/jasa-desain/desainer/pengiriman");
  revalidatePath("/jasa-desain/proyek", "layout");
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
