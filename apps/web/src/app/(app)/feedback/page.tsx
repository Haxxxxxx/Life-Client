"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { webApiClient } from "@/lib/webApiClient";
import { Badge, Button, Card, EmptyState, ErrorText, PageHeader } from "@/components/ui";
import type { BadgeTone } from "@/components/ui";

// What people sent from Hivo, read live from Hivo's own Supabase project.
// Read-only for now: triage state (seen / actioned / dismissed, notes, a
// linked issue) comes next, and lives in THIS app rather than as a column
// on Hivo's table — Hivo's feedback table is deliberately locked down, and
// this workflow should be able to change without a Hivo deploy.

interface FeedbackRow {
  id: string;
  created_at: string;
  category: "bug" | "idea" | "question";
  message: string;
  reply_to: string | null;
  app_version: string | null;
  os: string | null;
  view: string | null;
  lang: string | null;
  signed_in: boolean;
}

const CATEGORY_TONE: Record<FeedbackRow["category"], BadgeTone> = {
  bug: "danger",
  idea: "info",
  question: "warning",
};

const FILTERS = ["all", "bug", "idea", "question"] as const;

function relativeTime(iso: string): string {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min}m ago`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr}h ago`;
  return `${Math.round(hr / 24)}d ago`;
}

export default function FeedbackPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<FeedbackRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notConfigured, setNotConfigured] = useState(false);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("all");
  // Contact addresses stay hidden until asked for: they are the one piece
  // of personal data in here, and nothing about scanning the list needs them.
  const [shown, setShown] = useState<Record<string, boolean>>({});

  // Reload token: bumping it re-runs the effect, which is how Refresh works
  // without calling a setState-ing function from the effect body.
  const [reload, setReload] = useState(0);
  // Derived, not set in the effect body — the same reason integrations/
  // keys on uid: a synchronous setState in an effect cascades a render.
  // The key changes the moment the request should start, and the callback
  // marks it loaded when it finishes.
  const key = `${user?.uid ?? ""}:${filter}:${reload}`;
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const busy = !!user && loadedKey !== key;

  useEffect(() => {
    if (!user) return;
    // Guards against an out-of-order response: switch filter quickly and the
    // slower earlier request must not overwrite the newer one's rows.
    let alive = true;
    const qs = filter === "all" ? "" : `?category=${filter}`;
    webApiClient
      .getIdToken()
      .then((token) => fetch(`/api/hivo/feedback${qs}`, { headers: { Authorization: `Bearer ${token ?? ""}` } }))
      .then(async (res) => {
        if (!alive) return;
        if (res.status === 503) {
          setNotConfigured(true);
          setItems([]);
          setError(null);
          return;
        }
        const body = (await res.json().catch(() => ({}))) as { items?: FeedbackRow[]; error?: string };
        if (!alive) return;
        if (!res.ok) throw new Error(body.error ?? `Request failed (${res.status})`);
        setNotConfigured(false);
        setItems(body.items ?? []);
        setError(null);
      })
      .catch((e: unknown) => {
        if (alive) setError(e instanceof Error ? e.message : String(e));
      })
      .finally(() => {
        if (alive) setLoadedKey(key);
      });
    return () => {
      alive = false;
    };
  }, [user, filter, reload, key]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Hivo"
        title="Feedback"
        description="What people sent from inside the app."
        action={
          <Button variant="secondary" size="sm" onClick={() => setReload((n) => n + 1)} disabled={busy || !user}>
            {busy ? "Loading…" : "Refresh"}
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-1.5">
        {FILTERS.map((f) => (
          <Button key={f} variant={filter === f ? "secondary" : "ghost"} size="sm" onClick={() => setFilter(f)}>
            {f === "all" ? "All" : f}
          </Button>
        ))}
      </div>

      {error && <ErrorText>{error}</ErrorText>}

      {notConfigured ? (
        <EmptyState>
          Hivo isn’t connected yet. Set HIVO_SUPABASE_URL, HIVO_SUPABASE_SERVICE_ROLE_KEY and
          FEEDBACK_OWNER_EMAIL to read its feedback here.
        </EmptyState>
      ) : items === null ? (
        <EmptyState>Loading…</EmptyState>
      ) : items.length === 0 ? (
        <EmptyState>Nothing here yet.</EmptyState>
      ) : (
        <div className="flex flex-col gap-3">
          {items.map((it) => (
            <Card key={it.id} padding="md">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={CATEGORY_TONE[it.category]}>{it.category}</Badge>
                <span className="text-xs text-muted">{relativeTime(it.created_at)}</span>
                {it.signed_in && (
                  <Badge tone="neutral" subtle>
                    signed in
                  </Badge>
                )}
              </div>

              {/* Plain text, never dangerouslySetInnerHTML: this is untrusted
                  input from anyone who has the app. */}
              <p className="mt-2 whitespace-pre-wrap break-words text-sm text-foreground">{it.message}</p>

              <div className="mt-2 font-mono text-[10px] uppercase tracking-wide text-muted">
                {[it.app_version, it.os, it.view, it.lang].filter(Boolean).join(" · ") || "no context"}
              </div>

              {it.reply_to && (
                <div className="mt-2 text-xs">
                  {shown[it.id] ? (
                    <a className="text-primary underline" href={`mailto:${it.reply_to}`}>
                      {it.reply_to}
                    </a>
                  ) : (
                    <button
                      type="button"
                      className="text-muted underline hover:text-foreground"
                      onClick={() => setShown((s) => ({ ...s, [it.id]: true }))}
                    >
                      Show reply address
                    </button>
                  )}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
