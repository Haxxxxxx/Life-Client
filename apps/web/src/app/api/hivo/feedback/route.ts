import { NextRequest, NextResponse } from "next/server";
import { hivoConfigured } from "@/lib/server/hivo/client";
import { isCategory, listHivoFeedback, MAX_LIMIT } from "@/lib/server/hivo/feedback";
import { requireFeedbackOwner } from "@/lib/server/hivo/owner";

/**
 * Feedback sent from Hivo, newest first.
 *
 * Owner-gated, not merely signed-in: the rows carry the contact addresses
 * people left. Returns 503 rather than erroring when Hivo's project isn't
 * configured, so the page can say so instead of breaking.
 */
export async function GET(req: NextRequest) {
  const uid = await requireFeedbackOwner(req);
  if (!uid) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hivoConfigured()) return NextResponse.json({ error: "Hivo is not configured" }, { status: 503 });

  const url = new URL(req.url);
  const category = url.searchParams.get("category");
  if (category && !isCategory(category)) {
    return NextResponse.json({ error: "Unknown category" }, { status: 400 });
  }
  const limitRaw = Number(url.searchParams.get("limit") ?? 50);
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(1, limitRaw), MAX_LIMIT) : 50;
  const before = url.searchParams.get("before") ?? undefined;

  try {
    const items = await listHivoFeedback({ limit, before, category: category ?? undefined });
    return NextResponse.json({ items });
  } catch (e) {
    // The message can carry connection details; log it, don't return it.
    console.error("[hivo/feedback]", e);
    return NextResponse.json({ error: "Could not read feedback" }, { status: 502 });
  }
}
