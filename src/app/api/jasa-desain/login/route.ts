import { NextResponse } from "next/server";
import { createDesignServerClient } from "@/lib/jasa-desain/auth-server";
import { hasSharedDesignAdminGrant } from "@/lib/jasa-desain/admin-access";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

const invalidCredentials = () => NextResponse.json(
  { success: false, message: "Username/email atau password tidak sesuai." },
  { status: 401, headers: { "Cache-Control": "no-store" } },
);

export async function POST(request: Request) {
  let body: { identifier?: unknown; password?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, message: "Data login tidak valid." }, { status: 400 });
  }

  const identifier = String(body.identifier ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  if (!identifier || !password || identifier.length > 160 || password.length > 72) return invalidCredentials();

  let email = identifier;
  if (!identifier.includes("@")) {
    try {
      const service = createServiceRoleClient();
      const { data: staff, error } = await service
        .from("jasa_design_staff")
        .select("recovery_email")
        .eq("username", identifier)
        .maybeSingle();
      if (error) {
        console.error("Jasa Desain username lookup failed:", error.message);
        return NextResponse.json({ success: false, message: "Sistem username belum siap. Admin perlu menjalankan migration akun desainer." }, { status: 503 });
      }
      if (!staff?.recovery_email) return invalidCredentials();
      email = String(staff.recovery_email).trim().toLowerCase();
    } catch (error) {
      console.error("Jasa Desain login configuration error:", error);
      return NextResponse.json({ success: false, message: "Konfigurasi login Jasa Desain belum lengkap." }, { status: 503 });
    }
  }

  try {
    const supabase = await createDesignServerClient();
    const { data, error: signInError } = await supabase.auth.signInWithPassword({ email, password });
    if (signInError || !data.user) return invalidCredentials();

    const { data: staff, error: staffError } = await supabase
      .from("jasa_design_staff")
      .select("role,display_name,is_active")
      .eq("user_id", data.user.id)
      .maybeSingle();

    // An admin grant must never reactivate a disabled designer. If an
    // independently authorized admin uses this form, direct them to /login.
    if (!staffError && !(staff?.role === "designer" && staff.is_active) &&
        (staff?.role === "admin" && staff.is_active || await hasSharedDesignAdminGrant(supabase))) {
      await supabase.auth.signOut({ scope: "local" });
      return NextResponse.json(
        { success: false, message: "Admin menggunakan Login Kiki Creator Class. Pilih tautan Masuk sebagai admin Kiki Creator Class di bawah formulir." },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }

    if (staffError || !staff || !staff.is_active || !["admin", "designer"].includes(staff.role)) {
      await supabase.auth.signOut({ scope: "local" });
      return NextResponse.json(
        { success: false, message: "Akun belum terdaftar atau sedang dinonaktifkan pada sistem Jasa Desain." },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }

    return NextResponse.json(
      { success: true, role: staff.role, displayName: staff.display_name },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Jasa Desain sign-in failed:", error);
    return NextResponse.json({ success: false, message: "Login belum berhasil. Periksa koneksi dan konfigurasi Supabase." }, { status: 503 });
  }
}
