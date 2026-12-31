import { supabase } from "@/integrations/supabase/client";
import { friendlyWriteError } from "@/lib/friendly-error";
import { fetchEntries, type Entry } from "@/lib/entries";

// The wall owner's public reply to a fragment: one reply per
// fragment, shown under the card for everyone, and gathered
// into the Q/A tab beside answered questions.

const sb = supabase as unknown as {
  from: (table: string) => any;
};

export type FragmentReply = {
  entry_id: string;
  reply: string;
  created_at: string;
  updated_at: string;
};

/** A fragment the owner replied to, with the reply attached.
    The entry comes through fetch_wall_entries, so visitors
    only ever receive public, visible, revealed fragments,
    while the owner also receives their hidden and private
    ones. Sealed fragments are excluded for everyone until
    their reveal date, message included. */
export type RepliedFragment = {
  entry: Entry;
  reply: string;
  replyCreatedAt: string;
  replyUpdatedAt: string;
};

async function fetchReplyRows(entryIds: string[]): Promise<FragmentReply[]> {
  if (entryIds.length === 0) return [];
  const rows: FragmentReply[] = [];
  // Chunked so a long wall never builds one giant query string.
  for (let i = 0; i < entryIds.length; i += 100) {
    const { data, error } = await sb
      .from("fragment_replies")
      .select("entry_id, reply, created_at, updated_at")
      .in("entry_id", entryIds.slice(i, i + 100));
    if (error) throw friendlyWriteError(error);
    rows.push(...((data ?? []) as FragmentReply[]));
  }
  return rows;
}

export async function fetchReplies(entryIds: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const row of await fetchReplyRows(entryIds)) {
    out.set(row.entry_id, row.reply);
  }
  return out;
}

/** Every replied-to fragment on a wall, newest reply first.
    Reply rows are also row-level-security gated in the
    database: a visitor cannot read a reply whose fragment
    is private, hidden, pending, sealed or on a suspended
    wall, even by asking the API directly. */
export async function fetchRepliedFragments(
  profileId: string,
): Promise<RepliedFragment[]> {
  const entries = await fetchEntries(profileId);
  const byId = new Map(entries.map((e) => [e.id, e]));
  const rows = await fetchReplyRows(entries.map((e) => e.id));
  return rows
    .flatMap((row) => {
      const entry = byId.get(row.entry_id);
      if (!entry || !row.reply.trim()) return [];
      return [
        {
          entry,
          reply: row.reply,
          replyCreatedAt: row.created_at,
          replyUpdatedAt: row.updated_at,
        },
      ];
    })
    .sort(
      (a, b) =>
        new Date(b.replyUpdatedAt).getTime() -
        new Date(a.replyUpdatedAt).getTime(),
    );
}

/** True when a replied fragment may be shown to visitors. */
export function repliedFragmentIsPublic(item: RepliedFragment): boolean {
  const e = item.entry;
  return (
    e.is_visible &&
    !e.is_private &&
    !e.pending_approval &&
    (!e.reveal_date || new Date(e.reveal_date).getTime() <= Date.now())
  );
}

export async function saveReply(entryId: string, reply: string): Promise<void> {
  const clean = reply.trim();
  if (clean.length < 1 || clean.length > 1000) {
    throw new Error("A reply is 1 to 1000 characters");
  }
  const { error } = await sb
    .from("fragment_replies")
    .upsert({ entry_id: entryId, reply: clean, updated_at: new Date().toISOString() }, { onConflict: "entry_id" });
  if (error) throw friendlyWriteError(error);
}

export async function deleteReply(entryId: string): Promise<void> {
  const { error } = await sb.from("fragment_replies").delete().eq("entry_id", entryId);
  if (error) throw friendlyWriteError(error);
}
