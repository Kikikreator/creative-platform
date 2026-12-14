import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getDesignAdminContext } from "@/lib/jasa-desain/auth-server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import DesignTeamManager from "./team-manager";

export const metadata = { title: "Tim Desainer | Admin Kiki Kreator" };

export default async function DesignTeamPage() {
  await connection();
  const context = await getDesignAdminContext();
  if (!context) redirect("/jasa-desain/login?next=%2Fjasa-desain%2Fadmin%2Ftim");

  const { data, error } = await context.supabase
    .from("design_team_members")
    .select("id,auth_user_id,email,invitation_status,invitation_error,invited_at,accepted_at,display_name,specialties,public_bio,is_public,is_active,max_concurrent_projects")
    .order("display_name");

  if (error) {
    return <div className="mx-auto w-full max-w-[1400px] text-[#17211A]"><h1 className="mt-1 text-2xl font-extrabold tracking-tight">Tim desainer</h1><p className="mt-1 text-[13px] text-[#68766A]">Kelola akun, spesialisasi, dan kapasitas pekerjaan desainer.</p><p className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700">{error.message}</p></div>;
  }

  const teamRows = data ?? [];
  const userIds = teamRows.map((row) => row.auth_user_id).filter((id): id is string => Boolean(id));
  let staffRows: { user_id: string; username: string | null; recovery_email: string | null }[] = [];
  if (userIds.length) {
    try {
      const service = createServiceRoleClient();
      const { data: staff } = await service.from("jasa_design_staff").select("user_id,username,recovery_email").in("user_id", userIds);
      staffRows = staff ?? [];
    } catch (readError) {
      console.error("Unable to load designer login usernames:", readError);
    }
  }

  const staffByUser = new Map(staffRows.map((row) => [row.user_id, row]));
  const rows = teamRows.map((row) => {
    const staff = row.auth_user_id ? staffByUser.get(row.auth_user_id) : null;
    return { ...row, username: staff?.username ?? null, email: staff?.recovery_email ?? row.email };
  });

  return <div className="mx-auto w-full max-w-[1400px] text-[#17211A]"><h1 className="mt-1 text-2xl font-extrabold tracking-tight">Tim desainer</h1><p className="mt-1 text-[13px] text-[#68766A]">Kelola akun, spesialisasi, dan kapasitas pekerjaan desainer.</p><DesignTeamManager rows={rows}/></div>;
}
