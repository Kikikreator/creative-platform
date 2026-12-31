import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getTestimonialGate } from "../lib/jasa-desain/testimonial-gate.ts";

const base = {
  projectStatus: "completed",
  testimonialStatus: null,
  previewMode: false,
  previouslyRequired: false,
  submittedLocally: false,
  dismissedLocally: false,
};
const gate = (props = {}) => getTestimonialGate({ ...base, ...props });
test("completion triggers the gate automatically, no modal on earlier statuses", () => {
  assert.equal(gate().showRatingPopup, true);
  for (const projectStatus of ["scheduled","in_progress","revision","waiting_final_payment","waiting_final_delivery","cancelled"])
    assert.equal(gate({ projectStatus }).showRatingPopup, false);
});
test("fresh visit to completed project without a testimonial still prompts", () => {
  assert.equal(gate().ratingRequired, true);
  assert.equal(gate({ dismissedLocally: true }).showRatingPopup, true);
});
test("a stored testimonial in any moderation state satisfies the gate", () => {
  for (const testimonialStatus of ["pending","published","rejected"])
    assert.equal(gate({ testimonialStatus }).showRatingPopup, false);
});
test("successful form response shows success screen until client closes, then stale server response does not reopen", () => {
  const confirmed = { submittedLocally: true };
  assert.deepEqual(gate(confirmed), { testimonialStatus:"pending", ratingRequired:false, showRatingPopup:true });
  assert.equal(gate({ ...confirmed, testimonialStatus:"pending" }).showRatingPopup, true);
  assert.equal(gate({ ...confirmed, dismissedLocally:true }).showRatingPopup, false);
});
test("temporary testimonial lookup error does not falsely open or close the mandatory modal", () => {
  assert.equal(gate({ lookupFailed:true }).showRatingPopup, false);
  assert.equal(gate({ lookupFailed:true, previouslyRequired:true }).showRatingPopup, true);
});
test("dummy preview never traps the admin in a testimonial form", () => {
  assert.equal(gate({ previewMode:true }).showRatingPopup, false);
});
const read = (path) => readFileSync(new URL("../"+path, import.meta.url), "utf8");
test("form only unlocks when server confirms success, native dialog blocks outside keyboard interaction", () => {
  const form = read("app/jasa-desain/proyek/testimonial-form.tsx");
  assert.match(form, /\(!required \|\| sent\)/);
  assert.match(form, /dialog\.showModal\(\)/);
  assert.match(form, /onCancel=\{\(event\) => \{\s*event\.preventDefault\(\);\s*if \(canClose\) onClose\?\.\(\)/);
  assert.match(form, /event\.target === event\.currentTarget && canClose/);
  assert.match(form, /if \(!response\.ok \|\| result\.success !== true\) throw/);
  assert.match(form, /rating < 1 \|\| testimonial\.trim\(\)\.length < 20/);
  const shell = read("app/jasa-desain/proyek/project-portal-shell.tsx");
  assert.match(shell, /showRatingPopup && <TestimonialForm[\s\S]+modal\s+required/);
  assert.match(shell, /\? 5000 : 30000/);
  assert.match(shell, /document\.addEventListener\("visibilitychange", refresh\)/);
});
test("server verifies actual project completion, protects existing review and allows a safe retry", () => {
  const api = read("app/api/jasa-desain/testimonials/route.ts");
  assert.match(api, /project\.status !== "completed"/);
  assert.match(api, /if \(existingError\) return/);
  assert.match(api, /if \(existing\) return submittedResponse\(\)/);
  assert.match(api, /error\.code === "23505"/);
  assert.match(api, /alreadySubmitted: true/);
  assert.match(api, /status: "pending"/);
});
