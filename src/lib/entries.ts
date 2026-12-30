import { supabase } from "@/integrations/supabase/client";
import { pollWhileVisible } from "@/lib/polling";

export type Entry = {
  id: string;
  profile_id: string;
  name: string | null;
  message: string;
  color: string;
  shape: string;
  is_visible: boolean;
  /** Waiting in the owner's approve-first queue: hidden from
      visitors until approved or kept hidden. Absent before
      migration 010, which reads as not pending. */
  pending_approval?: boolean;
  is_private: boolean;
  is_favorite: boolean;
  reveal_date: string | null;
  /** The sender's wall username when they were signed in. Only ever
      shown to the wall's owner, and only when sender_hidden is false. */
  sender_username: string | null;
  /** True when the sender left it anonymously: the name is recorded
      for our own tracking, but the owner cannot see it now. */
  sender_hidden: boolean;
  /** A stable id for the browser it came from (localStorage), so
      fragments from the same browser can be linked even when the
      sender was not logged in. Never a name on its own. */
  sender_visitor_id: string | null;
  created_at: string;
};

// A sealed fragment before its reveal date. The database view only
// exposes these safe fields; the message itself stays unreadable
// through the API until the date arrives, even for the wall's owner.
export type SealedEntry = {
  id: string;
  profile_id: string;
  name: string | null;
  reveal_date: string;
  created_at: string;
  /** Owner view only: false while a sealed fragment waits in the
      approve-first queue, so no placeholder shows visitors yet. */
  is_visible?: boolean;
  pending_approval?: boolean;
};

// The generated Database type does not yet include our tables, so we use a
// loosely typed client for these queries.
const sb = supabase as unknown as {
  from: (table: string) => any;
  rpc: (fn: string, args?: Record<string, unknown>) => any;
};

// Columns a browser may ever receive for a fragment. Sender
// recording stays in the database for our own tracking; the
// sender columns are never selected here. The owner-only sender
// name arrives through fetch_wall_entries, which checks who is
// asking and whether the sender hid.
const ENTRY_COLUMNS =
  "id, profile_id, name, message, color, shape, is_visible, is_private, is_favorite, reveal_date, created_at";

export const FRAGMENT_COLORS = [
  { value: "blush", label: "Blush", token: "--frag-blush" },
  { value: "lavender", label: "Lavender", token: "--frag-lavender" },
  { value: "lilac", label: "Lilac", token: "--frag-lilac" },
  { value: "sky", label: "Sky", token: "--frag-sky" },
  { value: "mint", label: "Mint", token: "--frag-mint" },
  { value: "peach", label: "Peach", token: "--frag-peach" },
  // Theme-derived, not fixed tints: they are mixed from the wall's
  // own palette at runtime, so they can never clash with the theme.
  { value: "accent", label: "Accent", token: "--frag-accent" },
  { value: "muted", label: "Muted", token: "--frag-muted" },
  { value: "plain", label: "Plain", token: "--card" },
] as const;

export function colorStyle(color: string): React.CSSProperties {
  const found = FRAGMENT_COLORS.find((c) => c.value === color) ?? FRAGMENT_COLORS[0];
  return {
    background: `var(${found.token})`,
    color: "var(--frag-foreground)",
  };
}

// The wall owns the corners now: every fragment card uses the wall's
// own radius (the theme's, or the card style the owner picked). The
// sender's old shape choice is gone from the form, and stored shapes
// no longer change how a card looks — a cloud corner on a Polaroid
// wall was the bug. The shape column stays in the database, unread.

export async function fetchEntries(profileId: string): Promise<Entry[]> {
  const { data, error } = await sb.rpc("fetch_wall_entries", {
    p_profile_id: profileId,
  });
  if (error) throw error;
  return ((data ?? []) as Entry[]).map((e) => ({
    ...e,
    sender_visitor_id: null,
  }));
}

export const WALL_PAGE_SIZE = 50;

export type EntriesPage = { entries: Entry[]; hasMore: boolean };

// One page of the wall, latest first, featured leading page
// one. Before migration 018 the paged function does not exist,
// so fall back to the old full read and slice it here: the
// wall looks identical, it just costs what it always did
// until 018 lands.
export async function fetchEntriesPage(
  profileId: string,
  opts: {
    cursor?: { created_at: string; id: string } | null;
    search?: string;
    featuredId?: string | null;
    favouritesOnly?: boolean;
  } = {},
): Promise<EntriesPage> {
  const { data, error } = await sb.rpc("fetch_wall_entries_page", {
    p_profile_id: profileId,
    p_limit: WALL_PAGE_SIZE + 1,
    p_before_created: opts.cursor?.created_at ?? null,
    p_before_id: opts.cursor?.id ?? null,
    p_search: opts.search?.trim() || null,
    p_featured_id: opts.featuredId ?? null,
    p_favourites_only: opts.favouritesOnly ?? false,
  });
  if (!error) {
    const rows = ((data ?? []) as Entry[]).map((e) => ({
      ...e,
      sender_visitor_id: null,
    }));
    return {
      entries: rows.slice(0, WALL_PAGE_SIZE),
      hasMore: rows.length > WALL_PAGE_SIZE,
    };
  }
  const all = await fetchEntries(profileId);
  const q = opts.search?.trim().toLowerCase();
  let rows = all.filter(
    (e) =>
      (!opts.favouritesOnly || e.is_favorite) &&
      (!q ||
        e.message.toLowerCase().includes(q) ||
        (e.name ?? "").toLowerCase().includes(q)),
  );
  if (opts.featuredId && !opts.cursor && !q) {
    rows = [...rows].sort((a, b) =>
      a.id === opts.featuredId ? -1 : b.id === opts.featuredId ? 1 : 0,
    );
  }
  if (opts.cursor) {
    rows = rows.filter(
      (e) =>
        e.id !== opts.featuredId &&
        (e.created_at < opts.cursor!.created_at ||
          (e.created_at === opts.cursor!.created_at && e.id < opts.cursor!.id)),
    );
  }
  return {
    entries: rows.slice(0, WALL_PAGE_SIZE),
    hasMore: rows.length > WALL_PAGE_SIZE,
  };
}

export type WallCounts = {
  fragments: number;
  sealed: number;
  reactions: number;
  qa: number;
};

// True totals for the stats row, one call. Null before 018;
// callers fall back to counting what is loaded.
export async function fetchWallCounts(
  profileId: string,
): Promise<WallCounts | null> {
  const { data, error } = await sb.rpc("fetch_wall_counts", {
    p_profile_id: profileId,
  });
  if (error || !data) return null;
  return {
    fragments: Number(data.fragments) || 0,
    sealed: Number(data.sealed) || 0,
    reactions: Number(data.reactions) || 0,
    qa: Number(data.qa) || 0,
  };
}

export async function fetchSealedEntries(profileId: string): Promise<SealedEntry[]> {
  const { data, error } = await sb
    .from("sealed_entries")
    .select("id, profile_id, name, reveal_date, created_at")
    .eq("profile_id", profileId)
    .order("reveal_date", { ascending: true });
  if (error) throw error;
  return (data ?? []) as SealedEntry[];
}

// The owner's sealed list, pending ones included. The public
// sealed_entries view only shows approved placeholders, so a
// sealed fragment waiting for approval would be invisible to
// everyone, owner included, without this. The function returns
// nothing to anyone but the owner (or platform admin) and never
// returns the message. Before migration 010 it does not exist,
// so fall back to the public view: approve-first is off then,
// and every sealed fragment is already a public placeholder.
export async function fetchOwnerSealedEntries(profileId: string): Promise<SealedEntry[]> {
  const { data, error } = await sb.rpc("fetch_owner_sealed", {
    p_profile_id: profileId,
  });
  if (!error) return (data ?? []) as SealedEntry[];
  return fetchSealedEntries(profileId);
}

export async function submitEntry(input: {
  profile_id: string;
  name: string | null;
  message: string;
  color: string;
  reveal_date?: string | null;
  /** Only for the wall's owner: the row is marked private, so
      every visitor read path (fetch_wall_entries, entries_public,
      sealed_entries, the entry id policy, all since migration
      009) leaves it out entirely. The owner reads it in their
      gate. It never appears on the public wall. */
  is_private?: boolean;
  /** The wall is approve-first: the fragment lands hidden in the
      owner's queue instead of going straight onto the wall. */
  approve_mode?: boolean;
  /** The sender's own wall username. Only the caller ever passes
      their own — the database refuses anyone else's. Recorded even
      when the sender chose anonymous (see sender_hidden). */
  sender_username?: string | null;
  /** True when the sender left it anonymously: the name is stored
      but the owner cannot see it. */
  sender_hidden?: boolean;
  /** The browser's visitor id, if one could be made. */
  sender_visitor_id?: string | null;
}): Promise<string> {
  // The id is minted here, not read back: a sealed fragment's row
  // is not readable by its sender, so asking the database to
  // return it would fail the whole insert.
  const id = crypto.randomUUID();
  const { error } = await sb
    .from("entries")
    .insert({
      id,
      profile_id: input.profile_id,
      name: input.name,
      message: input.message,
      color: input.color,
      is_private: input.is_private ?? false,
      // A private fragment still arrives "visible" in the owner's
      // sense (not hidden, not waiting), it is the private mark
      // that keeps it off the public wall. On an approve-first
      // wall it waits hidden like any other fragment, and
      // approving it keeps it private.
      is_visible: !input.approve_mode,
      // Only named when approve-first is on, which can only be
      // true once migration 010 has added the column. Naming it
      // on every insert would break sending on walls that have
      // not applied the migration yet.
      ...(input.approve_mode ? { pending_approval: true } : {}),
      reveal_date: input.reveal_date ?? null,
      sender_username: input.sender_username ?? null,
      sender_hidden: input.sender_hidden ?? false,
      sender_visitor_id: input.sender_visitor_id ?? null,
    });
  if (error) throw error;
  return id;
}

export async function setEntryVisibility(id: string, is_visible: boolean): Promise<void> {
  // Showing or hiding settles any approve-first wait either way,
  // so the fragment leaves the queue. Before migration 010 the
  // pending column does not exist and that update fails; retry
  // with visibility alone, which is all older walls ever had.
  const settled = await sb
    .from("entries")
    .update({ is_visible, pending_approval: false })
    .eq("id", id);
  if (!settled.error) return;
  const { error } = await sb.from("entries").update({ is_visible }).eq("id", id);
  if (error) throw error;
}

// Keep a pending fragment hidden for good: it leaves the queue
// and stays off the wall, in the owner's inbox like any other
// hidden fragment. Only reachable once migration 010 is in,
// because the queue itself only exists then.
export async function dismissPendingEntry(id: string): Promise<void> {
  const { error } = await sb
    .from("entries")
    .update({ pending_approval: false })
    .eq("id", id);
  if (error) throw error;
}

// Put a fragment back into the approve-first queue exactly as it
// was. Undoing a delete uses this when the fragment was waiting:
// the soft-hide that starts a delete clears the waiting mark, so
// restoring visibility alone would lose its place in the queue.
export async function restorePendingEntry(id: string): Promise<void> {
  const { error } = await sb
    .from("entries")
    .update({ is_visible: false, pending_approval: true })
    .eq("id", id);
  if (error) throw error;
}

export async function setEntryFavorite(id: string, is_favorite: boolean): Promise<void> {
  const { error } = await sb.from("entries").update({ is_favorite }).eq("id", id);
  if (error) throw error;
}

export async function deleteEntry(id: string): Promise<void> {
  const { error } = await sb.from("entries").delete().eq("id", id);
  if (error) throw error;
}

export function subscribeToEntries(onChange: () => void, _profileId: string) {
  // Polling, not realtime: realtime payloads carry whole rows to
  // subscribed browsers, sender columns included. A 60 second
  // refetch while the tab is visible keeps the wall fresh without that leak.
  return pollWhileVisible(onChange);
}

export async function fetchRandomEntry(profileId: string): Promise<Entry | null> {
  const { count, error: countError } = await sb
    .from("entries_public")
    .select("id", { count: "exact", head: true })
    .eq("profile_id", profileId);

  if (countError || !count || count === 0) return null;

  const randomOffset = Math.floor(Math.random() * count);

  const { data, error } = await sb
    .from("entries_public")
    .select(ENTRY_COLUMNS)
    .eq("profile_id", profileId)
    .range(randomOffset, randomOffset)
    .maybeSingle();

  if (error || !data) return null;
  return {
    ...(data as Entry),
    sender_username: null,
    sender_hidden: false,
    sender_visitor_id: null,
  };
}
