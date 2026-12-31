"use server";

import { revalidatePath } from "next/cache";
import { getDesignAdminContext } from "@/lib/jasa-desain/auth-server";

export async function setProjectPublicCalendarVisibility(projectId: string, visible: boolean) {
  const context = await getDesignAdminContext();
  if (!context) return { success: false, message: "Sesi admin Jasa Desain tidak ditemukan." };
  if (!projectId) return { success: false, message: "Proyek tidak valid." };
  const { error } = await context.supabase.from("design_orders")
    .update({ public_calendar_opt_in: visible })
    .eq("id", projectId);
  if (error) return { success: false, message: "Pengaturan kalender publik gagal disimpan. Pastikan migration kalender terbaru sudah diterapkan." };
  revalidatePath("/jasa-desain/admin/proyek");
  revalidatePath("/jasa-desain/kalender");
  return { success: true, message: visible ? "Proyek diizinkan tampil pada kalender publik." : "Proyek disembunyikan dari kalender publik." };
}

export async function confirmProjectFinalDelivery(projectId: string) {
  const context = await getDesignAdminContext();
  if (!context) return { success: false, message: "Sesi admin Jasa Desain tidak ditemukan." };
  const id = String(projectId ?? "").trim();
  if (!id) return { success: false, message: "Proyek tidak valid." };

  const { data, error } = await context.supabase.rpc("design_confirm_final_delivery_v2", {
    p_project_id: id,
  });
  if (error) {
    return {
      success: false,
      message: error.message || "Konfirmasi pengiriman file final belum berhasil.",
    };
  }

  const result = data as { already_completed?: boolean; released_earnings?: number; released_amount?: number } | null;
  revalidatePath("/jasa-desain/admin");
  revalidatePath("/jasa-desain/admin/proyek");
  revalidatePath("/jasa-desain/admin/pesanan");
  revalidatePath("/jasa-desain/admin/pendapatan");
  revalidatePath("/jasa-desain/admin/analisis");
  revalidatePath("/jasa-desain/admin/invoice");
  revalidatePath("/jasa-desain/desainer");

  revalidatePath("/jasa-desain/desainer/pendapatan");
  revalidatePath("/jasa-desain/proyek");
  revalidatePath("/jasa-desain/proyek/pembayaran");
  revalidatePath("/jasa-desain/proyek/testimoni");
  revalidatePath("/jasa-desain/kalender");

  if (result?.already_completed) {
    return { success: true, message: "Proyek ini sudah berstatus selesai." };
  }

  const releasedCount = Number(result?.released_earnings ?? 0);
  const releasedAmount = Number(result?.released_amount ?? 0);
  const amountLabel = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(releasedAmount);
  return {
    success: true,
    message: releasedCount > 0
      ? `Proyek selesai. Fee desainer sebesar ${amountLabel} sudah masuk ke saldo tersedia desainer.`
      : "Proyek selesai. Status fee desainer sudah diperiksa dan saldo tersedia mengikuti pencatatan pendapatan.",
  };
}

export async function confirmClientAccAndIssueFinal(projectId: string, fee = 0, note = "") {
  const context = await getDesignAdminContext();
  if (!context) return { success: false, message: "Sesi admin Jasa Desain tidak ditemukan." };
  if (!projectId || !Number.isSafeInteger(fee) || fee < 0 || fee > 1000000000000 || typeof note !== "string" || note.length > 2000) return { success: false, message: "Data tagihan tidak valid." };
  const { data, error } = await context.supabase.rpc("design_issue_final_v3", {
    p_project_id: projectId, p_additional_revision_fee: fee, p_revision_note: note.trim() || null,
  });
  if (error || !data?.success) return { success: false, message: error?.message || "Konfirmasi ACC belum berhasil." };
  for (const path of ["/jasa-desain/admin", "/jasa-desain/admin/proyek", "/jasa-desain/admin/invoice", "/jasa-desain/admin/pesanan", "/jasa-desain/desainer", "/jasa-desain/proyek"]) revalidatePath(path);
  revalidatePath("/jasa-desain/proyek", "layout");
  return { success: true, message: String(data.message ?? "ACC berhasil dikonfirmasi.") };
}
