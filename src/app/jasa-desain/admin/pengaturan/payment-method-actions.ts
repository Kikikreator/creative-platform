"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getDesignAdminContext } from "@/lib/jasa-desain/auth-server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

// Keep the multipart Server Action comfortably below Next's default 1 MB limit.
const maxQrBytes = 750 * 1024;
const extensions: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function imageSignatureMatches(bytes: Uint8Array, mime: string) {
  if (mime === "image/png") {
    return bytes.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((value, index) => bytes[index] === value);
  }
  if (mime === "image/jpeg") return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mime === "image/webp") {
    return bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  }
  return false;
}

export async function updateDesignPaymentMethod(formData: FormData): Promise<{ success: boolean; message: string }> {
  const context = await getDesignAdminContext();
  if (!context) return { success: false, message: "Akses admin Jasa Desain tidak ditemukan." };

  const methodId = String(formData.get("methodId") ?? "").trim();
  const version = String(formData.get("version") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const bankName = String(formData.get("bankName") ?? "").trim();
  const accountName = String(formData.get("accountName") ?? "").trim();
  const accountNumber = String(formData.get("accountNumber") ?? "").trim();
  const instructions = String(formData.get("instructions") ?? "").trim();
  const image = formData.get("qrImage");

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(methodId) || !version || Number.isNaN(Date.parse(version))) {
    return { success: false, message: "Metode pembayaran tidak valid. Muat ulang halaman." };
  }
  if (!name || !bankName || name.length > 100 || bankName.length > 100 || accountName.length > 120 || accountNumber.length > 64 || instructions.length > 1000) {
    return { success: false, message: "Lengkapi nama metode dan bank/penyedia. Pastikan panjang setiap isian sesuai batas." };
  }

  let uploadedPath: string | null = null;
  try {
    const db = createServiceRoleClient();
    const { data: existing, error: lookupError } = await db
      .from("design_payment_methods")
      .select("id,bank_name,qr_image_path,updated_at")
      .eq("id", methodId)
      .eq("is_active", true)
      .maybeSingle();

    if (lookupError || !existing) return { success: false, message: "Metode pembayaran tidak ditemukan atau belum dapat dibaca." };
    if (existing.updated_at !== version) return { success: false, message: "Metode sudah diubah di sesi lain. Muat ulang halaman sebelum mengedit lagi." };

    const isQr = Boolean(existing.qr_image_path) || String(existing.bank_name ?? "").trim().toLowerCase() === "qris";
    const hasNewImage = image instanceof File && image.size > 0;
    if (!isQr && !accountNumber) return { success: false, message: "Nomor rekening wajib diisi untuk metode transfer bank." };
    if (isQr && !existing.qr_image_path && !hasNewImage) return { success: false, message: "Pilih gambar QRIS untuk metode pembayaran ini." };
    if (hasNewImage) {
      if (!isQr) return { success: false, message: "Gambar QR hanya dapat diganti pada metode QRIS." };
      if (image.size > maxQrBytes || !extensions[image.type]) return { success: false, message: "Gambar QRIS harus JPG, PNG, atau WEBP dengan ukuran maksimal 750 KB." };
      const bytes = new Uint8Array(await image.arrayBuffer());
      if (!imageSignatureMatches(bytes, image.type)) return { success: false, message: "Isi gambar QRIS tidak sesuai dengan format file." };

      // Use a new object under a dedicated prefix. Never overwrite existing
      // QR images (including any that may be shared with Kelas Desain).
      const path = `jasa-desain/${methodId}/${randomUUID()}.${extensions[image.type]}`;
      const { error: uploadError } = await db.storage.from("payment-methods").upload(path, bytes, {
        contentType: image.type, upsert: false, cacheControl: "3600",
      });
      if (uploadError) {
        console.error("QRIS Jasa Desain upload failed:", uploadError.message);
        return { success: false, message: "Gambar QRIS belum dapat diunggah. Metode pembayaran lama tetap tersimpan." };
      }
      uploadedPath = path;
    }

    // Keep IDs, codes, active statuses and payment history unchanged.
    // Compare-and-set prevents another admin's update from being overwritten.
    const { data: updated, error: saveError } = await db.from("design_payment_methods")
      .update({
        name,
        bank_name: bankName,
        account_name: accountName || null,
        account_number: accountNumber || null,
        instructions: instructions || null,
        qr_image_path: uploadedPath ?? existing.qr_image_path,
        updated_at: new Date().toISOString(),
      })
      .eq("id", methodId)
      .eq("is_active", true)
      .eq("updated_at", version)
      .select("id")
      .maybeSingle();

    if (saveError || !updated) {
      // Only remove our new object on a confirmed no-row result. On a
      // network/database error, keep it in case the write actually committed.
      if (!saveError && uploadedPath) await db.storage.from("payment-methods").remove([uploadedPath]);
      if (saveError) console.error("Design payment method update failed:", saveError.message);
      return { success: false, message: "Perubahan belum tersimpan. Muat ulang halaman dan coba lagi." };
    }

    revalidatePath("/jasa-desain/admin/pengaturan");
    revalidatePath("/jasa-desain/proyek", "layout");
    return { success: true, message: "Metode pembayaran Jasa Desain berhasil diperbarui." };
  } catch (error) {
    // Do not remove an uploaded object in an ambiguous network failure:
    // the database might already point to it.
    console.error("Design payment method edit failed:", error instanceof Error ? error.message : "Unknown error");
    return { success: false, message: "Hasil penyimpanan belum dapat dipastikan. Muat ulang halaman untuk memeriksa data yang tersimpan." };
  }
}
