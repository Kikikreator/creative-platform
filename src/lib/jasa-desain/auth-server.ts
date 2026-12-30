import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { verifySharedDesignAdmin } from "./admin-access";

export const DESIGN_AUTH_COOKIE_NAME = "kiki_design_auth";
export type DesignStaffRole = "admin" | "designer";

export async function createDesignServerClient() {
  const cookieStore = await cookies();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    throw new Error("Konfigurasi Supabase Jasa Desain belum ditemukan.");
  }

  return createServerClient(supabaseUrl, supabaseKey, {
    cookieOptions: { name: DESIGN_AUTH_COOKIE_NAME },
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Cookie diperbarui oleh proxy ketika render server tidak dapat menulis cookie.
        }
      },
    },
  });
}

export async function getDesignStaffSession() {
  const supabase = await createDesignServerClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) return null;

  const { data: staff, error: staffError } = await supabase
    .from("jasa_design_staff")
    .select("user_id,role,display_name,is_active")
    .eq("user_id", user.id)
    .maybeSingle();

  if (staffError || !staff || !staff.is_active) return null;
  if (staff.role !== "admin" && staff.role !== "designer") return null;

  return { supabase, user, staff: staff as { user_id: string; role: DesignStaffRole; display_name: string; is_active: boolean } };
}

export async function getDesignAdminContext() {
  // Administrator kedua layanan menggunakan sesi Supabase Kelas Desain.
  // Cookie khusus Jasa Desain tetap dipakai untuk desainer, bukan admin.
  return verifySharedDesignAdmin(await createClient());
}

export async function getDesignDesignerContext() {
  const session = await getDesignStaffSession();
  if (!session || session.staff.role !== "designer") return null;
  return { supabase: session.supabase, user: session.user, staff: session.staff };
}
