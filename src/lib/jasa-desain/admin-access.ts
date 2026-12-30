import type { SupabaseClient, User } from "@supabase/supabase-js";

export type SharedDesignAdminContext = {
  supabase: SupabaseClient;
  user: User;
};

// The database RPC checks the current authenticated UUID, the separate grant,
// and the user's actual Kelas Desain admin role. No client-supplied UUID.
export async function hasSharedDesignAdminGrant(supabase: SupabaseClient): Promise<boolean> {
  const { data, error } = await supabase.rpc("kcc_has_shared_design_admin");
  return !error && data === true;
}

// Only call after verifying the user's main login + class-admin role.
// The grant is independent of jasa_design_staff.role / is_active; a disabled
// designer never becomes an active designer simply because admin is granted.
export async function hasDesignAdminAccess(supabase: SupabaseClient, userId: string): Promise<boolean> {
  if (await hasSharedDesignAdminGrant(supabase)) return true;

  // Compatibility with an already-linked, active legacy staff administrator.
  // A designer (active OR inactive) does not qualify via this lookup.
  const { data: staff, error } = await supabase
    .from("jasa_design_staff")
    .select("user_id,role,is_active")
    .eq("user_id", userId)
    .maybeSingle();

  return !error && staff?.user_id === userId && staff?.role === "admin" && staff?.is_active === true;
}

// Central guard for Jasa Desain admin pages, actions and API routes.
// Keep the authenticated user's Supabase client so RLS and payment audit
// attribution continue to use that same auth.uid(), never service-role auth.
export async function verifySharedDesignAdmin(supabase: SupabaseClient): Promise<SharedDesignAdminContext | null> {
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return null;

  const { data: roles, error: roleError } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id);
  if (roleError || !roles?.some((row) => row.role === "admin")) return null;

  if (!(await hasDesignAdminAccess(supabase, user.id))) return null;
  return { supabase, user };
}
