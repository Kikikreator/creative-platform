import { NextResponse } from "next/server";
import { createDesignServerClient } from "@/lib/jasa-desain/auth-server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { designAdminDestination } from "@/lib/jasa-desain/admin-destination";

function safeNext(value: string | null) {
  if (!value || !value.startsWith("/jasa-desain/") || value.startsWith("//") || value.includes("\\")) {
    return "/jasa-desain/login";
  }
  return value;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = safeNext(url.searchParams.get("next"));
  const loginUrl = new URL("/jasa-desain/login", request.url);

  if (!code) {
    loginUrl.searchParams.set("reason", "invitation-invalid");
    return NextResponse.redirect(loginUrl);
  }

  const supabase = await createDesignServerClient();
  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
  if (exchangeError) {
    loginUrl.searchParams.set("reason", "invitation-expired");
    return NextResponse.redirect(loginUrl);
  }

  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) {
    loginUrl.searchParams.set("reason", "role-check-failed");
    return NextResponse.redirect(loginUrl);
  }

  const service = createServiceRoleClient();
  const { data: staff, error: staffError } = await service
    .from("jasa_design_staff")
    .select("user_id,role,is_active")
    .eq("user_id", user.id)
    .maybeSingle();

  if (staffError || !staff) {
    await supabase.auth.signOut({ scope: "local" });
    loginUrl.searchParams.set("reason", "staff-not-assigned");
    return NextResponse.redirect(loginUrl);
  }

  if (staff.role === "designer") {
    const { data: team, error: teamError } = await service
      .from("design_team_members")
      .select("id,is_active,invitation_status")
      .eq("auth_user_id", user.id)
      .maybeSingle();

    if (teamError || !team) {
      await supabase.auth.signOut({ scope: "local" });
      loginUrl.searchParams.set("reason", "staff-not-assigned");
      return NextResponse.redirect(loginUrl);
    }

    if (team.invitation_status === "invited") {
      return NextResponse.redirect(new URL("/jasa-desain/aktivasi-akun", request.url));
    }

    if (team.invitation_status === "accepted" && team.is_active && staff.is_active) {
      return NextResponse.redirect(new URL("/jasa-desain/desainer", request.url));
    }
  }

  if (staff.role === "admin" && staff.is_active) {
    await supabase.auth.signOut({ scope: "local" });
    const mainLogin = new URL("/login", request.url);
    mainLogin.searchParams.set("next", designAdminDestination(next) ?? "/jasa-desain/admin");
    return NextResponse.redirect(mainLogin);
  }

  await supabase.auth.signOut({ scope: "local" });
  loginUrl.searchParams.set("reason", "staff-inactive");
  return NextResponse.redirect(loginUrl);
}
