import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { getDesignAdminContext } from "@/lib/jasa-desain/auth-server";
import { finalBillingEligibility, type FinalBillingFields } from "@/lib/jasa-desain/final-billing";
import InvoiceVerificationManager from "./verification-manager";

export const metadata = { title: "Verifikasi Pembayaran | Admin Kiki Kreator" };

type InvoiceRecord = {
  id: string;
  project_id: string;
  invoice_number: string;
  invoice_type: string;
  amount: number;
  status: string;
  due_date: string | null;
  proof_path: string | null;
  payment_method: string | null;
  payment_reference: string | null;
  created_at: string;
  verified_at: string | null;
};

type ProjectSummary = (FinalBillingFields & {
  project_code: string;
  customer_name: string;
  service_name_snapshot: string;
  total_amount: number;
  amount_paid: number;
  status: string;
}) | null;

type ProjectToInvoice = FinalBillingFields & {
  id: string;
  project_code: string;
  customer_name: string;
  service_name_snapshot: string;
  total_amount: number;
  amount_paid: number;
  status: string;
};

export default async function DesignInvoiceVerificationPage() {
  await connection();
  const context = await getDesignAdminContext();
  if (!context) redirect("/jasa-desain/login?next=%2Fjasa-desain%2Fadmin%2Finvoice");

  const supabase = context.supabase;
  const { data: approvedProjectsData, error: approvedProjectsError } = await supabase.from("design_orders")
    .select("id,project_code,customer_name,service_name_snapshot,total_amount,amount_paid,status,payment_plan,final_revision_fee,final_revision_note,final_legacy_balance,final_acc_confirmed_at")
    .in("status", ["scheduled","in_progress","revision","on_hold","waiting_customer_review","waiting_final_payment","waiting_final_delivery"])
    .is("final_acc_confirmed_at", null)
    .order("updated_at", { ascending: false })
    .limit(500);
  const approvedProjectIds = (approvedProjectsData ?? []).map((project) => project.id);
  const finalInvoiceLookup = approvedProjectIds.length
    ? await supabase.from("design_invoices")
      .select("project_id,invoice_type,status,amount")
      .neq("status", "void")
      .in("project_id", approvedProjectIds)
    : { data: [] as { project_id: string; invoice_type: string; status: string; amount: number }[], error: null };
  const finalInvoiceProjectIds = new Set((finalInvoiceLookup.data ?? []).filter(i => i.invoice_type === "final").map((invoice) => invoice.project_id));
  const projectsToInvoice = ((approvedProjectsData ?? []) as ProjectToInvoice[]).map(project => ({ ...project, ...finalBillingEligibility((finalInvoiceLookup.data ?? []).filter(i => i.project_id === project.id)) })).filter(project => project.initial_paid && !finalInvoiceProjectIds.has(project.id));

  const invoiceFields = "id,project_id,invoice_number,invoice_type,amount,status,due_date,proof_path,payment_method,payment_reference,created_at,verified_at";
  const [activeResult, pendingResult, historyResult] = await Promise.all([
    supabase.from("design_invoices")
      .select(invoiceFields)
      .in("status", ["unpaid", "rejected"])
      .order("created_at", { ascending: true })
      .limit(500),
    supabase.from("design_invoices")
      .select(invoiceFields)
      .eq("status", "proof_submitted")
      .order("created_at", { ascending: true })
      .limit(500),
    supabase.from("design_invoices")
      .select(invoiceFields)
      .eq("status", "paid")
      .order("verified_at", { ascending: false, nullsFirst: false })
      .limit(500),
  ]);

  const db = createServiceRoleClient();
  async function enrichInvoice(invoice: InvoiceRecord) {
    const [{ data: project }, signed] = await Promise.all([
      db.from("design_orders")
        .select("project_code,customer_name,service_name_snapshot,total_amount,amount_paid,status,payment_plan,final_revision_fee,final_revision_note,final_legacy_balance,final_acc_confirmed_at")
        .eq("id", invoice.project_id)
        .maybeSingle(),
      invoice.proof_path
        ? db.storage.from("design-project-private").createSignedUrl(invoice.proof_path, 10 * 60)
        : Promise.resolve({ data: null }),
    ]);
    return {
      ...invoice,
      project: (project ?? null) as ProjectSummary,
      proofUrl: signed.data?.signedUrl ?? null,
    };
  }

  const [activeRows, pendingRows, historyRows] = await Promise.all([
    Promise.all(((activeResult.data ?? []) as InvoiceRecord[]).map(enrichInvoice)),
    Promise.all(((pendingResult.data ?? []) as InvoiceRecord[]).map(enrichInvoice)),
    Promise.all(((historyResult.data ?? []) as InvoiceRecord[]).map(enrichInvoice)),
  ]);

  const loadError = [approvedProjectsError?.message, finalInvoiceLookup.error?.message, activeResult.error?.message, pendingResult.error?.message, historyResult.error?.message].filter(Boolean).join(" · ");

  return (
    <div className="w-full text-[#17211A]">
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">Verifikasi pembayaran</h1>
      </header>
      {loadError ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700">
          Data pembayaran belum dapat dimuat: {loadError}
        </div>
      ) : (
        <InvoiceVerificationManager projectsToInvoice={projectsToInvoice} activeRows={activeRows} rows={pendingRows} historyRows={historyRows} />
      )}
    </div>
  );
}
