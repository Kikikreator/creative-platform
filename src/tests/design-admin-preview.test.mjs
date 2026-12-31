import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DESIGN_ADMIN, fixedPreviewTarget, designPreviewPath, isPreviewId, parseDesignPreviewPath } from "../lib/jasa-desain/fixed-preview-routes.ts";
import { createDummyPortalData, DUMMY_STAGES, getDummyStage, withDummyStage } from "../lib/jasa-desain/dummy-portal-data.ts";

const id = "12345678-1234-4321-9876-123456789abc";
const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const designerPage = "app/jasa-desain/admin/preview/desainer/[teamId]/[[...section]]/page.tsx";
const clientPage = "app/jasa-desain/admin/preview/klien/[projectId]/[[...section]]/page.tsx";

test("exactly two fixed preview destinations stay in the admin namespace", () => {
  for (const kind of ["desainer", "klien"]) {
    const base = designPreviewPath(kind);
    assert.equal(base, DESIGN_ADMIN + "/preview/" + kind + "/" + fixedPreviewTarget(kind));
    assert.deepEqual(parseDesignPreviewPath(base), { kind, id: fixedPreviewTarget(kind), basePath: base, section: "" });
    assert.equal(parseDesignPreviewPath(base + "/kalender").section, "kalender");
  }
  assert.equal(parseDesignPreviewPath("/jasa-desain/desainer"), null);
  assert.equal(parseDesignPreviewPath("/jasa-desain/proyek"), null);
});

test("old arbitrary UUID preview URLs and mismatched targets are rejected", () => {
  for (const kind of ["desainer", "klien"]) {
    for (const wrong of [id, "other", "not-a-uuid", kind === "desainer" ? "dummy" : "kiki"]) {
      assert.equal(parseDesignPreviewPath(DESIGN_ADMIN + "/preview/" + kind + "/" + wrong), null);
    }
  }
  assert.equal(isPreviewId(id), true);
  assert.equal(isPreviewId("dummy"), false);
  assert.match(read(designerPage), /target !== "kiki"/);
  assert.match(read(clientPage), /projectId !== "dummy"/);
});

test("Kiki's real workspace is guarded and scoped by stored profile ID, never a URL-supplied UUID", () => {
  const source = read("app/jasa-desain/desainer/designer-data.ts");
  const loader = read("lib/jasa-desain/fixed-designer-preview.ts");
  assert.match(source, /getDesignerPreviewWorkspaceData\(\)[\s\S]*await getDesignAdminContext\(\)[\s\S]*getFixedDesignerPreviewId\(context.supabase\)[\s\S]*\.eq\("id", teamId\)/);
  assert.match(source, /\.eq\("assigned_designer_id", team.id\)/);
  assert.match(loader, /\.rpc\("kcc_get_fixed_design_preview_team"\)/);
  assert.match(read(designerPage), /await canSwitchDesignRole\(\)/);
  const earnings = read("app/jasa-desain/desainer/pendapatan/page.tsx");
  assert.match(earnings, /\.eq\("auth_user_id", user.id\)/);
  assert.match(earnings, /loadDesignerEarningsData\(supabase, team.id, period\)/);
});

test("SQL pins one profile without changing roles, accounts or transactions", () => {
  const sql = read("supabase/sql/set_fixed_design_preview.sql");
  assert.match(sql, /v_designer_name text := 'Kiki'/);
  assert.match(sql, /IF v_matches <> 1/);
  assert.match(sql, /ON CONFLICT \(admin_user_id\) DO NOTHING/);
  assert.match(sql, /admin_user_id = auth.uid\(\)/);
  assert.match(sql, /AND public.kcc_has_shared_design_admin\(\)/);
  assert.match(sql, /ENABLE ROW LEVEL SECURITY/);
  assert.match(sql, /REVOKE ALL ON TABLE public.kcc_fixed_design_preview/);
  assert.doesNotMatch(sql, /(?:UPDATE|INSERT INTO|DELETE FROM|ALTER TABLE)\s+(?:auth\.users|public\.(?:user_roles|jasa_design_staff|design_team_members|design_orders|design_invoices|design_designer_earnings|design_designer_withdrawals))\b/i);
});

test("role switcher has three direct options and legacy listing cannot enumerate accounts", () => {
  const picker = read("app/jasa-desain/admin/preview/role-switcher.tsx");
  const oldAction = read("app/jasa-desain/admin/preview/actions.ts");
  assert.match(picker, /label: "Admin Jasa Desain"/);
  assert.match(picker, /label: "Desainer", detail: "Kiki"/);
  assert.match(picker, /label: "Portal Klien"/);
  assert.doesNotMatch(picker, /<input|\.filter\(|getDesignPreviewTargets/);
  assert.doesNotMatch(oldAction, /\.from\(|\.rpc\(|createServiceRoleClient/);
  assert.match(oldAction, /targets: \[\]/);
});

test("all dummy stages use the same fictional project and consistent simulated totals", () => {
  const now = new Date("2026-12-30T10:00:00Z");
  const expected = { dp: ["waiting_dp_payment", 0, 1], review: ["waiting_customer_review", 100000, 1], final: ["waiting_final_payment", 100000, 2], "final-extra": ["waiting_final_payment", 100000, 2], "full-ready": ["waiting_final_delivery", 200000, 1], "full-extra": ["waiting_final_payment", 200000, 2], completed: ["completed", 200000, 2] };
  for (const { id } of DUMMY_STAGES) {
    const data = createDummyPortalData(id, now);
    assert.equal(data.project.id, "dummy-project");
    assert.equal(data.project.request_id, null);
    assert.equal(data.project.assigned_designer_id, null);
    assert.equal(data.project.status, expected[id][0]);
    assert.equal(data.project.amount_paid, expected[id][1]);
    assert.equal(data.invoices.length, expected[id][2]);
    assert.equal(data.invoices.filter(invoice => invoice.status === "paid").reduce((a, invoice) => a + invoice.amount, 0), data.project.amount_paid);
    assert.ok(data.invoices.every(invoice => invoice.id.startsWith("dummy-") && invoice.invoice_number.startsWith("DEMO-")));
    assert.ok(data.paymentMethods.every(method => !method.account_number && !method.qr_image_path));
    assert.deepEqual(data.files, []);
    assert.deepEqual(data.revisions, []);
  }
  assert.equal(getDummyStage(undefined), "review");
  assert.equal(getDummyStage("random"), "review");
});

test("dummy portal and example file are protected and never access real project data", () => {
  const page = read(clientPage);
  const fixture = read("lib/jasa-desain/dummy-portal-data.ts");
  const sampleFile = read("app/jasa-desain/admin/preview/contoh-file/route.ts");
  assert.match(page, /await getDesignAdminContext\(\)/);
  assert.match(page, /createDummyPortalData\(stage\)/);
  assert.match(page, /data.invoices.find\(item => item.id === section\[1\]\)/);
  assert.match(page, /page === "invoice" && !invoice\) notFound\(\)/);
  assert.doesNotMatch(page + fixture, /createServiceRoleClient|getProjectPortal(?:Preview)?Data\(|\.from\("design_orders"\)|fetch\(/);
  assert.match(sampleFile, /await getDesignAdminContext\(\)/);
  assert.doesNotMatch(sampleFile, /\.from\(|\.storage\.|fetch\(/);
});

test("real portal keeps its original session validation and dummy-stage links do not leak into real portal", () => {
  const portal = read("lib/jasa-desain/project-portal-data.ts");
  assert.match(portal, /get\(DESIGN_PROJECT_SESSION_COOKIE\)/);
  assert.match(portal, /\.eq\("token_hash", sha256\(token\)\)/);
  assert.doesNotMatch(portal, /getProjectPortalPreviewData/);
  assert.equal(withDummyStage("/jasa-desain/proyek/desain?tab=revisi"), "/jasa-desain/proyek/desain?tab=revisi");
  assert.equal(withDummyStage(designPreviewPath("klien") + "/desain?tab=revisi", "final"), designPreviewPath("klien") + "/desain?tab=revisi&simulasi=final");
  assert.match(read("app/jasa-desain/proyek/project-portal-shell.tsx"), /withDummyStage\(href, previewMode \? previewStage : undefined\)/);
});

test("payment and role mutations remain protected, old web design actions are retired", () => {
  const portal = read("app/jasa-desain/proyek/project-portal-section.tsx");
  assert.match(portal, /if \(previewMode\) return;/);
  assert.match(portal, /previewMode \? [^\n]+ : <PaymentProofForm/);
  assert.doesNotMatch(portal, /<ApproveDesignButton|<RevisionRequestForm|<CancelRevisionButton|<ApproveRevisionFeeButton/);
  const workspace = read("app/jasa-desain/desainer/designer-workspace.tsx");
  assert.match(workspace, /const canEditProgress = !readOnly/);
  assert.doesNotMatch(workspace, /DesignerFileUpload|revisionAwaitingClientApproval|revisionPaymentPending/);
  const earnings = read("app/jasa-desain/desainer/pendapatan/earnings-panel.tsx");
  assert.match(earnings, /if \(readOnly\) return;/);
  assert.match(earnings, /!readOnly && withdrawalOpen/);
});

test("server preview entry pages do not dereference the old target-map export", () => {
  const designer = read(designerPage);
  const client = read(clientPage);
  assert.doesNotMatch(designer + client, /FIXED_DESIGN_PREVIEW|admin-preview-path/);
  assert.match(designer, /redirect\("\/jasa-desain\/desainer"/);
  assert.match(client, /const previewBase = "\/jasa-desain\/admin\/preview\/klien\/dummy"/);
  assert.match(read("app/jasa-desain/admin/preview/role-switcher.tsx"), /fixed-preview-routes/);
  assert.match(read("app/jasa-desain/workspace-shell.tsx"), /fixed-preview-routes/);
});
