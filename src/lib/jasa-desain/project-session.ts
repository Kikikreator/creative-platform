import { cookies } from "next/headers";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { DESIGN_PROJECT_SESSION_COOKIE, sha256 } from "@/lib/jasa-desain/security";

export async function getDesignProjectSession() {
  const token = (await cookies()).get(DESIGN_PROJECT_SESSION_COOKIE)?.value;
  if (!token) return null;
  const db = createServiceRoleClient();
  const { data, error } = await db.from("design_project_access_sessions")
    .select("project_id").eq("token_hash", sha256(token)).is("revoked_at", null)
    .gt("expires_at", new Date().toISOString()).maybeSingle();
  if (error || !data) return null;
  return { db, projectId: data.project_id as string };
}

export function workflowError(error: { code?: string; message?: string } | null, fallback: string) {
  console.error("Design workflow RPC:", error);
  return error?.code === "P0001" ? (error.message || fallback) : fallback;
}

export const isUuid = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
