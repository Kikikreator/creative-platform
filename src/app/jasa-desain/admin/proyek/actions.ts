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

  const { data, error } = await context.supabase.rpc("admin_confirm_design_final_delivery", {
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
  revalidatePath("/jasa-desain/admin/hasil-desain");
  revalidatePath("/jasa-desain/desainer");
  revalidatePath("/jasa-desain/desainer/pengiriman");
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
