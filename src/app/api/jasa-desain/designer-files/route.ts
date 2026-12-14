import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { createDesignServerClient } from "@/lib/jasa-desain/auth-server";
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
      .select("id,project_code,status,assigned_designer_id")
      .eq("id", projectId)
      .eq("assigned_designer_id", team.id)
      .maybeSingle();
    if (!project) return NextResponse.json({ error: "Proyek tidak ditemukan atau bukan penugasan akun ini." }, { status: 404 });
    if (!["in_progress", "revision"].includes(project.status)) {
      return NextResponse.json({ error: "Preview hanya dapat diunggah saat pengerjaan atau revisi." }, { status: 409 });
    }

    const { count: pendingRevisionInvoices } = await db.from("design_invoices")
      .select("id", { count: "exact", head: true })
      .eq("project_id", project.id)
      .eq("invoice_type", "revision")
      .in("status", ["unpaid", "proof_submitted", "rejected"]);
    if ((pendingRevisionInvoices ?? 0) > 0) {
      return NextResponse.json({ error: "Revisi tambahan belum dapat dikerjakan karena invoice revisi belum lunas terverifikasi." }, { status: 409 });
    }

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

    const { data: storedFile, error: fileError } = await db.from("design_project_files").insert({
      project_id: project.id,
      file_category: "preview",
      file_name: originalName,
      storage_path: path,
      mime_type: mimeType,
      file_size: file.size,
      visible_to_customer: true,
      uploaded_by: user.id,
    }).select("id").single();

    if (fileError || !storedFile) {
      await db.storage.from("design-project-private").remove([path]);
      console.error("Designer preview metadata insert failed:", fileError?.message ?? "No file row returned");
      return NextResponse.json({ error: "Preview diterima, tetapi pencatatannya gagal. File sementara telah dibersihkan." }, { status: 500 });
    }

    const { error: updateError } = await db.from("design_orders").update({
      status: "waiting_customer_review",
      progress_percent: Math.max(85, project.status === "revision" ? 85 : 80),
      updated_at: new Date().toISOString(),
    }).eq("id", project.id);

    if (updateError) {
      await db.from("design_project_files").delete().eq("id", storedFile.id);
      await db.storage.from("design-project-private").remove([path]);
      console.error("Project status update after preview upload failed:", updateError.message);
      return NextResponse.json({ error: "Preview belum dapat dipublikasikan karena status proyek gagal diperbarui." }, { status: 500 });
    }

    const { data: activeRevision } = await db.from("design_revision_requests")
      .select("id")
      .eq("project_id", project.id)
      .in("status", ["submitted", "reviewed", "in_progress"])
      .order("requested_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (activeRevision) {
      const { error: revisionUpdateError } = await db.from("design_revision_requests").update({
        status: "completed",
        completed_at: new Date().toISOString(),
      }).eq("id", activeRevision.id);
      if (revisionUpdateError) console.error("Revision completion update failed:", revisionUpdateError.message);
    }

    const { error: eventError } = await db.from("design_project_events").insert({
      project_id: project.id,
      event_type: "preview_uploaded",
      title: "Preview desain tersedia",
      description: "Tim desain mengunggah preview. Silakan periksa dan kirim revisi jika diperlukan.",
      visible_to_customer: true,
      created_by: user.id,
    });
    if (eventError) console.error("Preview upload event insert failed:", eventError.message);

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
