import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { DESIGN_PROJECT_SESSION_COOKIE, sha256 } from "@/lib/jasa-desain/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const token = (await cookies()).get(DESIGN_PROJECT_SESSION_COOKIE)?.value;
  if (!token) {
    return NextResponse.json({ error: "Sesi proyek berakhir. Silakan masuk kembali." }, { status: 401 });
  }

  try {
    const body = await request.json();
    const plan = String(body?.plan ?? "");
    if (plan !== "dp" && plan !== "full") {
      return NextResponse.json({ error: "Pilihan pembayaran tidak valid." }, { status: 400 });
    }

    const db = createServiceRoleClient();
    const { data: session, error: sessionError } = await db
      .from("design_project_access_sessions")
      .select("project_id")
      .eq("token_hash", sha256(token))
      .is("revoked_at", null)
      .gt("expires_at", new Date().toISOString())
      .maybeSingle();

    if (sessionError || !session) {
      console.error("Design payment-plan session validation failed:", {
        code: sessionError?.code ?? null,
        message: sessionError?.message ?? null,
      });
      return NextResponse.json({
        error: "Sesi proyek tidak valid atau sudah berakhir. Keluar dari portal, lalu masuk kembali melalui menu Lacak Pesanan.",
        ...(process.env.NODE_ENV !== "production" ? { diagnostic: sessionError?.message ?? "Session not found" } : {}),
      }, { status: 401 });
    }

    const { data, error } = await db.rpc("set_design_initial_payment_plan", {
      p_project_id: session.project_id,
      p_plan: plan,
    });

    if (error) {
      console.error("Design payment-plan RPC failed:", {
        code: error.code ?? null,
        message: error.message ?? null,
        details: error.details ?? null,
        hint: error.hint ?? null,
      });
      return NextResponse.json({
        error: error.message || "Pilihan pembayaran belum dapat diperbarui.",
        ...(process.env.NODE_ENV !== "production" ? {
          diagnostic: { code: error.code ?? null, details: error.details ?? null, hint: error.hint ?? null },
        } : {}),
      }, {
        status: 409,
        headers: { "Cache-Control": "no-store, no-cache, max-age=0, must-revalidate" },
      });
    }

    const rpcResult = data as { success?: boolean; payment_plan?: string; amount?: number } | null;
    if (!rpcResult?.success || rpcResult.payment_plan !== plan) {
      console.error("Design payment-plan RPC returned an unexpected result:", data);
      return NextResponse.json({
        error: "Database belum mengonfirmasi perubahan pilihan pembayaran. Data invoice tidak diubah pada tampilan.",
      }, {
        status: 409,
        headers: { "Cache-Control": "no-store, no-cache, max-age=0, must-revalidate" },
      });
    }

    return NextResponse.json({
      success: true,
      data: rpcResult,
      message: "Pilihan pembayaran berhasil diperbarui.",
    }, {
      headers: { "Cache-Control": "no-store, no-cache, max-age=0, must-revalidate" },
    });
  } catch (error) {
    console.error("Design payment plan update failed:", error);
    return NextResponse.json({ error: "Terjadi kendala saat memperbarui pilihan pembayaran." }, { status: 500 });
  }
}
