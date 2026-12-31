import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createDesignServerClient, getDesignAdminContext, getDesignStaffSession } from "@/lib/jasa-desain/auth-server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { getFixedDesignerSwitchAccount, openFixedDesignerSession } from "@/lib/jasa-desain/fixed-role-session";
import { DESIGN_ADMIN, designPreviewPath } from "@/lib/jasa-desain/fixed-preview-routes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const SWITCH_COOKIE = "kiki_design_role_switch";
type SwitchResult = { success: true; redirectTo: string } | { success: false; message: string };

function json(body: SwitchResult, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store", Pragma: "no-cache" } });
}

function isSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(request.url).origin; }
  catch { return false; }
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return json({ success: false, message: "Permintaan tidak diizinkan." }, 403);
  const body = await request.json().catch(() => null);
  // The only input accepted is the role. No user, email, UUID or project ID.
  if (!body || typeof body !== "object" || Object.keys(body).length !== 1 ||
      !Object.prototype.hasOwnProperty.call(body, "role")) {
    return json({ success: false, message: "Permintaan tidak valid." }, 400);
  }
  const result = await switchDesignRole(body.role);
  return json(result, result.success ? 200 : 403);
}

/** Actual sign-in to the fixed account, not an admin preview or role rewrite. */
async function switchDesignRole(role: unknown): Promise<SwitchResult> {
  if (role !== "admin" && role !== "desainer" && role !== "klien") {
    return { success: false, message: "Peran tujuan tidak diizinkan." };
  }
  try {
    const admin = await getDesignAdminContext();
    if (!admin) return { success: false, message: "Sesi admin tidak ditemukan. Silakan masuk kembali sebagai admin." };
    const cookieStore = await cookies();

    if (role === "desainer") {
      const accountId = await getFixedDesignerSwitchAccount(admin.supabase);
      if (!accountId) return { success: false, message: "Akun Kiki belum terhubung atau tidak aktif. Jalankan SQL enable_fixed_design_role_switch.sql dan periksa profil desainer Kiki." };
      const existing = await getDesignStaffSession();
      if (!existing || existing.user.id !== accountId || existing.staff.role !== "designer") {
        const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
        const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
        if (!url || !key) return { success: false, message: "Konfigurasi Supabase belum lengkap." };
        const verifier = createSupabaseClient(url, key, {
          auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        });
        const opened = await openFixedDesignerSession(accountId, createServiceRoleClient(), verifier, await createDesignServerClient());
        if (!opened) return { success: false, message: "Sesi desainer Kiki belum berhasil dibuka. Periksa akun dan koneksi Supabase." };
      }
      cookieStore.set(SWITCH_COOKIE, accountId, {
        httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production",
        path: "/", maxAge: 60 * 60 * 24 * 400,
      });
      return { success: true, redirectTo: "/jasa-desain/desainer" };
    }

    // Close only the independent designer session opened by this switcher.
    // Never log out the shared admin session or touch real customer sessions.
    const switchedId = cookieStore.get(SWITCH_COOKIE)?.value;
    if (switchedId) {
      const designer = await createDesignServerClient();
      // getSession is used ONLY for local logout, never for access decisions.
      const { data: { session }, error: sessionError } = await designer.auth.getSession();
      if (sessionError && sessionError.name !== "AuthSessionMissingError") {
        return { success: false, message: "Belum berhasil memeriksa sesi desainer. Coba lagi." };
      }
      if (session?.user.id === switchedId) {
        const { error } = await designer.auth.signOut({ scope: "local" });
        if (error && error.name !== "AuthSessionMissingError") {
          return { success: false, message: "Belum berhasil menutup sesi desainer. Coba lagi." };
        }
      }
      cookieStore.delete(SWITCH_COOKIE);
    }
    return { success: true, redirectTo: role === "admin" ? DESIGN_ADMIN : designPreviewPath("klien") };
  } catch {
    return { success: false, message: "Gagal berpindah peran. Periksa koneksi dan coba lagi." };
  }
}
