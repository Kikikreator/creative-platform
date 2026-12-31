"use server";

import { getDesignAdminContext, getDesignStaffSession } from "@/lib/jasa-desain/auth-server";
import { getFixedDesignerSwitchAccount } from "@/lib/jasa-desain/fixed-role-session";

// Compatibility with stale browser bundles. Never enumerate any account.
export async function getDesignPreviewTargets() {
  return { targets: [], error: "Daftar akun tidak lagi tersedia. Muat ulang untuk menggunakan pilihan tetap." };
}

/** Expose the switcher only in the real workspace of the pinned designer. */
export async function canSwitchDesignRole(): Promise<boolean> {
  try {
    const admin = await getDesignAdminContext();
    if (!admin) return false;
    const accountId = await getFixedDesignerSwitchAccount(admin.supabase);
    if (!accountId) return false;
    const session = await getDesignStaffSession();
    return session?.staff.role === "designer" && session.user.id === accountId;
  } catch {
    return false;
  }
}
