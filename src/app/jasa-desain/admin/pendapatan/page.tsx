import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getDesignAdminContext } from "@/lib/jasa-desain/auth-server";
import { getDesignPeriod, periodDateKey, sumMoney } from "@/lib/jasa-desain/admin-period";
import DesignIncomeManager from "./income-manager";

export const metadata = { title: "Pendapatan Jasa Desain | Admin Kiki Kreator" };
type Props = { searchParams: Promise<{ bulan?: string }> };

export default async function DesignIncomePage({ searchParams }: Props) {
  await connection();
  const params = await searchParams;
  const period = getDesignPeriod(params.bulan);
  const context = await getDesignAdminContext();
  if (!context) redirect("/jasa-desain/login?next=%2Fjasa-desain%2Fadmin%2Fpendapatan");
  const supabase = context.supabase;

  let invoiceQuery = supabase.from("design_invoices")
    .select("id,project_id,invoice_number,invoice_type,amount,verified_at")
    .eq("status", "paid")
    .order("verified_at", { ascending: false })
    .limit(3000);
  let earningQuery = supabase.from("design_designer_earnings")
    .select("id,invoice_id,project_id,designer_id,amount_received,platform_amount,designer_amount,status,created_at")
    .order("created_at", { ascending: false })
    .limit(3000);
  if (period.from && period.to) {
    invoiceQuery = invoiceQuery.gte("verified_at", period.from).lt("verified_at", period.to);
    earningQuery = earningQuery.gte("created_at", period.from).lt("created_at", period.to);
  }

  const [invoicesResult, earningsResult, withdrawalsResult] = await Promise.all([
    invoiceQuery,
    earningQuery,
    supabase.from("design_designer_withdrawals")
      .select("id,designer_id,amount,bank_name,account_name,account_number,status,requested_at,admin_note")
      .order("requested_at", { ascending: false })
      .limit(500),
  ]);

  const invoices = invoicesResult.data ?? [];
  const earnings = earningsResult.data ?? [];
  const withdrawals = withdrawalsResult.data ?? [];
  const projectIds = [...new Set([...invoices.map((item) => item.project_id), ...earnings.map((item) => item.project_id)])];
  const invoiceIds = [...new Set(earnings.map((item) => item.invoice_id))];
  const designerIds = [...new Set([...earnings.map((item) => item.designer_id), ...withdrawals.map((item) => item.designer_id)])];

  const [projectsResult, earningInvoicesResult, designersResult] = await Promise.all([
    projectIds.length ? supabase.from("design_orders").select("id,project_code,customer_name").in("id", projectIds) : Promise.resolve({ data: [] as { id: string; project_code: string; customer_name: string }[] }),
    invoiceIds.length ? supabase.from("design_invoices").select("id,invoice_number,invoice_type").in("id", invoiceIds) : Promise.resolve({ data: [] as { id: string; invoice_number: string; invoice_type: string }[] }),
    designerIds.length ? supabase.from("design_team_members").select("id,display_name").in("id", designerIds) : Promise.resolve({ data: [] as { id: string; display_name: string }[] }),
  ]);

  const projects = new Map((projectsResult.data ?? []).map((item) => [item.id, item]));
  const earningInvoices = new Map((earningInvoicesResult.data ?? []).map((item) => [item.id, item]));
  const designers = new Map((designersResult.data ?? []).map((item) => [item.id, item.display_name]));

  const mappedEarnings = earnings.map((item) => ({
    ...item,
    project_code: projects.get(item.project_id)?.project_code ?? null,
    customer_name: projects.get(item.project_id)?.customer_name ?? null,
    designer_name: designers.get(item.designer_id) ?? null,
    invoice_number: earningInvoices.get(item.invoice_id)?.invoice_number ?? null,
    invoice_type: earningInvoices.get(item.invoice_id)?.invoice_type ?? null,
  }));

  const mappedWithdrawals = withdrawals.map((item) => ({ ...item, designer_name: designers.get(item.designer_id) ?? null }));
  const trendMap = new Map<string, number>();
  invoices.forEach((item) => {
    if (!item.verified_at) return;
    const dateKey = periodDateKey(item.verified_at);
    const key = period.key === "all" ? dateKey.slice(0, 7) : dateKey.slice(8, 10);
    trendMap.set(key, (trendMap.get(key) ?? 0) + Number(item.amount));
  });
  let trend = [...trendMap.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  if (period.key === "all") trend = trend.slice(-12);
  else {
    const [year, month] = period.key.split("-").map(Number);
    const daysInMonth = new Date(year, month, 0).getDate();
    trend = Array.from({ length: Math.ceil(daysInMonth / 5) }, (_, index) => {
      const start = index * 5 + 1;
      const end = Math.min(start + 4, daysInMonth);
      const amount = invoices.reduce((sum, item) => {
        if (!item.verified_at) return sum;
        const day = Number(periodDateKey(item.verified_at).slice(8, 10));
        return day >= start && day <= end ? sum + Number(item.amount) : sum;
      }, 0);
      return [`${String(start).padStart(2, "0")}–${String(end).padStart(2, "0")}`, amount] as [string, number];
    });
  }
  const trendData = trend.map(([key, amount]) => ({
    label: period.key === "all"
      ? new Intl.DateTimeFormat("id-ID", { month: "short", timeZone: "Asia/Jakarta" }).format(new Date(`${key}-15T12:00:00+07:00`))
      : key,
    value: amount,
  }));

  return <DesignIncomeManager
    periodLabel={period.label}
    loadError={[invoicesResult.error?.message, earningsResult.error?.message, withdrawalsResult.error?.message].filter(Boolean).join(" · ") || null}
    grossReceived={sumMoney(invoices, (item) => item.amount)}
    platformShare={sumMoney(earnings, (item) => item.platform_amount)}
    designerShare={sumMoney(earnings, (item) => item.designer_amount)}
    heldDesignerShare={sumMoney(earnings.filter((item) => item.status === "held"), (item) => item.designer_amount)}
    pendingWithdrawals={sumMoney(withdrawals.filter((item) => ["pending", "approved"].includes(item.status)), (item) => item.amount)}
    earnings={mappedEarnings}
    withdrawals={mappedWithdrawals}
    trend={trendData}
  />;
}
