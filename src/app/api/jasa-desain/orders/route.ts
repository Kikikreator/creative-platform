import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { getClientIp, normalizeWhatsApp, sha256, validIsoDate } from "@/lib/jasa-desain/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STORAGE_BUCKET = "design-project-private";
const MAX_FILES = 5;
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_TOTAL_SIZE = 25 * 1024 * 1024;
const allowedExtensions: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};
const requiredBriefKeys: Record<string, string[]> = {
  "social-media-design": ["platform", "content_type", "content_theme", "content"],
  "poster-flyer": ["event_name", "event_type", "content"],
  "banner-spanduk": ["media_type", "size", "content"],
  "logo-branding": ["brand_name", "industry", "brand_personality"],
  "brosur-katalog": ["format", "products"],
  "packaging-label": ["product_name", "packaging_type", "product_details", "mandatory_info"],
  "undangan-digital": ["event_type", "hosts", "event_date", "event_location"],
};

type ReferenceUploadInput = {
  path: string;
  originalName: string;
  mimeType: string;
  fileSize: number;
};
type UploadedReference = {
  original_name: string;
  storage_path: string;
  mime_type: string;
  file_size: number;
};

function cleanLinks(value: unknown) {
  if (!Array.isArray(value)) return [] as string[];
  return value.slice(0, 5).flatMap((item) => {
    if (typeof item !== "string") return [];
    try {
      const url = new URL(item.trim());
      return ["http:", "https:"].includes(url.protocol) ? [url.toString()] : [];
    } catch {
      return [];
    }
  });
}

function cleanBrief(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {} as Record<string, string>;
  const entries = Object.entries(value as Record<string, unknown>).slice(0, 24);
  const result: Record<string, string> = {};
  for (const [key, item] of entries) {
    if (!/^[a-z0-9_]{1,64}$/i.test(key) || typeof item !== "string") continue;
    const cleaned = item.trim().slice(0, 3000);
    if (cleaned) result[key] = cleaned;
  }
  return result;
}

function safeOriginalName(name: string) {
  return name.replace(/[\\/]/g, "_").replace(/[^a-zA-Z0-9._-]+/g, "_").slice(-120) || "referensi";
}

function hasValidSignature(type: string, bytes: Uint8Array) {
  if (type === "image/jpeg") return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === "image/png") return bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
  if (type === "image/webp") return bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  if (type === "application/pdf") return bytes.length >= 5 && String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-";
  return false;
}

function parseReferenceUploads(value: unknown): ReferenceUploadInput[] | null {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > MAX_FILES) return null;
  const result: ReferenceUploadInput[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") return null;
    const record = item as Record<string, unknown>;
    if (typeof record.path !== "string" || typeof record.originalName !== "string" || typeof record.mimeType !== "string") return null;
    const fileSize = Number(record.fileSize);
    if (!Number.isInteger(fileSize) || fileSize < 1 || fileSize > MAX_FILE_SIZE) return null;
    if (!allowedExtensions[record.mimeType]) return null;
    result.push({ path: record.path, originalName: record.originalName.slice(0, 180), mimeType: record.mimeType, fileSize });
  }
  return result;
}

async function cleanupBatch(db: ReturnType<typeof createServiceRoleClient>, batchId: string) {
  const folder = `order-pending/${batchId}`;
  const { data } = await db.storage.from(STORAGE_BUCKET).list(folder, { limit: 20 });
  const paths = (data ?? []).filter((item) => item.name).map((item) => `${folder}/${item.name}`);
  if (paths.length) await db.storage.from(STORAGE_BUCKET).remove(paths);
}

function validBatchId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export async function POST(request: Request) {
  let db: ReturnType<typeof createServiceRoleClient> | null = null;
  let batchId: string | null = null;
  const movedPaths: string[] = [];
  let createdRequestId: string | null = null;

  try {
    db = createServiceRoleClient();
    const { data: serviceSettings, error: serviceSettingsError } = await db
      .from("design_service_settings")
      .select("accepting_orders")
      .eq("id", true)
      .maybeSingle();
    if (serviceSettingsError) {
      console.error("Jasa desain order setting check failed:", serviceSettingsError.message);
      return NextResponse.json({ error: "Pengaturan penerimaan pesanan belum dapat diperiksa. Silakan hubungi admin." }, { status: 503 });
    }
    if (serviceSettings?.accepting_orders === false) {
      return NextResponse.json({ error: "Penerimaan pesanan sedang ditutup sementara. Silakan coba kembali setelah admin membuka pemesanan." }, { status: 403 });
    }

    const ipHash = sha256(getClientIp(request));
    const windowStart = new Date(Date.now() - 30 * 60 * 1000).toISOString();
    const { count: recentRequests, error: rateError } = await db
      .from("design_order_requests")
      .select("id", { count: "exact", head: true })
      .eq("submission_ip_hash", ipHash)
      .gte("created_at", windowStart);

    if (rateError) {
      const databaseCode = String(rateError.code ?? "");
      console.error("Jasa desain request rate check failed:", databaseCode, rateError.message);
      const schemaNotReady = ["42P01", "42703", "PGRST204", "PGRST205"].includes(databaseCode);
      return NextResponse.json({
        error: schemaNotReady
          ? "Database pemesanan Jasa Desain belum lengkap. Admin perlu menjalankan migration orders_portal dan order_references di Supabase sebelum pesanan dapat dikirim."
          : "Pemeriksaan keamanan pemesanan gagal. Admin perlu memeriksa koneksi dan izin database Jasa Desain.",
      }, { status: 503 });
    }
    if ((recentRequests ?? 0) >= 5) {
      return NextResponse.json({ error: "Terlalu banyak permintaan dari jaringan ini. Coba kembali beberapa saat lagi." }, { status: 429 });
    }

    const body = await request.json() as Record<string, unknown>;
    const customerName = String(body.customerName ?? "").trim().slice(0, 120);
    const customerCity = String(body.customerCity ?? "").trim().slice(0, 100);
    const whatsapp = String(body.whatsapp ?? "").trim().slice(0, 32);
    const whatsappNormalized = normalizeWhatsApp(whatsapp);
    const email = String(body.email ?? "").trim().slice(0, 160);
    const businessName = String(body.businessName ?? "").trim().slice(0, 160);
    const serviceId = String(body.serviceId ?? "").trim();
    const customCategory = String(body.customCategory ?? "").trim().slice(0, 120);
    const packageId = body.packageId ? String(body.packageId) : null;
    const pricingMode = body.pricingMode === "custom" ? "custom" : "fixed";
    const isFreeCustom = pricingMode === "custom" && !serviceId && customCategory.length >= 2;
    const preferredStartDateValue = String(body.preferredStartDate ?? "").trim();
    const preferredStartDate = preferredStartDateValue && validIsoDate(preferredStartDateValue) ? preferredStartDateValue : null;
    const publicCalendarOptIn = body.publicCalendarOptIn === true;
    const brief = cleanBrief(body.brief);
    const briefJson = JSON.stringify(brief);
    const referenceLinks = cleanLinks(body.referenceLinks);
    const referenceUploads = parseReferenceUploads(body.referenceUploads);
    batchId = validBatchId(body.uploadBatchId) ? body.uploadBatchId : null;

    if (customerName.length < 2) return NextResponse.json({ error: "Nama pemesan minimal 2 karakter." }, { status: 400 });
    if (customerCity.length < 2) return NextResponse.json({ error: "Asal atau domisili wajib diisi." }, { status: 400 });
    if (whatsappNormalized.length < 10 || whatsappNormalized.length > 15) return NextResponse.json({ error: "Nomor WhatsApp tidak valid." }, { status: 400 });
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: "Format email tidak valid." }, { status: 400 });
    if (!serviceId && !isFreeCustom) {
      return NextResponse.json({ error: "Layanan desain wajib dipilih atau tuliskan jenis desain custom." }, { status: 400 });
    }
    if (briefJson.length > 16000) return NextResponse.json({ error: "Brief terlalu panjang. Ringkas informasi desain terlebih dahulu." }, { status: 400 });
    if (preferredStartDateValue && !preferredStartDate) return NextResponse.json({ error: "Tanggal mulai yang dipilih tidak valid." }, { status: 400 });
    const preferredCompletionDate = brief.preferred_completion_date;
    if (preferredCompletionDate && !validIsoDate(preferredCompletionDate)) return NextResponse.json({ error: "Target selesai yang dipilih tidak valid." }, { status: 400 });
    if (preferredStartDate && preferredCompletionDate && preferredCompletionDate < preferredStartDate) {
      return NextResponse.json({ error: "Target selesai tidak boleh sebelum target mulai." }, { status: 400 });
    }
    if (pricingMode === "fixed" && !packageId) return NextResponse.json({ error: "Paket desain wajib dipilih." }, { status: 400 });
    if (!referenceUploads) return NextResponse.json({ error: "Daftar file referensi tidak valid." }, { status: 400 });
    if (referenceUploads.length && !batchId) return NextResponse.json({ error: "Sesi unggah referensi tidak ditemukan. Unggah ulang file referensi." }, { status: 400 });
    if (!referenceUploads.length && body.uploadBatchId) return NextResponse.json({ error: "Sesi unggah referensi tidak valid." }, { status: 400 });
    const totalFileSize = referenceUploads.reduce((total, file) => total + file.fileSize, 0);
    if (totalFileSize > MAX_TOTAL_SIZE) return NextResponse.json({ error: "Total ukuran seluruh file referensi maksimal 25 MB." }, { status: 400 });

    let service: { id: string; name: string; slug: string; is_active: boolean } | null = null;
    if (serviceId) {
      const { data, error: serviceError } = await db
        .from("design_services")
        .select("id,name,slug,is_active")
        .eq("id", serviceId)
        .eq("is_active", true)
        .maybeSingle();
      if (serviceError || !data) return NextResponse.json({ error: "Layanan tidak tersedia. Silakan muat ulang katalog." }, { status: 400 });
      service = data as { id: string; name: string; slug: string; is_active: boolean };
    }

    if (isFreeCustom) {
      if (!String(brief.kebutuhan_custom ?? "").trim() || !String(brief.purpose ?? "").trim()) {
        return NextResponse.json({ error: "Lengkapi rincian kebutuhan dan tujuan desain custom terlebih dahulu." }, { status: 400 });
      }
      brief.kategori_custom = customCategory;
    } else if (service) {
      const requiredKeys = [...(requiredBriefKeys[service.slug] ?? [])];
      if (service.slug === "social-media-design" && brief.visual_style === "Lainnya / tulis sendiri") {
        requiredKeys.push("visual_style_custom");
      }
      const missingBriefKey = requiredKeys.find((key) => !String(brief[key] ?? "").trim());
      if (missingBriefKey) return NextResponse.json({ error: "Lengkapi seluruh pertanyaan wajib pada brief desain." }, { status: 400 });
    }

    if (referenceUploads.length && batchId) {
      const expectedPrefix = `order-pending/${batchId}/`;
      if (referenceUploads.some((file) => !file.path.startsWith(expectedPrefix) || file.path.includes(".."))) {
        return NextResponse.json({ error: "Lokasi file referensi tidak valid. Unggah ulang file referensi." }, { status: 400 });
      }
    }

    let selectedPackage: Record<string, unknown> | null = null;
    if (pricingMode === "fixed" && packageId) {
      const { data, error } = await db
        .from("design_packages")
        .select("id,service_id,name,price,output_summary,estimated_days,free_revision_count,additional_revision_fee,is_active")
        .eq("id", packageId)
        .eq("service_id", serviceId)
        .eq("is_active", true)
        .maybeSingle();
      if (error || !data) return NextResponse.json({ error: "Paket tidak tersedia untuk layanan ini." }, { status: 400 });
      selectedPackage = data as Record<string, unknown>;
    }

    const payload = {
      service_id: service?.id ?? null,
      package_id: selectedPackage?.id ?? null,
      pricing_mode: pricingMode,
      service_name_snapshot: isFreeCustom ? customCategory : (service?.name ?? "Desain Custom"),
      package_name_snapshot: selectedPackage?.name ?? (isFreeCustom ? "Desain Custom" : "Custom Quotation"),
      price_snapshot: selectedPackage?.price ?? null,
      output_summary_snapshot: selectedPackage?.output_summary ?? "Menunggu penawaran admin",
      estimated_days_snapshot: selectedPackage?.estimated_days ?? 0,
      free_revision_count_snapshot: selectedPackage?.free_revision_count ?? 0,
      additional_revision_fee_snapshot: selectedPackage?.additional_revision_fee ?? 0,
      customer_name: customerName,
      customer_city: customerCity,
      whatsapp_number: whatsapp,
      whatsapp_normalized: whatsappNormalized,
      customer_email: email || null,
      business_name: businessName || null,
      brief,
      reference_links: referenceLinks,
      reference_files: [],
      preferred_start_date: preferredStartDate,
      public_calendar_opt_in: publicCalendarOptIn,
      preferred_designer_id: null,
      submission_ip_hash: ipHash,
      status: "submitted",
    };

    let { data: created, error: insertError } = await db
      .from("design_order_requests")
      .insert(payload)
      .select("id,request_no,created_at")
      .single();

    // Fallback aman jika kolom service_id di database masih NOT NULL
    if (insertError && isFreeCustom && String(insertError.code ?? "") === "23502") {
      const { data: fallbackService } = await db
        .from("design_services")
        .select("id")
        .eq("is_active", true)
        .order("sort_order", { ascending: true })
        .limit(1)
        .maybeSingle();

      if (fallbackService?.id) {
        const retry = await db
          .from("design_order_requests")
          .insert({ ...payload, service_id: fallbackService.id })
          .select("id,request_no,created_at")
          .single();
        created = retry.data;
        insertError = retry.error;
      }
    }

    if (insertError || !created) {
      console.error("Jasa desain order request insert failed:", insertError?.message);
      if (batchId) await cleanupBatch(db, batchId);
      return NextResponse.json({ error: "Permintaan belum dapat disimpan. Pastikan migration pemesanan terbaru sudah dijalankan." }, { status: 500 });
    }
    createdRequestId = created.id;

    const uploadedReferences: UploadedReference[] = [];
    for (const upload of referenceUploads) {
      const { data: blob, error: downloadError } = await db.storage.from(STORAGE_BUCKET).download(upload.path);
      if (downloadError || !blob) throw new Error("File referensi belum berhasil diunggah. Periksa koneksi lalu kirim ulang.");
      if (blob.size !== upload.fileSize || blob.size > MAX_FILE_SIZE) throw new Error("Ukuran file referensi tidak sesuai. Unggah ulang file tersebut.");
      if (blob.type && blob.type !== upload.mimeType) throw new Error("Tipe file referensi tidak sesuai. Unggah ulang file tersebut.");
      const bytes = new Uint8Array(await blob.arrayBuffer());
      if (!hasValidSignature(upload.mimeType, bytes)) throw new Error("Isi salah satu file referensi tidak sesuai dengan formatnya.");

      const extension = allowedExtensions[upload.mimeType];
      const finalPath = `order-requests/${created.id}/${randomUUID()}.${extension}`;
      const { error: moveError } = await db.storage.from(STORAGE_BUCKET).move(upload.path, finalPath);
      if (moveError) throw new Error("File referensi belum dapat dipindahkan ke penyimpanan pesanan.");
      movedPaths.push(finalPath);
      uploadedReferences.push({
        original_name: safeOriginalName(upload.originalName),
        storage_path: finalPath,
        mime_type: upload.mimeType,
        file_size: blob.size,
      });
    }

    if (uploadedReferences.length) {
      const { error: updateError } = await db.from("design_order_requests")
        .update({ reference_files: uploadedReferences, updated_at: new Date().toISOString() })
        .eq("id", created.id);
      if (updateError) throw new Error("File referensi tersimpan, tetapi metadata pesanan belum dapat diperbarui.");
    }

    if (batchId) await cleanupBatch(db, batchId);

    return NextResponse.json({
      success: true,
      requestNo: created.request_no,
      message: "Permintaan desain berhasil disimpan. Konfirmasikan melalui WhatsApp agar admin dapat memeriksa brief dan kebutuhanmu.",
    }, { status: 201 });
  } catch (error) {
    console.error("Jasa desain order request error:", error);
    if (db && movedPaths.length) await db.storage.from(STORAGE_BUCKET).remove(movedPaths);
    if (db && createdRequestId) await db.from("design_order_requests").delete().eq("id", createdRequestId);
    if (db && batchId) await cleanupBatch(db, batchId);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Terjadi kendala saat mengirim pesanan." }, { status: 500 });
  }
}
