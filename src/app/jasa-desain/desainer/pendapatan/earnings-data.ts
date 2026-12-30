import type { SupabaseClient } from "@supabase/supabase-js";
import { getDesignPeriod, sumMoney } from "@/lib/jasa-desain/admin-period";

export async function loadDesignerEarningsData(supabase: SupabaseClient, teamId: string, period: ReturnType<typeof getDesignPeriod>) {
  const [earningsResult, withdrawalsResult] = await Promise.all([
    supabase.from("design_designer_earnings")
      .select("id,project_id,designer_amount,status,created_at")
      .eq("designer_id", teamId)
      .order("created_at", { ascending: false })
      .limit(1000),
    supabase.from("design_designer_withdrawals")
      .select("id,amount,bank_name,account_name,account_number,status,requested_at,admin_note")
      .eq("designer_id", teamId)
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

  return {
    earnings: mappedEarnings,
    withdrawals: periodWithdrawals,
    loadError: [earningsResult.error?.message, withdrawalsResult.error?.message].filter(Boolean).join(" · ") || null,
    monthLabel: period.label,
    monthlyEarnings,
    availableBalance,
    heldBalance,
  };
}
