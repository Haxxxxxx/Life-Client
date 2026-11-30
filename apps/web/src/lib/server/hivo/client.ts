import "server-only";
import { createSupabaseServiceClient, type SupabaseClient } from "@life-client/shared";

// Hivo is a SEPARATE Supabase project from this app's own. Its env vars are
// namespaced apart on purpose: NEXT_SUPABASE_* and SUPABASE_* belong to the
// Vercel integration and the Firebase→Supabase migration, and a collision at
// cutover would point one project's data layer at the other's database.
//
// The key is read here and nowhere else. It is server-only, never prefixed
// NEXT_PUBLIC_, and never added to packages/shared, mobile or knowledge —
// it bypasses every RLS policy on Hivo's database, not just the one table
// this reads.

/** Whether Hivo's project is configured at all. The feature degrades to an
 * empty state rather than erroring when it isn't, the way the other
 * integrations here do. */
export function hivoConfigured(): boolean {
  return !!(process.env.HIVO_SUPABASE_URL && process.env.HIVO_SUPABASE_SERVICE_ROLE_KEY);
}

let cached: SupabaseClient | null = null;

/** Built lazily: `next build` runs without the env, and creating the client
 * at module scope would fail the build rather than the request. */
export function hivoClient(): SupabaseClient {
  if (!cached) {
    const url = process.env.HIVO_SUPABASE_URL;
    const key = process.env.HIVO_SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error("Hivo is not configured: set HIVO_SUPABASE_URL and HIVO_SUPABASE_SERVICE_ROLE_KEY.");
    cached = createSupabaseServiceClient(url, key);
  }
  return cached;
}
