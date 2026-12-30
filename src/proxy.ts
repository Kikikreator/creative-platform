import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getPrimaryRole, normalizeRoles } from "@/lib/auth/roles";
import { hasDesignAdminAccess } from "@/lib/jasa-desain/admin-access";

const DESIGN_AUTH_COOKIE_NAME = "kiki_design_auth";

function redirectWithCookies(
  request: NextRequest,
  response: NextResponse,
  destination: string,
) {
  const redirectResponse = NextResponse.redirect(new URL(destination, request.url));
  response.cookies.getAll().forEach((cookie) => redirectResponse.cookies.set(cookie));
  redirectResponse.headers.set("Cache-Control", "private, no-store, max-age=0, must-revalidate");
  redirectResponse.headers.set("Pragma", "no-cache");
  return redirectResponse;
}

function workspaceForRole(role: ReturnType<typeof getPrimaryRole>) {
  if (role === "admin") return "/admin";
  if (role === "instructor") return "/mentor";
  if (role === "member") return "/dashboard";
  return "/login?reason=role-unassigned";
}

export async function proxy(request: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabasePublishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !supabasePublishableKey) {
    throw new Error("Konfigurasi Supabase belum ditemukan.");
  }

  const pathname = request.nextUrl.pathname;
  const isDesignAdminRoute = /^\/jasa-desain\/admin(?:\/|$)/.test(pathname);
  const isDesignDesignerRoute = /^\/jasa-desain\/desainer(?:\/|$)/.test(pathname);

  // Cookie khusus Jasa Desain tetap digunakan untuk desainer.
  // Admin Jasa Desain memakai cookie utama, sama dengan Admin Kelas Desain.
  if (isDesignDesignerRoute) {
    let designResponse = NextResponse.next({ request });
    const designAuth = createServerClient(supabaseUrl, supabasePublishableKey, {
      cookieOptions: { name: DESIGN_AUTH_COOKIE_NAME },
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          designResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => designResponse.cookies.set(name, value, options));
        },
      },
    });

    const { data: claimsData, error: claimsError } = await designAuth.auth.getClaims();
    if (claimsError || !claimsData?.claims?.sub) {
      const nextPath = `${pathname}${request.nextUrl.search}`;
      const loginUrl = new URL("/jasa-desain/login", request.url);
      loginUrl.searchParams.set("next", nextPath);
      return redirectWithCookies(request, designResponse, `${loginUrl.pathname}${loginUrl.search}`);
    }

    const userId = String(claimsData.claims.sub);
    const { data: staff, error: staffError } = await designAuth
      .from("jasa_design_staff")
      .select("role,is_active")
      .eq("user_id", userId)
      .maybeSingle();

    if (staffError) {
      return redirectWithCookies(request, designResponse, "/jasa-desain/login?reason=role-check-failed");
    }

    const requiredRole = "designer";
    if (!staff || !staff.is_active || staff.role !== requiredRole) {
      return redirectWithCookies(request, designResponse, "/jasa-desain/login?reason=staff-not-assigned");
    }

    designResponse.headers.set("Cache-Control", "private, no-store, max-age=0, must-revalidate");
    designResponse.headers.set("Pragma", "no-cache");
    return designResponse;
  }

  let supabaseResponse = NextResponse.next({ request });
  const supabase = createServerClient(supabaseUrl, supabasePublishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => supabaseResponse.cookies.set(name, value, options));
      },
    },
  });

  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  const isAdminRoute = /^\/admin(?:\/|$)/.test(pathname);
  const isMentorRoute = /^\/mentor(?:\/|$)/.test(pathname);
  const isDashboardRoute = /^\/dashboard(?:\/|$)/.test(pathname);
  const isCheckoutRoute = /^\/checkout(?:\/|$)/.test(pathname);
  const isLearningRoute = /^\/kelas\/[^/]+\/belajar(?:\/|$)/.test(pathname);
  const isDesignCustomerPrivateRoute = /^\/jasa-desain\/(?:proyek|lacak)(?:\/|$)/.test(pathname);

  if (isDesignCustomerPrivateRoute) {
    supabaseResponse.headers.set("Cache-Control", "private, no-store, max-age=0, must-revalidate");
    supabaseResponse.headers.set("Pragma", "no-cache");
  }

  const requiresAuthentication = isAdminRoute || isDesignAdminRoute || isMentorRoute || isDashboardRoute || isCheckoutRoute || isLearningRoute;

  if (requiresAuthentication && (claimsError || !claimsData?.claims?.sub)) {
    const requestedPath = `${pathname}${request.nextUrl.search}`;
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", requestedPath);
    return redirectWithCookies(request, supabaseResponse, loginUrl.pathname + loginUrl.search);
  }

  if (requiresAuthentication) {
    supabaseResponse.headers.set("Cache-Control", "private, no-store, max-age=0, must-revalidate");
    supabaseResponse.headers.set("Pragma", "no-cache");
    const userId = String(claimsData?.claims?.sub ?? "");
    const { data: roleRows, error: roleError } = await supabase.from("user_roles").select("role").eq("user_id", userId);

    if (roleError) {
      return redirectWithCookies(request, supabaseResponse, "/login?reason=role-check-failed");
    }

    const roles = normalizeRoles(roleRows);
    if (roles.length === 0) {
      return redirectWithCookies(request, supabaseResponse, "/login?reason=role-unassigned");
    }

    const primaryRole = getPrimaryRole(roles);
    const workspace = workspaceForRole(primaryRole);
    if ((isAdminRoute || isDesignAdminRoute) && primaryRole !== "admin") return redirectWithCookies(request, supabaseResponse, workspace);

    if (isDesignAdminRoute) {
      const allowed = await hasDesignAdminAccess(supabase, userId).catch(() => false);
      if (!allowed) return redirectWithCookies(request, supabaseResponse, "/admin?reason=design-admin-not-assigned");
    }

    const mentorMode = request.cookies.get("kcc_mentor_mode")?.value === "member" ? "member" : "mentor";
    if (isMentorRoute && primaryRole !== "instructor") return redirectWithCookies(request, supabaseResponse, workspace);
    if (isMentorRoute && primaryRole === "instructor") {
      if (mentorMode === "member" && pathname !== "/mentor/member") return redirectWithCookies(request, supabaseResponse, "/mentor/member");
      if (mentorMode !== "member" && pathname === "/mentor/member") return redirectWithCookies(request, supabaseResponse, "/mentor");
    }
    if (isDashboardRoute && primaryRole !== "member") return redirectWithCookies(request, supabaseResponse, workspace);
    const mentorPreviewAllowed = primaryRole === "instructor" && mentorMode === "member";
    if (isCheckoutRoute && primaryRole !== "member") return redirectWithCookies(request, supabaseResponse, workspace);
    if (isLearningRoute && primaryRole !== "member" && !mentorPreviewAllowed) return redirectWithCookies(request, supabaseResponse, workspace);
  }

  return supabaseResponse;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
