import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { getClientIp, sha256 } from "@/lib/jasa-desain/security";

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

type FileRequest = { name?: unknown; type?: unknown; size?: unknown };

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
  try {
    const db = createServiceRoleClient();
    const ipHash = sha256(getClientIp(request));
    const windowStart = new Date(Date.now() - 30 * 60 * 1000).toISOString();
    const { count, error: rateError } = await db.from("design_order_upload_attempts")
      .select("id", { count: "exact", head: true })
      .eq("ip_hash", ipHash)
      .gte("created_at", windowStart);
    if (rateError) return NextResponse.json({ error: "Sistem unggah belum dapat memeriksa permintaan. Jalankan migration referensi pemesanan terlebih dahulu." }, { status: 503 });
    if ((count ?? 0) >= 10) return NextResponse.json({ error: "Terlalu banyak sesi unggah dari jaringan ini. Coba kembali beberapa saat lagi." }, { status: 429 });
    const { error: attemptError } = await db.from("design_order_upload_attempts").insert({ ip_hash: ipHash });
    if (attemptError) return NextResponse.json({ error: "Sesi unggah belum dapat dibuat. Coba kembali." }, { status: 503 });
    await db.from("design_order_upload_attempts").delete().lt("created_at", new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString());

    const body = await request.json() as { files?: FileRequest[] };
    const files = Array.isArray(body.files) ? body.files : [];
    if (!files.length || files.length > MAX_FILES) return NextResponse.json({ error: `Pilih 1–${MAX_FILES} file referensi.` }, { status: 400 });

    let totalSize = 0;
    const validated = files.map((file) => {
      if (!file || typeof file !== "object") throw new Error("Daftar file referensi tidak valid.");
      const type = typeof file.type === "string" ? file.type : "";
      const size = Number(file.size);
      const name = typeof file.name === "string" ? file.name.slice(0, 180) : "referensi";
      if (!allowedExtensions[type]) throw new Error(`Format file ${name} tidak didukung. Gunakan JPG, PNG, WEBP, atau PDF.`);
      if (!Number.isInteger(size) || size < 1 || size > MAX_FILE_SIZE) throw new Error(`Ukuran setiap file maksimal 10 MB: ${name}.`);
      totalSize += size;
      return { name, type, size, extension: allowedExtensions[type] };
    });
    if (totalSize > MAX_TOTAL_SIZE) return NextResponse.json({ error: "Total ukuran seluruh file referensi maksimal 25 MB." }, { status: 400 });

    const batchId = randomUUID();
    const uploads: { path: string; token: string; originalName: string; mimeType: string; fileSize: number }[] = [];
    for (const file of validated) {
      const path = `order-pending/${batchId}/${randomUUID()}.${file.extension}`;
      const { data, error } = await db.storage.from(STORAGE_BUCKET).createSignedUploadUrl(path, { upsert: false });
      if (error || !data?.token) {
        await cleanupBatch(db, batchId);
        console.error("Create signed design reference upload failed:", error?.message);
        return NextResponse.json({ error: "Sesi unggah referensi belum dapat dibuat. Coba kembali." }, { status: 503 });
      }
      uploads.push({ path, token: data.token, originalName: file.name, mimeType: file.type, fileSize: file.size });
    }

    return NextResponse.json({ batchId, uploads }, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Terjadi kendala saat menyiapkan unggahan.";
    if (message.startsWith("Format file") || message.startsWith("Ukuran setiap file") || message.startsWith("Daftar file")) return NextResponse.json({ error: message }, { status: 400 });
    console.error("Design order upload preparation failed:", error);
    return NextResponse.json({ error: "Terjadi kendala saat menyiapkan unggahan referensi." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const body = await request.json() as { batchId?: unknown };
    if (!validBatchId(body.batchId)) return NextResponse.json({ error: "Sesi unggah tidak valid." }, { status: 400 });
    const db = createServiceRoleClient();
    await cleanupBatch(db, body.batchId);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Design order upload cleanup failed:", error);
    return NextResponse.json({ error: "Sesi unggah belum dapat dibersihkan." }, { status: 500 });
  }
}
