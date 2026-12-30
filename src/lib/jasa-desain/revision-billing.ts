/** Shared client/server view of revision billing; database RPCs enforce the same gates. */
export const ACTIVE_REVISION_STATUSES = ["awaiting_payment_approval", "submitted", "reviewed", "in_progress"];
export type RevisionBillingItem = { id: string; status: string; additional_fee: number | string };
export type RevisionBillingInvoice = { revision_request_id?: string | null; invoice_type: string; status: string; amount: number | string };
export function isActiveRevision(item: RevisionBillingItem) {
  return ACTIVE_REVISION_STATUSES.includes(item.status);
}
export function getRevisionInvoice<T extends RevisionBillingInvoice>(revisionId: string, invoices: T[]) {
  return invoices.find((invoice) => invoice.revision_request_id === revisionId && invoice.invoice_type === "revision" && invoice.status !== "void");
}
export function getRevisionQuota(revisions: RevisionBillingItem[], quota: number, fee: number) {
  const used = revisions.filter((revision) => revision.status !== "rejected").length;
  const freeUsed = Math.min(used, Math.max(0, Number(quota) || 0));
  return { used, freeUsed, freeRemaining: Math.max(0, Number(quota) - freeUsed), extraUsed: Math.max(0, used - freeUsed), nextFee: used >= Number(quota) ? Math.max(0, Number(fee) || 0) : 0 };
}
export function getRevisionAccess(revisions: RevisionBillingItem[], invoices: RevisionBillingInvoice[], loadError = false) {
  const awaitingApproval = revisions.some((item) => item.status === "awaiting_payment_approval");
  const paymentPending = loadError || invoices.some((invoice) => invoice.invoice_type === "revision" && !["paid", "void"].includes(invoice.status))
    || revisions.some((revision) => {
      if (!isActiveRevision(revision) || Number(revision.additional_fee) <= 0 || revision.status === "awaiting_payment_approval") return false;
      const invoice = getRevisionInvoice(revision.id, invoices);
      return !invoice || invoice.status !== "paid" || Number(invoice.amount) !== Number(revision.additional_fee);
    });
  return { awaitingApproval, paymentPending };
}
export function canCancelRevision(revision: RevisionBillingItem, invoice?: RevisionBillingInvoice) {
  if (Number(revision.additional_fee) <= 0) return false;
  if (revision.status === "awaiting_payment_approval" && !invoice) return true;
  return ["submitted", "reviewed"].includes(revision.status) && !!invoice && ["unpaid", "rejected"].includes(invoice.status);
}
export function getBillingSummary(total: number, paid: number, invoices: RevisionBillingInvoice[]) {
  const active = invoices.filter((invoice) => invoice.status !== "void");
  const extras = active.filter((invoice) => invoice.invoice_type === "revision");
  const revisionTotal = extras.reduce((sum, invoice) => sum + Number(invoice.amount), 0);
  const revisionPaid = extras.filter((invoice) => invoice.status === "paid").reduce((sum, invoice) => sum + Number(invoice.amount), 0);
  const revisionDue = Math.max(0, revisionTotal - revisionPaid);
  const additionalTotal = active.filter(invoice => invoice.invoice_type === "additional").reduce((sum,invoice) => sum + Number(invoice.amount),0);
  return { baseAmount: Math.max(0, Number(total) - revisionTotal - additionalTotal), revisionTotal, revisionPaid, revisionDue, additionalTotal, remaining: Math.max(0, Number(total) - Number(paid)) };
}
export function safeReferenceLinks(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.flatMap(item => {
    if (typeof item !== "string") return [];
    try { const link = new URL(item); return ["https:", "http:"].includes(link.protocol) ? [link.toString()] : []; }
    catch { return []; }
  });
}
