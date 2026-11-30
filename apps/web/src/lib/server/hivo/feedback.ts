import "server-only";
import { hivoClient } from "./client";

// Hivo's `public.feedback` table, read-only. Its RLS revokes everything from
// anon and authenticated and defines no policy — inserts go through a
// security-definer function — so the service-role key is the only way to
// read it. We only ever SELECT, and only these columns.

export interface HivoFeedbackRow {
  id: string;
  created_at: string;
  category: "bug" | "idea" | "question";
  message: string;
  /** Contact address the sender optionally left. PII: not shown by default. */
  reply_to: string | null;
  app_version: string | null;
  os: string | null;
  view: string | null;
  lang: string | null;
  signed_in: boolean;
}

/** Columns named explicitly rather than `*`: a column added on Hivo's side
 * should not start arriving here without someone deciding it should. */
const COLUMNS = "id, created_at, category, message, reply_to, app_version, os, view, lang, signed_in";

export const MAX_LIMIT = 200;

/** Newest first, capped. `before` pages backwards by `created_at`, so the
 * volume of Hivo's table never decides how much this loads. */
export async function listHivoFeedback(opts: { limit?: number; before?: string; category?: string } = {}) {
  const limit = Math.min(Math.max(1, opts.limit ?? 50), MAX_LIMIT);
  let q = hivoClient().from("feedback").select(COLUMNS).order("created_at", { ascending: false }).limit(limit);
  if (opts.before) q = q.lt("created_at", opts.before);
  // Validated against the table's own CHECK, so an unknown value is a 400
  // rather than a query that quietly returns everything.
  if (opts.category) q = q.eq("category", opts.category);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as HivoFeedbackRow[];
}

export const CATEGORIES = ["bug", "idea", "question"] as const;
export function isCategory(v: string | null): v is (typeof CATEGORIES)[number] {
  return !!v && (CATEGORIES as readonly string[]).includes(v);
}
