"use server";

import { getDesignAdminContext } from "@/lib/jasa-desain/auth-server";
import { finalBillingEligibility } from "@/lib/jasa-desain/final-billing";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export type DesignAdminPendingCounts = {
  requests: number;
  revisions: number;
  designs: number;
  payments: number;
  testimonials: number;
};

const emptyCounts: DesignAdminPendingCounts = {
  requests: 0,
  revisions: 0,
  designs: 0,
  payments: 0,
  testimonials: 0,
};

export async function getDesignAdminPendingCounts(): Promise<DesignAdminPendingCounts> {
  const context = await getDesignAdminContext();
  if (!context) return emptyCounts;

  const db = createServiceRoleClient();
  const [requests, payments, testimonials, projectsAwaitingFinalInvoice] = await Promise.all([
    db.from("design_order_requests").select("id", { count: "exact", head: true }).in("status", ["submitted", "reviewed", "accepted"]),
    db.from("design_invoices").select("id", { count: "exact", head: true }).eq("status", "proof_submitted"),
    db.from("design_testimonials").select("id", { count: "exact", head: true }).eq("status", "pending"),
    db.from("design_orders").select("id,total_amount,amount_paid").in("status", ["scheduled","in_progress","revision","on_hold","waiting_customer_review","waiting_final_payment"]).gte("progress_percent", 100).is("final_acc_confirmed_at", null).limit(500),
  ]);

  const projectsNeedingFinalInvoice = projectsAwaitingFinalInvoice.data ?? [];
  const finalProjectIds = projectsNeedingFinalInvoice.map((project) => project.id);
  const finalInvoiceLookup = finalProjectIds.length
    ? await db.from("design_invoices").select("project_id,invoice_type,status,amount").neq("status", "void").in("project_id", finalProjectIds)
    : { data: [] as { project_id: string; invoice_type: string; status: string; amount: number }[], error: null };
  const hasFinalInvoice = new Set((finalInvoiceLookup.data ?? []).filter(i => i.invoice_type === "final").map((invoice) => invoice.project_id));
  const finalInvoiceIssueCount = projectsAwaitingFinalInvoice.error || finalInvoiceLookup.error
    ? 0
    : finalProjectIds.filter((id) => !hasFinalInvoice.has(id) && finalBillingEligibility((finalInvoiceLookup.data ?? []).filter(i => i.project_id === id)).initial_paid).length;

  return {
    requests: requests.error ? 0 : requests.count ?? 0,
    revisions: 0,
    designs: 0,
    payments: (payments.error ? 0 : payments.count ?? 0) + finalInvoiceIssueCount,
    testimonials: testimonials.error ? 0 : testimonials.count ?? 0,
  };
}
