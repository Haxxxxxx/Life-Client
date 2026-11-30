import "server-only";
import type { NextRequest } from "next/server";
import { adminAuth } from "../admin";

// Hivo's feedback holds the contact addresses people left and the install
// ids their messages came from. Signing in to this dashboard is not
// permission to read it — the gate is being its owner.
//
// Matched on EMAIL rather than uid: the Firebase→Supabase migration changes
// every uid at cutover (the plan maps the old one onto profiles.firebase_uid),
// and an owner check that silently stops matching is one that silently opens
// or closes the page.

/** The caller's uid when they are the owner, else null. */
export async function requireFeedbackOwner(req: NextRequest): Promise<string | null> {
  const owner = process.env.FEEDBACK_OWNER_EMAIL?.trim().toLowerCase();
  if (!owner) return null;
  const header = req.headers.get("authorization");
  const token = header?.startsWith("Bearer ") ? header.slice("Bearer ".length) : null;
  if (!token) return null;
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    // Unverified emails are not identity: Google sign-in sets this, and
    // without the check a provider that does not would be enough.
    if (!decoded.email || decoded.email_verified !== true) return null;
    return decoded.email.toLowerCase() === owner ? decoded.uid : null;
  } catch {
    return null;
  }
}
