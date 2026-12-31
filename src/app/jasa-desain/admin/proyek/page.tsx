import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getDesignAdminContext } from "@/lib/jasa-desain/auth-server";
import { getDesignPeriod } from "@/lib/jasa-desain/admin-period";
import { finalBillingEligibility, type FinalBillingFields } from "@/lib/jasa-desain/final-billing";
import ProjectAdminManager from "./project-admin-manager";

export const metadata = { title: "Proyek Jasa Desain | Admin Kiki Kreator" };
type Props = { searchParams: Promise<{ bulan?: string }> };

type ProjectRow = FinalBillingFields & {
  id: string;
  project_code: string;
  customer_name: string;
  service_name_snapshot: string;
  package_name_snapshot: string;
  total_amount: number;
  base_service_amount: number | null;
  amount_paid: number;
  status: string;
  progress_percent: number;
  start_date: string | null;
  target_completion_date: string | null;
  completed_at: string | null;
  created_at: string;
  assigned_designer_id: string | null;
  public_calendar_opt_in: boolean;
  final_invoice_id?: string | null;
  final_invoice_number?: string | null;
  final_invoice_amount?: number | null;
  final_invoice_status?: string | null;
};

type FinalInvoiceRow = { invoice_type: string; id: string; project_id: string; invoice_number: string; amount: number; status: string; created_at: string };
type RevisionRow = { id: string; project_id: string; revision_number: number; description: string; additional_fee: number; status: string; requested_at: string };

function monthOf(value: string | null | undefined) {
  if (!value) return "";
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 7);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit" }).format(date);
}

function inPeriod(project: ProjectRow, period: ReturnType<typeof getDesignPeriod>) {
  if (period.key === "all") return true;
  if (project.status === "completed") return monthOf(project.completed_at || project.created_at) === period.key;
  const startMonth = monthOf(project.start_date || project.created_at);
  const endMonth = monthOf(project.target_completion_date || project.start_date || project.created_at);
  return Boolean(startMonth && endMonth && startMonth <= period.key && (endMonth >= period.key || period.key === new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Jakarta",year:"numeric",month:"2-digit"}).format(new Date())));
}

export default async function AdminDesignProjectsPage({ searchParams }: Props) {
  await connection();
  const params = await searchParams;
  const period = getDesignPeriod(params.bulan);
  const context = await getDesignAdminContext();
  if (!context) redirect("/jasa-desain/login?next=%2Fjasa-desain%2Fadmin%2Fproyek");

  const supabase = context.supabase;
  const { data, error } = await supabase.from("design_orders")
    .select("id,project_code,customer_name,service_name_snapshot,package_name_snapshot,total_amount,base_service_amount,amount_paid,status,progress_percent,start_date,target_completion_date,completed_at,created_at,assigned_designer_id,public_calendar_opt_in,payment_plan,final_revision_fee,final_revision_note,final_legacy_balance,final_acc_confirmed_at")
    .neq("status", "cancelled")
    .order("created_at", { ascending: false })
    .limit(2000);

  const projectRows = ((data ?? []) as ProjectRow[]).filter((project) => inPeriod(project, period));
  const projectIds = projectRows.map((project) => project.id);
  const designerIds = [...new Set(projectRows.map((project) => project.assigned_designer_id).filter((id): id is string => Boolean(id)))];

  const [revisionsResult, designersResult, finalInvoicesResult] = await Promise.all([
    projectIds.length
      ? supabase.from("design_revision_requests")
        .select("id,project_id,revision_number,description,additional_fee,status,requested_at")
        .in("project_id", projectIds)
        .order("requested_at", { ascending: false })
      : Promise.resolve({ data: [] as RevisionRow[], error: null }),
    designerIds.length
      ? supabase.from("design_team_members").select("id,display_name").in("id", designerIds)
      : Promise.resolve({ data: [] as { id: string; display_name: string }[], error: null }),
    projectIds.length
      ? supabase.from("design_invoices")
        .select("id,project_id,invoice_number,invoice_type,amount,status,created_at")
        .neq("status", "void")
        .in("project_id", projectIds)
        .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] as FinalInvoiceRow[], error: null }),
  ]);

  const revisionMap = new Map<string, RevisionRow[]>();
  (revisionsResult.data ?? []).forEach((revision) => {
    const current = revisionMap.get(revision.project_id) ?? [];
    current.push(revision as RevisionRow);
    revisionMap.set(revision.project_id, current);
  });
  const designerMap = new Map<string, string>((designersResult.data ?? []).map((designer: { id: string; display_name: string }) => [designer.id, designer.display_name]));
  const finalInvoiceMap = new Map<string, FinalInvoiceRow>();
  (finalInvoicesResult.data ?? []).forEach((invoice) => {
    if (invoice.invoice_type === "final" && !finalInvoiceMap.has(invoice.project_id)) finalInvoiceMap.set(invoice.project_id, invoice as FinalInvoiceRow);
  });
  const rows = projectRows.map((project) => ({
    ...project,
    ...finalBillingEligibility((finalInvoicesResult.data ?? []).filter(i => i.project_id === project.id)),
    final_invoice_id: finalInvoiceMap.get(project.id)?.id ?? null,
    final_invoice_number: finalInvoiceMap.get(project.id)?.invoice_number ?? null,
    final_invoice_amount: finalInvoiceMap.get(project.id)?.amount ?? null,
    final_invoice_status: finalInvoiceMap.get(project.id)?.status ?? null,
    // Approval means the design-production stage is complete. Keep the same
    // progress value in the admin view as the designer workspace, even for
    // older rows whose stored percentage was not normalized yet.
    progress_percent: ["waiting_final_payment", "waiting_final_delivery", "completed"].includes(project.status)
      ? 100
      : Math.max(0, Math.min(100, Number(project.progress_percent) || 0)),
    designer_name: project.assigned_designer_id ? designerMap.get(project.assigned_designer_id) ?? null : null,
    revisions: revisionMap.get(project.id) ?? [],
  }));

  const loadError = [error?.message, revisionsResult.error?.message, designersResult.error?.message, finalInvoicesResult.error?.message].filter(Boolean).join(" · ");

  return (
    <div className="w-full text-[#17211A]">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[21px] font-semibold tracking-tight text-[#1B2B1E]">Proyek</h1>
        <span className="rounded-full border border-[#E1E9E1] bg-white px-3 py-1.5 text-[11px] font-medium text-[#667568]">{period.label}</span>
      </div>
      {loadError ? <p className="rounded-lg border border-red-200 bg-red-50 p-4 text-[12px] text-red-700">Data proyek belum dapat dimuat: {loadError}</p> : <ProjectAdminManager rows={rows} />}
    </div>
  );
}
