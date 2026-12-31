export type FinalBillingFields = {
  payment_plan: string;
  final_revision_fee: number;
  final_revision_note: string | null;
  final_legacy_balance: number;
  final_acc_confirmed_at: string | null;
};
export type BillingInvoiceState = { invoice_type: string; status: string; amount: number };
export function finalBillingEligibility(invoices: BillingInvoiceState[]) {
  const initial = invoices.filter(i => ["dp", "full"].includes(i.invoice_type));
  return {
    initial_paid: initial.some(i => i.status === "paid") && initial.every(i => ["paid", "void"].includes(i.status)),
    legacy_proof_pending: invoices.some(i => ["revision", "additional"].includes(i.invoice_type) && i.status === "proof_submitted"),
    legacy_open_amount: invoices.filter(i => ["revision", "additional"].includes(i.invoice_type) && !["paid", "void"].includes(i.status)).reduce((n, i) => n + Number(i.amount), 0),
  };
}
export function finalAmount(total: number, paid: number, fee: number) {
  return Math.max(Number(total) - Number(paid), 0) + fee;
}
export function finalInvoiceBreakdown(amount: number, fee: number = 0, legacy: number = 0) {
  return { serviceBalance: Math.max(Number(amount) - Number(fee) - Number(legacy), 0), fee: Number(fee), legacy: Number(legacy) };
}
