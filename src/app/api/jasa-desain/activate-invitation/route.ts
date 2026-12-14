import { NextResponse } from "next/server";
import { createDesignServerClient } from "@/lib/jasa-desain/auth-server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export const dynamic = "force-dynamic";

export async function POST() {
  const supabase = await createDesignServerClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) return NextResponse.json({ error: "Sesi undangan tidak ditemukan. Buka kembali tautan email." }, { status: 401 });
  if (user.user_metadata?.jasa_design_password_set !== true) {
    return NextResponse.json({ error: "Buat password baru terlebih dahulu sebelum mengaktifkan akun." }, { status: 400 });
  }

  const service = createServiceRoleClient();
  const { data: staff, error: staffError } = await service.from("jasa_design_staff")
    .select("user_id,role,is_active")
    .eq("user_id", user.id)
    .maybeSingle();

  if (staffError || !staff || staff.role !== "designer") {
    return NextResponse.json({ error: "Akun ini bukan undangan desainer Jasa Desain." }, { status: 403 });
  }

  const { data: team, error: teamError } = await service.from("design_team_members")
    .select("id,is_active,invitation_status")
    .eq("auth_user_id", user.id)
    .maybeSingle();

  if (teamError || !team || team.invitation_status !== "invited") {
    return NextResponse.json({ error: "Undangan tidak ditemukan atau sudah digunakan." }, { status: 409 });
  }
  if (!team.is_active) {
    return NextResponse.json({ error: "Profil desainer sedang dinonaktifkan oleh admin." }, { status: 403 });
  }

  const [teamUpdate, staffUpdate] = await Promise.all([
    service.from("design_team_members").update({
      invitation_status: "accepted",
      accepted_at: new Date().toISOString(),
    }).eq("id", team.id),
    service.from("jasa_design_staff").update({
      is_active: true,
      updated_at: new Date().toISOString(),
    }).eq("user_id", user.id),
  ]);

  if (teamUpdate.error || staffUpdate.error) {
    return NextResponse.json({ error: teamUpdate.error?.message ?? staffUpdate.error?.message ?? "Aktivasi akun belum berhasil." }, { status: 500 });
  }

  return NextResponse.json({ success: true, message: "Akun desainer berhasil diaktifkan." });
}
