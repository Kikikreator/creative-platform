import test from "node:test";
import assert from "node:assert/strict";
import { hasDesignAdminAccess, hasSharedDesignAdminGrant, verifySharedDesignAdmin } from "../lib/jasa-desain/admin-access.ts";
import { designAdminDestination } from "../lib/jasa-desain/admin-destination.ts";

const user = { id: "class-admin", email: "admin@example.com" };
const staff = { user_id: user.id, role: "admin", is_active: true };
const inactiveDesigner = { user_id: user.id, role: "designer", is_active: false };

function fakeClient({
  authenticated = user, authError = null, roles = [{ role: "admin" }],
  roleError = null, design = staff, staffError = null,
  grant = false, grantError = null,
} = {}) {
  const calls = [];
  return {
    calls,
    auth: { async getUser() { return { data: { user: authenticated }, error: authError }; } },
    async rpc(name, args) {
      calls.push({ rpc: name, args });
      assert.equal(name, "kcc_has_shared_design_admin");
      assert.equal(args, undefined); // never accept a client-chosen UUID
      return { data: grant, error: grantError };
    },
    from(table) {
      const query = {
        select() { return query; },
        eq(column, value) { calls.push({ table, column, value }); return query; },
        async maybeSingle() {
          assert.equal(table, "jasa_design_staff");
          return { data: design, error: staffError };
        },
        then(resolve, reject) {
          assert.equal(table, "user_roles");
          return Promise.resolve({ data: roles, error: roleError }).then(resolve, reject);
        },
      };
      return query;
    },
  };
}

test("class admin with separate grant can enter while designer profile stays inactive", async () => {
  const client = fakeClient({ design: inactiveDesigner, grant: true });
  const context = await verifySharedDesignAdmin(client);
  assert.equal(context.user, user);
  assert.equal(context.supabase, client);
  assert.deepEqual(client.calls, [
    { table: "user_roles", column: "user_id", value: user.id },
    { rpc: "kcc_has_shared_design_admin", args: undefined },
  ]);
  assert.equal(inactiveDesigner.role, "designer");
  assert.equal(inactiveDesigner.is_active, false);
});

test("existing class admin with legacy active staff-admin role still works", async () => {
  const client = fakeClient({ roles: [{ role: "member" }, { role: "admin" }] });
  assert.equal((await verifySharedDesignAdmin(client)).user, user);
});

test("separate grant works independently of staff profile existence or activity", async () => {
  for (const design of [null, inactiveDesigner, { ...inactiveDesigner, is_active: true }]) {
    assert.equal(await hasDesignAdminAccess(fakeClient({ design, grant: true }), user.id), true);
  }
});

test("no verified main session is denied even if RPC is configured true", async () => {
  const client = fakeClient({ authenticated: null, grant: true });
  assert.equal(await verifySharedDesignAdmin(client), null);
  assert.equal(client.calls.length, 0);
  assert.equal(await verifySharedDesignAdmin(fakeClient({ authError: Error("Invalid session"), grant: true })), null);
});

test("member, mentor, unassigned account and staff-only admin are denied regardless of mocked grant", async () => {
  for (const roles of [[], [{ role: "member" }], [{ role: "instructor" }], [{ role: "member" }, { role: "instructor" }]]) {
    const client = fakeClient({ roles, grant: true });
    assert.equal(await verifySharedDesignAdmin(client), null);
    assert.equal(client.calls.length, 1);
  }
});

test("without separate grant, designer or inactive role cannot be promoted", async () => {
  for (const design of [null, inactiveDesigner, { ...inactiveDesigner, is_active: true }, { ...staff, is_active: false }, { ...staff, user_id: "different-user" }]) {
    assert.equal(await verifySharedDesignAdmin(fakeClient({ design })), null);
  }
});

test("role and grant query errors fail closed for the inactive designer", async () => {
  assert.equal(await verifySharedDesignAdmin(fakeClient({ roleError: Error("RLS denied"), grant: true })), null);
  assert.equal(await verifySharedDesignAdmin(fakeClient({ design: inactiveDesigner, grant: true, grantError: Error("RPC failed") })), null);
  assert.equal(await verifySharedDesignAdmin(fakeClient({ staffError: Error("RLS denied") })), null);
  assert.equal(await hasSharedDesignAdminGrant(fakeClient({ grant: "true" })), false);
});

test("optional sidebar switch is based on real grant or active legacy admin", async () => {
  assert.equal(await hasDesignAdminAccess(fakeClient({ design: inactiveDesigner, grant: true }), user.id), true);
  assert.equal(await hasDesignAdminAccess(fakeClient(), user.id), true);
  assert.equal(await hasDesignAdminAccess(fakeClient({ design: inactiveDesigner }), user.id), false);
});

test("deep link redirects only to internal Jasa Desain admin routes", () => {
  assert.equal(designAdminDestination("/jasa-desain/admin"), "/jasa-desain/admin");
  assert.equal(designAdminDestination("/jasa-desain/admin/invoice/abc?download=1"), "/jasa-desain/admin/invoice/abc?download=1");
  for (const value of [null, "/", "/admin", "/jasa-desain/desainer", "/jasa-desain/adminish", "/jasa-desain/admin/../desainer", "//evil.example/jasa-desain/admin", "https://evil.example/jasa-desain/admin", "/\\evil.example/jasa-desain/admin"]) {
    assert.equal(designAdminDestination(value), null, String(value));
  }
});
