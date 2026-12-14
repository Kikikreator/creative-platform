"use server";

import { getDesignAdminContext } from "@/lib/jasa-desain/auth-server";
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
  const [requests, revisions, previews, payments, testimonials, projectsAwaitingFinalInvoice] = await Promise.all([
    db.from("design_order_requests").select("id", { count: "exact", head: true }).in("status", ["submitted", "reviewed", "accepted"]),
    db.from("design_revision_requests").select("id", { count: "exact", head: true }).in("status", ["submitted", "awaiting_payment_approval"]),
    db.from("design_orders").select("id", { count: "exact", head: true }).eq("status", "waiting_customer_review"),
    db.from("design_invoices").select("id", { count: "exact", head: true }).eq("status", "proof_submitted"),
    db.from("design_testimonials").select("id", { count: "exact", head: true }).eq("status", "pending"),
    db.from("design_orders").select("id,total_amount,amount_paid").eq("status", "waiting_final_payment").eq("payment_plan", "dp").limit(500),
  ]);

  const projectsNeedingFinalInvoice = (projectsAwaitingFinalInvoice.data ?? []).filter((project) => Number(project.total_amount) > Number(project.amount_paid));
  const finalProjectIds = projectsNeedingFinalInvoice.map((project) => project.id);
  const finalInvoiceLookup = finalProjectIds.length
    ? await db.from("design_invoices").select("project_id").eq("invoice_type", "final").neq("status", "void").in("project_id", finalProjectIds)
    : { data: [] as { project_id: string }[], error: null };
  const hasFinalInvoice = new Set((finalInvoiceLookup.data ?? []).map((invoice) => invoice.project_id));
  const finalInvoiceIssueCount = projectsAwaitingFinalInvoice.error || finalInvoiceLookup.error
    ? 0
    : finalProjectIds.filter((id) => !hasFinalInvoice.has(id)).length;

  const revisionCount = revisions.error ? 0 : revisions.count ?? 0;
  const previewCount = previews.error ? 0 : previews.count ?? 0;
  return {
    requests: requests.error ? 0 : requests.count ?? 0,
    revisions: revisionCount,
    designs: revisionCount + previewCount,
    payments: (payments.error ? 0 : payments.count ?? 0) + finalInvoiceIssueCount,
    testimonials: testimonials.error ? 0 : testimonials.count ?? 0,
  };
}
