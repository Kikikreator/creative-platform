import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getDesignDesignerContext } from "@/lib/jasa-desain/auth-server";
import { getDesignPeriod } from "@/lib/jasa-desain/admin-period";
import { loadDesignerEarningsData } from "./earnings-data";
import DesignerEarningsPanel from "./earnings-panel";

export const metadata = { title: "Pendapatan Desainer | Kiki Kreator" };

type Props = { searchParams: Promise<{ bulan?: string }> };

export default async function DesignerEarningsPage({ searchParams }: Props) {
  await connection();
  const params = await searchParams;
  const period = getDesignPeriod(params.bulan);
  const context = await getDesignDesignerContext();
  if (!context) redirect("/jasa-desain/login?next=%2Fjasa-desain%2Fdesainer%2Fpendapatan");

  const { supabase, user } = context;
  const { data: team, error: teamError } = await supabase
    .from("design_team_members")
    .select("id")
    .eq("auth_user_id", user.id)
    .eq("is_active", true)
    .maybeSingle();

  if (teamError || !team) redirect("/jasa-desain/login?reason=staff-not-assigned");

  return <DesignerEarningsPanel {...await loadDesignerEarningsData(supabase, team.id, period)} />;
}
