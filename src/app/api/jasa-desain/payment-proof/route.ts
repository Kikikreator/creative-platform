import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { randomUUID } from "node:crypto";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { DESIGN_PROJECT_SESSION_COOKIE, sha256 } from "@/lib/jasa-desain/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);
const extensionByType: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

function databaseDiagnostic(error: {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
}) {
  return {
    code: error.code ?? null,
    message: error.message ?? "Unknown database error",
    details: error.details ?? null,
    hint: error.hint ?? null,
  };
}

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get(DESIGN_PROJECT_SESSION_COOKIE)?.value;
  if (!token) {
    return NextResponse.json(
      { error: "Sesi proyek berakhir. Lacak pesanan kembali." },
      { status: 401 },
    );
  }

  try {
    const db = createServiceRoleClient();
    const { data: session, error: sessionError } = await db
      .from("design_project_access_sessions")
      .select("project_id")
      .eq("token_hash", sha256(token))
      .is("revoked_at", null)
      .gt("expires_at", new Date().toISOString())
      .maybeSingle();

    if (sessionError || !session) {
      console.error("Payment proof session validation failed:", sessionError ? databaseDiagnostic(sessionError) : "Session not found");
      return NextResponse.json({ error: "Sesi proyek tidak valid atau sudah berakhir. Silakan masuk kembali melalui Lacak Pesanan." }, { status: 401 });
    }

    const formData = await request.formData();
    const invoiceId = String(formData.get("invoiceId") ?? "").trim();
    const paymentMethodId = String(formData.get("paymentMethodId") ?? "").trim();
    const file = formData.get("file");

    if (!(file instanceof File) || !invoiceId) {
      return NextResponse.json({ error: "Pilih bukti pembayaran terlebih dahulu." }, { status: 400 });
    }
    if (!paymentMethodId) {
      return NextResponse.json({ error: "Pilih metode pembayaran terlebih dahulu." }, { status: 400 });
    }

    const { data: paymentMethod, error: methodError } = await db
      .from("design_payment_methods")
      .select("id,name")
      .eq("id", paymentMethodId)
      .eq("is_active", true)
      .maybeSingle();

    if (methodError || !paymentMethod) {
      console.error("Payment method lookup failed:", methodError ? databaseDiagnostic(methodError) : "Inactive payment method");
      return NextResponse.json({ error: "Metode pembayaran tidak tersedia. Muat ulang halaman dan pilih metode yang aktif." }, { status: 400 });
    }

    if (!allowedTypes.has(file.type)) {
      return NextResponse.json({ error: "Format file harus JPG, PNG, WEBP, atau PDF." }, { status: 400 });
    }
    if (file.size < 1 || file.size > 10 * 1024 * 1024) {
      return NextResponse.json({ error: "Ukuran file maksimal 10 MB." }, { status: 400 });
    }

    const { data: invoice, error: invoiceError } = await db
      .from("design_invoices")
      .select("id,project_id,status,invoice_number,invoice_type")
      .eq("id", invoiceId)
      .eq("project_id", session.project_id)
      .maybeSingle();

    if (invoiceError) {
      console.error("Payment proof invoice lookup failed:", databaseDiagnostic(invoiceError));
      return NextResponse.json({
        error: "Data invoice belum dapat dibaca. Muat ulang halaman; jika masalah berlanjut, admin perlu memeriksa sinkronisasi database invoice.",
        ...(process.env.NODE_ENV !== "production" ? { diagnostic: databaseDiagnostic(invoiceError) } : {}),
      }, { status: 500 });
    }

    if (!invoice || !["unpaid", "rejected"].includes(invoice.status)) {
      return NextResponse.json({ error: "Invoice tidak dapat menerima bukti pembayaran baru. Periksa status invoice dan muat ulang halaman." }, { status: 409 });
    }

    if (!["dp", "full", "final"].includes(invoice.invoice_type)) {
      return NextResponse.json({ error: "Tagihan tambahan lama akan direkonsiliasi admin ke invoice pelunasan. Hubungi admin melalui WhatsApp." }, { status: 409 });
    }

    const path = `${session.project_id}/payment/${invoice.id}/${randomUUID()}.${extensionByType[file.type]}`;
    const bytes = new Uint8Array(await file.arrayBuffer());
    const { error: uploadError } = await db.storage
      .from("design-project-private")
      .upload(path, bytes, {
        contentType: file.type,
        upsert: false,
        cacheControl: "0",
      });

    if (uploadError) {
      console.error("Payment proof storage upload failed:", databaseDiagnostic(uploadError));
      return NextResponse.json({ error: "Bukti pembayaran belum dapat diunggah ke penyimpanan privat." }, { status: 500 });
    }

    // Compare-and-set prevents two concurrent submissions from overwriting the
    // proof attached to an invoice that has already moved to another state.
    const { data: updatedInvoice, error: updateError } = await db
      .from("design_invoices")
      .update({
        status: "proof_submitted",
        proof_path: path,
        payment_method: paymentMethod.name,
        payment_reference: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", invoice.id)
      .eq("project_id", session.project_id)
      .in("status", ["unpaid", "rejected"])
      .select("id,status")
      .maybeSingle();

    if (updateError || !updatedInvoice) {
      const { error: cleanupError } = await db.storage.from("design-project-private").remove([path]);
      if (cleanupError) console.error("Failed to clean up uncommitted payment proof:", databaseDiagnostic(cleanupError));

      if (updateError) {
        console.error("Payment proof invoice update failed:", {
          invoiceId: invoice.id,
          projectId: session.project_id,
          ...databaseDiagnostic(updateError),
        });
        return NextResponse.json({
          error: "File bukti sudah sempat diunggah, tetapi server tidak memiliki izin memperbarui status invoice. Jalankan migration hak akses pembayaran Jasa Desain, lalu kirim ulang bukti.",
          ...(process.env.NODE_ENV !== "production" ? { diagnostic: databaseDiagnostic(updateError) } : {}),
        }, { status: 500 });
      }

      return NextResponse.json({
        error: "Invoice baru saja berubah status. Muat ulang halaman untuk melihat status pembayaran terbaru.",
      }, { status: 409 });
    }

    const { error: fileRecordError } = await db.from("design_project_files").insert({
      project_id: session.project_id,
      file_category: "payment_proof",
      file_name: file.name.slice(0, 180),
      storage_path: path,
      mime_type: file.type,
      file_size: file.size,
      visible_to_customer: false,
    });
    if (fileRecordError) {
      console.error("Payment proof file metadata insert failed:", databaseDiagnostic(fileRecordError));
    }

    const { error: eventError } = await db.from("design_project_events").insert({
      project_id: session.project_id,
      event_type: "payment_proof_submitted",
      title: "Bukti pembayaran dikirim",
      description: `Bukti pembayaran untuk ${invoice.invoice_number} menggunakan ${paymentMethod.name} menunggu verifikasi admin.`,
      visible_to_customer: true,
    });
    if (eventError) {
      console.error("Payment proof event insert failed:", databaseDiagnostic(eventError));
    }

    return NextResponse.json({
      success: true,
      message: "Bukti pembayaran berhasil dikirim dan menunggu verifikasi admin.",
    }, { headers: { "Cache-Control": "no-store, no-cache, max-age=0, must-revalidate" } });
  } catch (error) {
    console.error("Payment proof route error:", error);
    return NextResponse.json({ error: "Terjadi kendala saat mengirim bukti pembayaran. Silakan coba kembali." }, { status: 500 });
  }
}
