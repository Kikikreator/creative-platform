import type { SupabaseClient } from "@supabase/supabase-js";

/** This RPC takes no arguments and checks the active, pinned owner in SQL. */
export async function getFixedDesignerSwitchAccount(admin: SupabaseClient): Promise<string | null> {
  const { data, error } = await admin.rpc("kcc_get_fixed_design_switch_account");
  return !error && typeof data === "string" && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(data)
    ? data : null;
}

/**
 * Only call with the UUID obtained from getFixedDesignerSwitchAccount, never
 * a browser-supplied identity. Tokens stay on the server; the independent
 * designer SSR cookie receives only the verified real designer session.
 */
export async function openFixedDesignerSession(
  accountId: string,
  service: SupabaseClient,
  verifier: SupabaseClient,
  designer: SupabaseClient,
): Promise<boolean> {
  const { data: account, error: accountError } = await service.auth.admin.getUserById(accountId);
  const user = account?.user;
  if (accountError || user?.id !== accountId || !user.email || !user.email_confirmed_at) return false;

  // generateLink does not send an email. Check the returned identity before
  // exchanging the token; perform the exchange in an isolated memory client.
  const { data: link, error: linkError } = await service.auth.admin.generateLink({
    type: "magiclink", email: user.email,
  });
  if (linkError || link?.user?.id !== accountId || !link.properties?.hashed_token) return false;
  const { data: verified, error: verifyError } = await verifier.auth.verifyOtp({
    type: "magiclink", token_hash: link.properties.hashed_token,
  });
  if (verifyError || verified?.user?.id !== accountId || !verified.session?.access_token || !verified.session.refresh_token) return false;

  const { data: installed, error: installError } = await designer.auth.setSession({
    access_token: verified.session.access_token,
    refresh_token: verified.session.refresh_token,
  });
  if (installError || installed?.user?.id !== accountId) {
    // Fail closed if the session could not be installed as the pinned user.
    await designer.auth.signOut({ scope: "local" });
    return false;
  }
  return true;
}
