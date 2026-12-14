"use server";

import { revalidatePath } from "next/cache";
import { getDesignAdminContext } from "@/lib/jasa-desain/auth-server";
import { slugifyDesignName } from "../../catalog-data";

export type CatalogActionResult = {
  success: boolean;
  message: string;
};

export type DesignServiceInput = {
  id?: string;
  name: string;
  slug: string;
  shortDescription: string;
  description: string;
  iconKey: string;
  sortOrder: number;
  isActive: boolean;
};

export type DesignPackageInput = {
  id?: string;
  serviceId: string;
  name: string;
  slug: string;
  description: string;
  price: number;
  outputSummary: string;
  estimatedDays: number;
  freeRevisionCount: number;
  additionalRevisionFee: number;
  deliverableFormats: string[];
  features: string[];
  isFeatured: boolean;
  sortOrder: number;
  isActive: boolean;
};

const allowedIcons = new Set([
  "panels", "image", "megaphone", "palette", "book", "package", "mail", "boxes",
]);

async function getAdminContext() {
  const context = await getDesignAdminContext();
  if (!context) return null;
  return { supabase: context.supabase as any, userId: context.user.id };
}

function cleanList(values: string[]) {
  return Array.from(
    new Set(values.map((value) => value.trim()).filter(Boolean))
  ).slice(0, 20);
}

export async function saveDesignService(
  input: DesignServiceInput
): Promise<CatalogActionResult> {
  const context = await getAdminContext();
  if (!context) return { success: false, message: "Akses admin tidak ditemukan." };

  const name = input.name.trim();
  const slug = slugifyDesignName(input.slug.trim() || name);
  const shortDescription = input.shortDescription.trim();
  const description = input.description.trim();
  const iconKey = allowedIcons.has(input.iconKey) ? input.iconKey : "palette";
  const sortOrder = Number.isFinite(input.sortOrder) ? Math.max(0, Math.floor(input.sortOrder)) : 0;

  if (name.length < 2) return { success: false, message: "Nama layanan minimal 2 karakter." };
  if (!slug) return { success: false, message: "Slug layanan tidak valid." };
  if (shortDescription.length > 180) return { success: false, message: "Deskripsi singkat maksimal 180 karakter." };

  const payload = {
    name,
    slug,
    short_description: shortDescription,
    description,
    icon_key: iconKey,
    sort_order: sortOrder,
    is_active: Boolean(input.isActive),
    updated_at: new Date().toISOString(),
  };

  try {
    const query = input.id
      ? await context.supabase.from("design_services").update(payload).eq("id", input.id)
      : await context.supabase.from("design_services").insert(payload);

    if (query.error) {
      return { success: false, message: query.error.message };
    }
    revalidatePath("/jasa-desain");
    revalidatePath("/jasa-desain/admin/katalog");
    return { success: true, message: "Layanan berhasil disimpan." };
  } catch {
    return { success: false, message: "Layanan belum dapat disimpan. Periksa koneksi database." };
  }
}

export async function setDesignServiceActive(
  id: string,
  isActive: boolean
): Promise<CatalogActionResult> {
  const context = await getAdminContext();
  if (!context) return { success: false, message: "Akses admin tidak ditemukan." };
  if (!id) return { success: false, message: "ID layanan tidak valid." };

  const { error } = await context.supabase
    .from("design_services")
    .update({ is_active: isActive, updated_at: new Date().toISOString() })
    .eq("id", id);

  if (error) return { success: false, message: error.message };
  revalidatePath("/jasa-desain");
  revalidatePath("/jasa-desain/admin/katalog");
  return { success: true, message: isActive ? "Layanan diaktifkan." : "Layanan dinonaktifkan." };
}

export async function saveDesignPackage(
  input: DesignPackageInput
): Promise<CatalogActionResult> {
  const context = await getAdminContext();
  if (!context) return { success: false, message: "Akses admin tidak ditemukan." };

  const name = input.name.trim();
  const slug = slugifyDesignName(input.slug.trim() || name);
  const price = Number(input.price);
  const estimatedDays = Math.floor(Number(input.estimatedDays));
  const freeRevisionCount = Math.floor(Number(input.freeRevisionCount));
  const additionalRevisionFee = Math.floor(Number(input.additionalRevisionFee));
  const sortOrder = Math.floor(Number(input.sortOrder) || 0);
  const formats = cleanList(input.deliverableFormats);
  const features = cleanList(input.features);

  if (!input.serviceId) return { success: false, message: "Pilih layanan untuk paket ini." };
  if (name.length < 2 || !slug) return { success: false, message: "Nama atau slug paket tidak valid." };
  if (!Number.isSafeInteger(price) || price < 0) return { success: false, message: "Harga harus berupa angka rupiah bulat dan tidak negatif." };
  if (!Number.isInteger(estimatedDays) || estimatedDays < 1 || estimatedDays > 365) return { success: false, message: "Estimasi pengerjaan harus 1–365 hari." };
  if (!Number.isInteger(freeRevisionCount) || freeRevisionCount < 0 || freeRevisionCount > 50) return { success: false, message: "Jumlah revisi gratis harus 0–50." };
  if (!Number.isSafeInteger(additionalRevisionFee) || additionalRevisionFee < 0) return { success: false, message: "Biaya revisi tambahan harus berupa rupiah bulat dan tidak negatif." };
  if (!input.outputSummary.trim()) return { success: false, message: "Ringkasan output wajib diisi." };

  const payload = {
    service_id: input.serviceId,
    name,
    slug,
    description: input.description.trim(),
    price,
    output_summary: input.outputSummary.trim(),
    estimated_days: estimatedDays,
    free_revision_count: freeRevisionCount,
    additional_revision_fee: additionalRevisionFee,
    deliverable_formats: formats,
    features,
    is_featured: Boolean(input.isFeatured),
    sort_order: Number.isFinite(sortOrder) ? Math.max(0, sortOrder) : 0,
    is_active: Boolean(input.isActive),
    updated_at: new Date().toISOString(),
  };

  try {
    const query = input.id
      ? await context.supabase.from("design_packages").update(payload).eq("id", input.id).select("id,free_revision_count").maybeSingle()
      : await context.supabase.from("design_packages").insert(payload).select("id,free_revision_count").single();

    if (query.error) return { success: false, message: query.error.message };
    if (!query.data) {
      return { success: false, message: "Paket tidak tersimpan. Baris paket tidak ditemukan atau akses database menolak perubahan." };
    }
    if (Number(query.data.free_revision_count) !== freeRevisionCount) {
      return { success: false, message: `Nilai revisi tidak cocok. Form berisi ${freeRevisionCount}, tetapi database menyimpan ${query.data.free_revision_count}. Periksa izin dan kolom paket.` };
    }
    revalidatePath("/jasa-desain");
    revalidatePath("/jasa-desain/layanan", "page");
    revalidatePath("/jasa-desain/layanan/[slug]", "page");
    revalidatePath("/jasa-desain/pesan", "page");
    revalidatePath("/jasa-desain/admin/katalog");
    return { success: true, message: `Paket harga berhasil disimpan. Database mengonfirmasi ${freeRevisionCount} revisi gratis.` };
  } catch {
    return { success: false, message: "Paket belum dapat disimpan. Periksa koneksi database." };
  }
}

export async function setDesignPackageActive(
  id: string,
  isActive: boolean
): Promise<CatalogActionResult> {
  const context = await getAdminContext();
  if (!context) return { success: false, message: "Akses admin tidak ditemukan." };
  if (!id) return { success: false, message: "ID paket tidak valid." };

  const { error } = await context.supabase
    .from("design_packages")
    .update({ is_active: isActive, updated_at: new Date().toISOString() })
    .eq("id", id);

  if (error) return { success: false, message: error.message };
  revalidatePath("/jasa-desain");
  revalidatePath("/jasa-desain/admin/katalog");
  return { success: true, message: isActive ? "Paket diaktifkan." : "Paket dinonaktifkan." };
}
