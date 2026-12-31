import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { finalAmount, finalInvoiceBreakdown, finalBillingEligibility } from "../lib/jasa-desain/final-billing.ts";
import { createDummyPortalData } from "../lib/jasa-desain/dummy-portal-data.ts";

const scenarios = [
  ["DP tanpa revisi", "final", 100000, 0, 100000],
  ["DP dengan revisi", "final-extra", 100000, 25000, 125000],
  ["Full tanpa revisi", "full-ready", 200000, 0, 0],
  ["Full dengan revisi", "full-extra", 200000, 25000, 25000],
];
for (const [name, stage, initial, fee, expected] of scenarios) {
  test(name, () => {
    const nominal = finalAmount(200000, initial, fee);
    assert.equal(nominal, expected);
    const demo = createDummyPortalData(stage);
    assert.equal(demo.project.total_amount, 200000 + fee);
    assert.equal(demo.project.amount_paid, initial);
    const finals = demo.invoices.filter(i => i.invoice_type === "final");
    assert.equal(finals.length, expected > 0 ? 1 : 0);
    assert.equal(finals[0]?.amount ?? 0, expected);
    assert.equal(demo.project.status, expected > 0 ? "waiting_final_payment" : "waiting_final_delivery");
    assert.equal(initial + nominal, demo.project.total_amount);
    assert.deepEqual(finalInvoiceBreakdown(nominal, fee), { serviceBalance: expected - fee, fee, legacy: 0 });
  });
}
test("Legacy balance is included once; submitted proof requires reconciliation", () => {
  const initial = { invoice_type: "full", status: "paid", amount: 200000 };
  const extra = { invoice_type: "revision", status: "proof_submitted", amount: 10000 };
  assert.deepEqual(finalBillingEligibility([initial, extra]), { initial_paid: true, legacy_proof_pending: true, legacy_open_amount: 10000 });
  assert.deepEqual(finalBillingEligibility([initial, { ...extra, status: "void" }]), { initial_paid: true, legacy_proof_pending: false, legacy_open_amount: 0 });
  assert.equal(finalAmount(210000, 200000, 25000), 35000);
  assert.deepEqual(finalInvoiceBreakdown(35000, 25000, 10000), { serviceBalance: 0, fee: 25000, legacy: 10000 });
  assert.equal(finalBillingEligibility([{ ...initial, status: "proof_submitted" }]).initial_paid, false);
});
const read = name => readFileSync(new URL("../" + name, import.meta.url), "utf8");
test("SQL retains fee ledger RPCs and verifies the aggregate before completion", () => {
  const sql = read("supabase/migrations/20261231120000_design_whatsapp_workflow.sql");
  assert.match(sql, /\+extras\+p.final_revision_fee\+p.final_legacy_balance/);
  assert.match(sql, /perform public.verify_design_invoice\(p_invoice_id,p_decision,p_note\)/);
  assert.match(sql, /admin_confirm_design_final_delivery\(p.id\)/);
  assert.match(sql, /p.amount_paid<>p.total_amount/);
  assert.match(sql, /if remaining>0 then[\s\S]*insert into public.design_invoices/);
  assert.doesNotMatch(sql, /design_project_files|from public.design_revision_requests|payment_plan<>'dp'/);
  assert.match(sql, /auth.uid\(\) is null or public.is_jasa_design_admin\(\) is distinct from true/);
});
test("Old web upload and revision APIs reject writes, payment proof and reference uploads remain operational", () => {
  for (const path of ["designer-files","designer-files/complete","approve","revisions","revisions/approve-fee","revisions/cancel"]) {
    assert.match(read("app/api/jasa-desain/" + path + "/route.ts"), /status: 410/);
  }
  assert.match(read("app/api/jasa-desain/payment-proof/route.ts"), /\.upload\(path, bytes/);
  assert.match(read("app/api/jasa-desain/order-uploads/route.ts"), /\.createSignedUploadUrl\(/);
});
