import { supabase } from "@/integrations/supabase/client";
import { friendlyWriteError } from "@/lib/friendly-error";

// Reactions: a heart, a laugh, or warmth on a fragment. One per
// browser per fragment per kind, keyed by the visitor id — the same
// id that tags fragments since migration 007. A reaction row is
// ~150 bytes.

const sb = supabase as unknown as {
  rpc: (fn: string, args?: Record<string, unknown>) => any;
};

export type ReactionKind = "heart" | "laugh" | "warm";

export const REACTION_KINDS: { kind: ReactionKind; label: string; glyph: string }[] = [
  { kind: "heart", label: "Heart", glyph: "❤️" },
  { kind: "laugh", label: "Laughter", glyph: "😂" },
  { kind: "warm", label: "Warmth", glyph: "🫶" },
];

export type ReactionCounts = Record<ReactionKind, number> & { mine: ReactionKind[] };

const EMPTY: ReactionCounts = { heart: 0, laugh: 0, warm: 0, mine: [] };

export async function fetchReactions(entryIds: string[], visitorId: string | null): Promise<Map<string, ReactionCounts>> {
  const out = new Map<string, ReactionCounts>();
  if (entryIds.length === 0) return out;
  // Counts and my own kinds only. Other browsers' visitor ids
  // never reach this browser, so nobody can take back a reaction
  // that is not theirs.
  const { data, error } = await sb.rpc("fetch_reactions", {
    p_entry_ids: entryIds,
    p_visitor_id: visitorId,
  });
  if (error) throw error;
  for (const row of (data ?? []) as {
    entry_id: string;
    heart: number;
    laugh: number;
    warm: number;
    mine: ReactionKind[];
  }[]) {
    out.set(row.entry_id, {
      heart: Number(row.heart) || 0,
      laugh: Number(row.laugh) || 0,
      warm: Number(row.warm) || 0,
      mine: (row.mine ?? []).filter((k) =>
        REACTION_KINDS.some((r) => r.kind === k),
      ),
    });
  }
  return out;
}

export async function toggleReaction(
  entryId: string,
  kind: ReactionKind,
  visitorId: string | null,
): Promise<boolean> {
  if (!visitorId) throw new Error("Could not tell this browser apart — try again");
  const { data, error } = await sb.rpc("toggle_reaction", {
    p_entry_id: entryId,
    p_emoji: kind,
    p_visitor_id: visitorId,
  });
  if (error) throw friendlyWriteError(error);
  return data === true;
}
