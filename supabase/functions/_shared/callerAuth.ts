import { createClient } from "jsr:@supabase/supabase-js@2";

// Role checks must run through the caller's own session, not the service-role
// client: has_role / is_admin_or_hr only enforce the server-side admin 2FA
// rule when the checked user is the one whose JWT is on the request. With the
// service-role client auth.uid() is NULL, so a password-only session would
// pass every admin check.
export function rpcAsCaller(req: Request, fn: "has_role" | "is_admin_or_hr", args: Record<string, unknown>) {
  const client = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client.rpc(fn, args);
}
