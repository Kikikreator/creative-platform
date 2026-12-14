"use server";

import { revalidatePath } from "next/cache";
import { getDesignAdminContext } from "@/lib/jasa-desain/auth-server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export async function moderateTestimonial(formData: FormData) {
  const context = await getDesignAdminContext();
  if (!context) return;
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!id || !["published", "rejected"].includes(status)) return;
  const db = createServiceRoleClient();
  const { error } = await db.from("design_testimonials").update({
    status,
    moderated_at: new Date().toISOString(),
    moderated_by: context.user.id,
  }).eq("id", id).eq("status", "pending");
  if (error) throw new Error("Moderasi testimoni gagal disimpan.");
  revalidatePath("/jasa-desain/admin/testimoni");
  revalidatePath("/jasa-desain/testimoni");
  revalidatePath("/jasa-desain");
}

function parseSubmittedDate(value: string) {
  const date = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const timestamp = new Date(`${date}T12:00:00+07:00`);
  if (Number.isNaN(timestamp.getTime())) return null;
  const normalized = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(timestamp);
  return normalized === date ? timestamp.toISOString() : null;
}

function readManualTestimonial(formData: FormData) {
  return {
    customerName: String(formData.get("customerName") ?? "").trim().slice(0, 120),
    customerCity: String(formData.get("customerCity") ?? "").trim().slice(0, 100),
    serviceName: String(formData.get("serviceName") ?? "").trim().slice(0, 160),
    rating: Number(formData.get("rating")),
    testimonial: String(formData.get("testimonial") ?? "").trim(),
    submittedAt: parseSubmittedDate(String(formData.get("submittedDate") ?? "")),
    consentConfirmed: formData.get("consentConfirmed") === "on",
  };
}

function validateManualTestimonial(input: ReturnType<typeof readManualTestimonial>) {
  if (input.customerName.length < 2) return "Nama pelanggan minimal 2 karakter.";
  if (input.customerCity.length < 2) return "Daerah pelanggan wajib diisi.";
  if (input.serviceName.length < 2) return "Jenis desain yang dipesan wajib diisi.";
  if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5) return "Rating harus antara 1 sampai 5 bintang.";
  if (input.testimonial.length < 20 || input.testimonial.length > 1200) return "Testimoni harus berisi 20 sampai 1.200 karakter.";
  if (!input.submittedAt) return "Tanggal testimoni tidak valid. Pilih tanggal yang benar.";
  if (!input.consentConfirmed) return "Konfirmasi persetujuan pelanggan untuk publikasi terlebih dahulu.";
  return null;
}

export async function createManualTestimonial(formData: FormData) {
  const context = await getDesignAdminContext();
  if (!context) return { success: false, message: "Sesi admin Jasa Desain tidak ditemukan." };

  const input = readManualTestimonial(formData);
  const validationError = validateManualTestimonial(input);
  if (validationError) return { success: false, message: validationError };

  const db = createServiceRoleClient();
  const { error: insertError } = await db.from("design_testimonials").insert({
    project_id: null,
    customer_name: input.customerName,
    customer_city: input.customerCity,
    service_name_snapshot: input.serviceName,
    rating: input.rating,
    testimonial: input.testimonial,
    submitted_at: input.submittedAt,
    status: "published",
    source: "admin_manual",
    consent_confirmed_at: new Date().toISOString(),
    created_by_admin: context.user.id,
    moderated_at: new Date().toISOString(),
    moderated_by: context.user.id,
  });

  if (insertError) {
    console.error("Manual design testimonial insert failed:", insertError.message);
    return { success: false, message: "Testimoni belum dapat disimpan. Pastikan migration testimoni manual terbaru sudah diterapkan." };
  }

  revalidatePath("/jasa-desain/admin/testimoni");
  revalidatePath("/jasa-desain/testimoni");
  revalidatePath("/jasa-desain");
  return { success: true, message: `Testimoni ${input.customerName} berhasil ditambahkan dan langsung ditampilkan di halaman publik.` };
}

export async function updateManualTestimonial(formData: FormData) {
  const context = await getDesignAdminContext();
  if (!context) return { success: false, message: "Sesi admin Jasa Desain tidak ditemukan." };

  const id = String(formData.get("id") ?? "").trim();
  if (!id) return { success: false, message: "ID testimoni tidak ditemukan." };

  const input = readManualTestimonial(formData);
  const validationError = validateManualTestimonial(input);
  if (validationError) return { success: false, message: validationError };

  const db = createServiceRoleClient();
  const { data, error } = await db.from("design_testimonials").update({
    customer_name: input.customerName,
    customer_city: input.customerCity,
    service_name_snapshot: input.serviceName,
    rating: input.rating,
    testimonial: input.testimonial,
    submitted_at: input.submittedAt,
    consent_confirmed_at: new Date().toISOString(),
    moderated_at: new Date().toISOString(),
    moderated_by: context.user.id,
  }).eq("id", id).eq("source", "admin_manual").select("id").maybeSingle();

  if (error || !data) {
    console.error("Manual design testimonial update failed:", error?.message ?? "Record not found or not manually created");
    return { success: false, message: "Testimoni tidak dapat diperbarui. Pastikan data tersebut merupakan testimoni input manual." };
  }

  revalidatePath("/jasa-desain/admin/testimoni");
  revalidatePath("/jasa-desain/testimoni");
  revalidatePath("/jasa-desain");
  return { success: true, message: `Testimoni ${input.customerName} berhasil diperbarui.` };
}

export async function deleteManualTestimonial(id: string) {
  const context = await getDesignAdminContext();
  if (!context) return { success: false, message: "Sesi admin Jasa Desain tidak ditemukan." };
  const testimonialId = id.trim();
  if (!testimonialId) return { success: false, message: "ID testimoni tidak valid." };

  const db = createServiceRoleClient();
  const { data, error } = await db.from("design_testimonials")
    .delete()
    .eq("id", testimonialId)
    .eq("source", "admin_manual")
    .select("id")
    .maybeSingle();

  if (error || !data) {
    console.error("Manual design testimonial delete failed:", error?.message ?? "Record not found or not manually created");
    return { success: false, message: "Testimoni tidak dapat dihapus. Hanya testimoni input manual yang dapat dihapus dari menu ini." };
  }

  revalidatePath("/jasa-desain/admin/testimoni");
  revalidatePath("/jasa-desain/testimoni");
  revalidatePath("/jasa-desain");
  return { success: true, message: "Testimoni manual berhasil dihapus." };
}
