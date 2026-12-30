import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Privileged service-role Supabase client.
 * BYPASSES RLS — use ONLY inside verified webhook handlers, public intake routes,
 * or invitation creation after explicit application-level authorization checks.
 * Never import in client components.
 */
export function createSupabaseAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error(
      "Supabase admin client requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY."
    );
  }

  return createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
