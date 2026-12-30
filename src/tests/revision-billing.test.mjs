import test from "node:test";
import assert from "node:assert/strict";
import {getRevisionQuota, getRevisionAccess, getBillingSummary, canCancelRevision, getRevisionInvoice, safeReferenceLinks} from "../lib/jasa-desain/revision-billing.ts";
const rev=(id,status="completed",additional_fee=0)=>({id,status,additional_fee});
const inv=(id,status="unpaid",amount=25000,type="revision")=>({revision_request_id:id,status,amount,invoice_type:type});

test("two free rounds, third and following paid",()=>{
  assert.equal(getRevisionQuota([],2,25000).nextFee,0);
  assert.equal(getRevisionQuota([rev("a")],2,25000).nextFee,0);
  assert.deepEqual(getRevisionQuota([rev("a"),rev("b")],2,25000),{used:2,freeUsed:2,freeRemaining:0,extraUsed:0,nextFee:25000});
  assert.equal(getRevisionQuota([rev("a"),rev("b"),rev("c","completed",25000)],2,25000).nextFee,25000);
});
test("cancelled revision does not use quota; history numbering is separate",()=>{
  assert.equal(getRevisionQuota([rev("a"),rev("b","rejected",25000)],2,25000).nextFee,0);
});
test("zero free quota / zero fee",()=>{
  assert.equal(getRevisionQuota([],0,25000).nextFee,25000);
  assert.equal(getRevisionQuota([rev("a")],0,0).nextFee,0);
});
test("free submitted revision permits work",()=>assert.deepEqual(getRevisionAccess([rev("a","submitted")],[]),{awaitingApproval:false,paymentPending:false}));
test("approval pending blocks work",()=>assert.equal(getRevisionAccess([rev("a","awaiting_payment_approval",25000)],[]).awaitingApproval,true));
test("unpaid, rejected and proof submitted remain locked",()=>{
  for(const status of ["unpaid","rejected","proof_submitted"]) assert.equal(getRevisionAccess([rev("a","submitted",25000)],[inv("a",status)]).paymentPending,true);
});
test("verified invoice unlocks work even while revision remains submitted",()=>assert.equal(getRevisionAccess([rev("a","submitted",25000)],[inv("a","paid")]).paymentPending,false));
test("missing invoice, mismatched invoice, read failure fail closed",()=>{
  const r=[rev("a","submitted",25000)];
  for(const invoices of [[],[inv("b","paid")],[inv("a","paid",10000)],[inv("a","void")]]) assert.equal(getRevisionAccess(r,invoices).paymentPending,true);
  assert.equal(getRevisionAccess(r,[inv("a","paid")],true).paymentPending,true);
});
test("old void invoice does not block new paid invoice",()=>{
  assert.equal(getRevisionInvoice("a",[inv("a","void"),inv("a","paid")]).status,"paid");
  assert.equal(getRevisionAccess([rev("a","submitted",25000)],[inv("a","void"),inv("a","paid")]).paymentPending,false);
});
test("DP account: separate revision invoice, remaining package balance stays 100000",()=>{
  assert.deepEqual(getBillingSummary(225000,100000,[inv("a","unpaid")]),{baseAmount:200000,revisionTotal:25000,revisionPaid:0,revisionDue:25000,additionalTotal:0,remaining:125000});
  assert.equal(getBillingSummary(225000,125000,[inv("a","paid")]).remaining,100000);
  assert.equal(getBillingSummary(225000,225000,[inv("a","paid")]).remaining,0);
});
test("full payment account: revision due only, no final invoice needed",()=>{
  assert.equal(getBillingSummary(225000,200000,[inv("a","unpaid")]).remaining,25000);
  assert.equal(getBillingSummary(225000,225000,[inv("a","paid")]).remaining,0);
});
test("cancelled invoice not included",()=>{
  assert.deepEqual(getBillingSummary(200000,100000,[inv("a","void")]),{baseAmount:200000,revisionTotal:0,revisionPaid:0,revisionDue:0,additionalTotal:0,remaining:100000});
});
test("can cancel only extra revision before proof / work",()=>{
  assert.equal(canCancelRevision(rev("a","awaiting_payment_approval",25000)),true);
  assert.equal(canCancelRevision(rev("a","submitted",25000),inv("a","unpaid")),true);
  assert.equal(canCancelRevision(rev("a","reviewed",25000),inv("a","rejected")),true);
  for(const status of ["proof_submitted","paid","void"]) assert.equal(canCancelRevision(rev("a","submitted",25000),inv("a",status)),false);
  assert.equal(canCancelRevision(rev("a","in_progress",25000),inv("a","unpaid")),false);
  assert.equal(canCancelRevision(rev("a","submitted",0)),false);
});
test("reference links allow http/https only",()=>{
  assert.deepEqual(safeReferenceLinks(["https://example.com","javascript:alert(1)","bad",12,"file:///tmp/file"]),["https://example.com/"]);
});

test("legacy additional invoices stay separate from revision fees",()=>{
  assert.equal(getBillingSummary(235000,125000,[inv("a","paid"),inv("x","unpaid",10000,"additional")]).baseAmount,200000);
  assert.equal(getBillingSummary(235000,125000,[inv("a","paid"),inv("x","unpaid",10000,"additional")]).additionalTotal,10000);
});
