import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import {
  createProjectSessionToken,
  DESIGN_PROJECT_SESSION_COOKIE,
  DESIGN_PROJECT_SESSION_COOKIE_LEGACY,
  getClientIp,
  normalizeWhatsApp,
  sha256,
} from "@/lib/jasa-desain/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const ipHash = sha256(getClientIp(request));
  const now = Date.now();
  const windowStart = new Date(now - 15 * 60 * 1000).toISOString();

  try {
    // Create the privileged client inside try so missing server configuration
    // returns a controlled JSON response instead of an opaque framework error.
    const db = createServiceRoleClient();
    const { count } = await db
      .from("design_project_access_attempts")
      .select("id", { count: "exact", head: true })
      .eq("ip_hash", ipHash)
      .gte("attempted_at", windowStart);

    if ((count ?? 0) >= 8) {
      return NextResponse.json({ error: "Terlalu banyak percobaan. Coba kembali beberapa menit lagi." }, { status: 429 });
    }

    await db.from("design_project_access_attempts").insert({ ip_hash: ipHash });

    const body = await request.json();
    const projectCode = String(body.projectCode ?? "").trim().toUpperCase().slice(0, 40);
    const phone = normalizeWhatsApp(String(body.whatsapp ?? ""));
    if (!/^KKD-\d{6}-[A-F0-9]{8}$/.test(projectCode) || phone.length < 10 || phone.length > 15) {
      return NextResponse.json({ error: "Kode proyek atau nomor WhatsApp tidak cocok." }, { status: 401 });
    }

    // Keep this lookup compatible with existing production schemas. The original
    // whatsapp_number column is the canonical value printed on the invoice; do not
    // require whatsapp_normalized here because older databases may not have it yet.
    const { data: project, error } = await db
      .from("design_orders")
      .select("id,project_code,whatsapp_number")
      .eq("project_code", projectCode)
      .maybeSingle();

    if (error) {
      const diagnostic = {
        code: error.code || null,
        message: error.message || null,
        details: error.details || null,
        hint: error.hint || null,
      };
      console.error("Design project lookup failed:", diagnostic);
      return NextResponse.json({
        error: "Data proyek belum dapat diperiksa. Silakan hubungi admin jika masalah berlanjut.",
        // Detailed database diagnostics are visible only on localhost/development.
        // Production customers never receive internal database information.
        ...(process.env.NODE_ENV !== "production" ? { diagnostic } : {}),
      }, { status: 503 });
    }

    // Normalize both the entered number and the invoice's canonical WhatsApp value.
    // 08..., 8..., +62..., and 0062... resolve to the same Indonesian number.
    const storedPhoneCandidates = project?.whatsapp_number
      ? [normalizeWhatsApp(project.whatsapp_number)]
      : [];
    const phoneMatches = storedPhoneCandidates.some((candidate) => candidate === phone);

    if (!project || !phoneMatches) {
      return NextResponse.json({ error: "Kode proyek atau nomor WhatsApp tidak cocok." }, { status: 401 });
    }

    const token = createProjectSessionToken();
    const tokenHash = sha256(token);
    const expiresAt = new Date(now + 12 * 60 * 60 * 1000).toISOString();
    const { error: sessionError } = await db.from("design_project_access_sessions").insert({
      project_id: project.id,
      token_hash: tokenHash,
      expires_at: expiresAt,
      ip_hash: ipHash,
    });

    if (sessionError) {
      const diagnostic = {
        code: sessionError.code || null,
        message: sessionError.message || null,
        details: sessionError.details || null,
        hint: sessionError.hint || null,
      };
      console.error("Design project session creation failed:", diagnostic);
      return NextResponse.json({
        error: "Akses proyek belum dapat dibuat. Silakan coba kembali.",
        // Detailed database diagnostics are exposed only in local development.
        ...(process.env.NODE_ENV !== "production" ? { diagnostic } : {}),
      }, { status: 500 });
    }

    const response = NextResponse.json({ success: true, redirectTo: "/jasa-desain/proyek" });
    // Clear every legacy cookie path. Browsers can send duplicate cookie names
    // when the same cookie was previously issued with different Path attributes.
    for (const cookieName of [DESIGN_PROJECT_SESSION_COOKIE_LEGACY, DESIGN_PROJECT_SESSION_COOKIE]) {
      for (const cookiePath of ["/jasa-desain", "/"]) {
        response.cookies.set(cookieName, "", {
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          path: cookiePath,
          maxAge: 0,
        });
      }
    }
    // Use a versioned, root-scoped cookie so the portal pages and /api routes
    // always read the same session without ambiguity from stale legacy cookies.
    response.cookies.set(DESIGN_PROJECT_SESSION_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      expires: new Date(expiresAt),
    });
    response.headers.set("Cache-Control", "no-store, max-age=0");
    return response;
  } catch (error) {
    const diagnosticMessage = error instanceof Error ? error.message : String(error);
    console.error("Design project tracking error:", error);
    return NextResponse.json({
      error: "Terjadi kendala saat memeriksa akses proyek.",
      ...(process.env.NODE_ENV !== "production"
        ? { diagnostic: { message: diagnosticMessage } }
        : {}),
    }, { status: 500 });
  }
}
