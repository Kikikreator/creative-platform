import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getDesignDesignerContext } from "@/lib/jasa-desain/auth-server";
import { getDesignPeriod } from "@/lib/jasa-desain/admin-period";
import { sumMoney } from "@/lib/jasa-desain/admin-period";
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

  const [earningsResult, withdrawalsResult] = await Promise.all([
    supabase.from("design_designer_earnings")
      .select("id,project_id,designer_amount,status,created_at")
      .eq("designer_id", team.id)
      .order("created_at", { ascending: false })
      .limit(1000),
    supabase.from("design_designer_withdrawals")
      .select("id,amount,bank_name,account_name,account_number,status,requested_at,admin_note")
      .eq("designer_id", team.id)
      .order("requested_at", { ascending: false })
      .limit(300),
  ]);

  const earnings = earningsResult.data ?? [];
  const withdrawals = withdrawalsResult.data ?? [];
  const isInPeriod = (value: string) => (!period.from || value >= period.from) && (!period.to || value < period.to);
  const periodEarnings = earnings.filter((item) => isInPeriod(item.created_at));
  const periodWithdrawals = withdrawals.filter((item) => isInPeriod(item.requested_at));
  const projectIds = [...new Set(earnings.map((item) => item.project_id))];
  const { data: projects } = projectIds.length
    ? await supabase.from("design_orders").select("id,service_name_snapshot").in("id", projectIds)
    : { data: [] as { id: string; service_name_snapshot: string }[] };

  const projectMap = new Map((projects ?? []).map((item) => [item.id, item.service_name_snapshot]));
  const mappedEarnings = periodEarnings.map((item) => ({
    id: item.id,
    designer_amount: item.designer_amount,
    status: item.status,
    created_at: item.created_at,
    service_name: projectMap.get(item.project_id) ?? "Proyek desain",
  }));

  const reserved = withdrawals
    .filter((item) => ["pending", "approved", "paid"].includes(item.status))
    .reduce((sum, item) => sum + Number(item.amount), 0);
  const availableGross = sumMoney(earnings.filter((item) => item.status === "available"), (item) => item.designer_amount);
  const availableBalance = Math.max(availableGross - reserved, 0);
  const heldBalance = sumMoney(earnings.filter((item) => item.status === "held"), (item) => item.designer_amount);
  const monthlyEarnings = sumMoney(periodEarnings, (item) => item.designer_amount);

  return <DesignerEarningsPanel
    earnings={mappedEarnings}
    withdrawals={periodWithdrawals}
    loadError={[earningsResult.error?.message, withdrawalsResult.error?.message].filter(Boolean).join(" · ") || null}
    monthLabel={period.label}
    monthlyEarnings={monthlyEarnings}
    availableBalance={availableBalance}
    heldBalance={heldBalance}
  />;
}
