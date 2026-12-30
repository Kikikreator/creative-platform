import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { createDesignServerClient } from "@/lib/jasa-desain/auth-server";
import { workflowError } from "@/lib/jasa-desain/project-session";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_FILE_SIZE = 25 * 1024 * 1024;
const previewExtensions = new Set(["jpg", "jpeg", "png", "webp", "pdf"]);
const mimeByExtension: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  pdf: "application/pdf",
};

function extensionOf(name: string) {
  return name.includes(".") ? name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") ?? "" : "";
}

function hasExpectedSignature(extension: string, bytes: Buffer) {
  if (extension === "jpg" || extension === "jpeg") return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (extension === "png") return bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (extension === "webp") return bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
  if (extension === "pdf") return bytes.toString("latin1", 0, Math.min(bytes.length, 1024)).includes("%PDF-");
  return true;
}

export async function GET() {
  return NextResponse.json(
    { error: "Pengiriman file final dilakukan admin melalui WhatsApp, bukan melalui workspace desainer." },
    { status: 403, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  const supabase = await createDesignServerClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return NextResponse.json({ error: "Silakan login sebagai desainer." }, { status: 401 });

  const { data: team } = await supabase.from("design_team_members")
    .select("id")
    .eq("auth_user_id", user.id)
    .eq("is_active", true)
    .maybeSingle();
  if (!team) return NextResponse.json({ error: "Akun ini belum terdaftar sebagai desainer aktif." }, { status: 403 });

  try {
    const form = await request.formData();
    const projectId = String(form.get("projectId") ?? "").trim();
    const category = String(form.get("category") ?? "preview");
    const file = form.get("file");

    if (category !== "preview") {
      return NextResponse.json({ error: "Desainer hanya dapat mengunggah preview. File final dikirim admin melalui WhatsApp." }, { status: 403 });
    }
    if (!projectId || !(file instanceof File)) {
      return NextResponse.json({ error: "Data unggahan tidak valid. Pilih file terlebih dahulu." }, { status: 400 });
    }

    const extension = extensionOf(file.name);
    if (!previewExtensions.has(extension)) {
      return NextResponse.json({ error: "Preview hanya menerima JPG, JPEG, PNG, WEBP, atau PDF." }, { status: 400 });
    }
    if (file.size < 1 || file.size > MAX_FILE_SIZE) {
      return NextResponse.json({ error: "Ukuran file harus lebih dari 0 dan maksimal 25 MB." }, { status: 400 });
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    if (!hasExpectedSignature(extension, bytes)) {
      return NextResponse.json({ error: "Isi file tidak sesuai dengan format ekstensi. Pilih file yang benar, lalu coba kembali." }, { status: 400 });
    }

    const db = createServiceRoleClient();
    const { data: project } = await db.from("design_orders")
      .select("id,project_code,status,assigned_designer_id,updated_at")
      .eq("id", projectId)
      .eq("assigned_designer_id", team.id)
      .maybeSingle();
    if (!project) return NextResponse.json({ error: "Proyek tidak ditemukan atau bukan penugasan akun ini." }, { status: 404 });
    if (!["in_progress", "revision"].includes(project.status)) {
      return NextResponse.json({ error: "Preview hanya dapat diunggah saat pengerjaan atau revisi." }, { status: 409 });
    }

    const { error: accessError } = await db.rpc("design_assert_work_access_v2", { p_project_id: project.id });
    if (accessError) return NextResponse.json({ error: workflowError(accessError, "Akses pengerjaan belum dapat diperiksa.") }, { status: 409 });

    const originalName = file.name.split(/[\\/]/).pop()?.slice(0, 180) || `desain-${randomUUID()}.${extension}`;
    const mimeType = mimeByExtension[extension] || "application/octet-stream";
    const path = `${project.id}/preview/${randomUUID()}.${extension}`;
    const { error: uploadError } = await db.storage.from("design-project-private").upload(path, bytes, {
      contentType: mimeType,
      upsert: false,
      cacheControl: "0",
    });
    if (uploadError) {
      console.error("Designer preview upload failed:", uploadError.message);
      return NextResponse.json({ error: "Preview belum dapat disimpan. Periksa koneksi dan konfigurasi penyimpanan." }, { status: 500 });
    }

    const { data: published, error: publishError } = await db.rpc("design_publish_preview_v2", {
      p_project_id: project.id, p_team_id: team.id, p_user_id: user.id,
      p_expected_updated_at: project.updated_at, p_file_name: originalName,
      p_storage_path: path, p_mime_type: mimeType, p_file_size: file.size,
    });
    if (publishError || !published?.success) {
      // In uncertain network failures, check metadata before deleting an object
      // that may already have been published successfully.
      const { data: existing, error: lookupError } = await db.from("design_project_files")
        .select("id").eq("project_id", project.id).eq("storage_path", path).maybeSingle();
      if (!existing) {
        if (!lookupError) await db.storage.from("design-project-private").remove([path]);
        return NextResponse.json({ error: workflowError(publishError, "Preview belum dapat dipublikasikan. Muat ulang untuk memeriksa status terbaru.") }, { status: 409 });
      }
    }

    revalidatePath("/jasa-desain/admin/hasil-desain");
    revalidatePath("/jasa-desain/proyek");
    revalidatePath("/jasa-desain/proyek/desain");

    return NextResponse.json({
      success: true,
      fileName: originalName,
      message: "Preview berhasil diunggah dan konsumen dapat memeriksanya melalui Portal Proyek → File desain.",
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Designer preview upload error:", error);
    return NextResponse.json({ error: "Terjadi kendala saat mengunggah preview. Periksa koneksi dan coba kembali." }, { status: 500 });
  }
}
