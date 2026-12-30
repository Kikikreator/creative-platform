import type { SupabaseClient } from "@supabase/supabase-js";
import { isPreviewId } from "./fixed-preview-routes";

/** Uses the current authenticated admin, whose fixed Kiki profile is assigned by SQL. */
export async function getFixedDesignerPreviewId(supabase: SupabaseClient): Promise<string | null> {
  const { data, error } = await supabase.rpc("kcc_get_fixed_design_preview_team");
  return !error && isPreviewId(data) ? data : null;
}
