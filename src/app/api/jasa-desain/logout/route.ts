import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { DESIGN_PROJECT_SESSION_COOKIE, DESIGN_PROJECT_SESSION_COOKIE_LEGACY, sha256 } from "@/lib/jasa-desain/security";

export const runtime = "nodejs";

export async function POST() {
  const cookieStore = await cookies();
  const tokens = [
    cookieStore.get(DESIGN_PROJECT_SESSION_COOKIE)?.value,
    cookieStore.get(DESIGN_PROJECT_SESSION_COOKIE_LEGACY)?.value,
  ].filter((value): value is string => Boolean(value));
  if (tokens.length) {
    const db = createServiceRoleClient();
    await db.from("design_project_access_sessions")
      .update({ revoked_at: new Date().toISOString() })
      .in("token_hash", [...new Set(tokens.map(sha256))]);
  }
  const response = NextResponse.json({ success: true });
  // Clear both cookie names at both historical/current path scopes.
  for (const cookieName of [DESIGN_PROJECT_SESSION_COOKIE, DESIGN_PROJECT_SESSION_COOKIE_LEGACY]) {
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
  return response;
}
