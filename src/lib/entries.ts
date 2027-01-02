import { supabase } from "@/integrations/supabase/client";
import { pollWhileVisible } from "@/lib/polling";
import { friendlyWriteError } from "@/lib/friendly-error";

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
  /** Safety hold reason, owner only. Null for visitors. */
  safety_flag?: string | null;
  is_private: boolean;
  is_favorite: boolean;
  reveal_date: string | null;
  /** Owner opened a due sealed fragment. Absent before migration 032. */
  sealed_opened_at?: string | null;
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
  safety_flag?: string | null;
  /** Sent only for the owner: hidden even after it opens,
      until the owner unhides it. Absent before migration 033. */
  is_private?: boolean;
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

// dot: the composer swatch itself. Fixed, distinct colours so
// every dot is visible and tellable apart on every theme, even
// where the theme paints all fragment cards one colour.
export const FRAGMENT_COLORS = [
  { value: "blush", label: "Blush", token: "--frag-blush", dot: "#f9a8c9" },
  { value: "lavender", label: "Violet", token: "--frag-lavender", dot: "#8b5cf6" },
  { value: "lilac", label: "Lilac", token: "--frag-lilac", dot: "#e9d5ff" },
  { value: "sky", label: "Sky", token: "--frag-sky", dot: "#38bdf8" },
  { value: "mint", label: "Mint", token: "--frag-mint", dot: "#34d399" },
  { value: "peach", label: "Peach", token: "--frag-peach", dot: "#fb923c" },
  // Theme-derived, not fixed tints: they are mixed from the wall's
  // own palette at runtime, so they can never clash with the theme.
  { value: "accent", label: "Accent", token: "--frag-accent", dot: "var(--primary)" },
  { value: "muted", label: "Muted", token: "--frag-muted", dot: "#9ca3af" },
  { value: "plain", label: "Plain", token: "--frag-plain", dot: "#ffffff" },
  { value: "black", label: "Fully black", token: "--frag-black", dot: "#000000" },
] as const;

export function colorStyle(color: string): React.CSSProperties {
  if (color === "black") {
    return {
      background: "#000000",
      color: "#ffffff",
      border: "1px solid #3a3a3a",
    };
  }
  const found = FRAGMENT_COLORS.find((c) => c.value === color) ?? FRAGMENT_COLORS[0];
  return {
    background: `var(${found.token})`,
    color: "var(--frag-foreground)",
    border: "1px solid var(--frag-border, transparent)",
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

// One page of the wall, latest first, featured leading page one.
export async function fetchEntriesPage(
  profileId: string,
  opts: {
    cursor?: { created_at: string; id: string } | null;
    search?: string;
    featuredIds?: string[];
    favouritesOnly?: boolean;
    /** Public favorites live in their own strip, so Latest
        leaves them out instead of showing every kept card
        twice. Hidden and private favorites are untouched. */
    excludeFavorites?: boolean;
  } = {},
): Promise<EntriesPage> {
  let { data, error } = await sb.rpc("fetch_wall_entries_page", {
    p_profile_id: profileId,
    p_limit: WALL_PAGE_SIZE + 1,
    p_before_created: opts.cursor?.created_at ?? null,
    p_before_id: opts.cursor?.id ?? null,
    p_search: opts.search?.trim() || null,
    p_featured_ids: opts.featuredIds ?? [],
    p_favourites_only: opts.favouritesOnly ?? false,
    p_exclude_favorites: opts.excludeFavorites ?? false,
  });
  if (error) {
    // Migration 034 not applied yet: retry without the
    // exclude-favorites argument. Latest may repeat a
    // favorite until that migration runs, but walls keep
    // loading either side of it.
    const retry = await sb.rpc("fetch_wall_entries_page", {
      p_profile_id: profileId,
      p_limit: WALL_PAGE_SIZE + 1,
      p_before_created: opts.cursor?.created_at ?? null,
      p_before_id: opts.cursor?.id ?? null,
      p_search: opts.search?.trim() || null,
      p_featured_ids: opts.featuredIds ?? [],
      p_favourites_only: opts.favouritesOnly ?? false,
    } as never);
    data = retry.data;
    error = retry.error;
  }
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
  throw error;
}
export type WallCounts = {
  fragments: number;
  sealed: number;
  reactions: number;
  qa: number;
  /** Public favorites only. Absent before migration 034. */
  favorites?: number;
};

// True totals for the stats row, one call.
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
    favorites: Number(data.favorites) || 0,
  };
}

export type FavoriteEntriesPage = {
  entries: Entry[];
  count: number;
  hasMore: boolean;
};

function publicEntry(row: Entry): Entry {
  return {
    ...row,
    sender_username: null,
    sender_hidden: false,
    sender_visitor_id: null,
  };
}

// Public favorites only, read through entries_public. That
// view is the privacy gate: visible, not private, not
// pending, not safety-held, sealed day arrived, wall not
// suspended. A private kept fragment cannot arrive here;
// it joins Favorites only after the owner unhides it.
// The exact count rides with every page, so See all stays
// honest past the first 50.
export async function fetchFavoriteEntriesPage(
  profileId: string,
  opts: {
    cursor?: { created_at: string; id: string } | null;
    limit?: number;
    featuredIds?: string[];
  } = {},
): Promise<FavoriteEntriesPage> {
  const limit = Math.min(Math.max(opts.limit ?? WALL_PAGE_SIZE, 1), WALL_PAGE_SIZE);
  let query = sb
    .from("entries_public")
    .select(ENTRY_COLUMNS, { count: "exact" })
    .eq("profile_id", profileId)
    .eq("is_favorite", true)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit + 1);
  if (opts.cursor) {
    query = query.or(
      `created_at.lt.${opts.cursor.created_at},and(created_at.eq.${opts.cursor.created_at},id.lt.${opts.cursor.id})`,
    );
  }
  const { data, error, count } = await query;
  if (error) throw error;
  let rows = ((data ?? []) as Entry[]).map(publicEntry);
  const hasMore = rows.length > limit;
  rows = rows.slice(0, limit);

  // Featured favorites lead the strip even when they are old
  // enough to sit beyond this page. Featured data itself is
  // untouched; this only orders the Favorites surface and
  // marks those cards Featured inside it.
  const featuredIds = (opts.featuredIds ?? []).slice(0, 5);
  if (!opts.cursor && featuredIds.length > 0) {
    const featured = await sb
      .from("entries_public")
      .select(ENTRY_COLUMNS)
      .eq("profile_id", profileId)
      .eq("is_favorite", true)
      .in("id", featuredIds);
    if (!featured.error) {
      const byId = new Map<string, Entry>();
      for (const row of rows) byId.set(row.id, row);
      for (const row of (featured.data ?? []) as Entry[]) {
        byId.set(row.id, publicEntry(row));
      }
      rows = [...byId.values()]
        .sort((a, b) => {
          const rank = (id: string) => {
            const i = featuredIds.indexOf(id);
            return i === -1 ? 100 : i;
          };
          return (
            rank(a.id) - rank(b.id) ||
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
          );
        })
        .slice(0, limit);
    }
  }
  return { entries: rows, count: count ?? rows.length, hasMore };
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
      gate. It arrives hidden, like any hidden fragment,
      until the owner taps Unhide. */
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
      // Only-for-you fragments use the ordinary hidden state:
      // they arrive off the wall automatically. Unhide is the
      // owner's Show for them. Approve-first fragments also
      // arrive hidden while they wait.
      is_visible: !input.approve_mode && !input.is_private,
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
  if (error) throw friendlyWriteError(error);
  return id;
}

export async function setEntryVisibility(id: string, is_visible: boolean): Promise<void> {
  // Showing or hiding settles any approve-first wait either way,
  // so the fragment leaves the queue. Before migration 010 the
  // pending column does not exist and that update fails; retry
  // with visibility alone, which is all older walls ever had.
  const settled = await sb
    .from("entries")
    .update({
      is_visible,
      pending_approval: false,
      ...(is_visible
        ? { safety_flag: null, safety_reviewed_at: new Date().toISOString() }
        : {}),
    })
    .eq("id", id);
  if (!settled.error) return;
  const retry = await sb
    .from("entries")
    .update({ is_visible, pending_approval: false })
    .eq("id", id);
  if (!retry.error) return;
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

// Unhide an only-for-you fragment. There is no separate
// private/public switch: private fragments arrive hidden,
// Unhide shows one on the wall, and the ordinary Hide button
// hides it again. This goes through a database function, not
// a broad update grant on is_private: the function checks
// ownership and refuses to unhide a safety-held,
// approval-waiting or not-yet-open sealed fragment.
export async function unhidePrivateEntry(id: string): Promise<void> {
  const { data, error } = await sb.rpc("unhide_private_entry", {
    p_entry_id: id,
  });
  if (error) throw error;
  if (data !== true) {
    throw new Error("Only the wall owner can unhide this fragment.");
  }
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

// Block the sender of a fragment by hashed fingerprint. The
// database stores only hashes; the owner never sees the
// visitor id or a hidden username. False means there was no
// fingerprint to block.
export async function blockEntrySender(id: string): Promise<boolean> {
  const { data, error } = await sb.rpc("block_sender_for_entry", {
    p_entry_id: id,
  });
  if (error) throw error;
  return data === true;
}


// A sealed fragment whose day has arrived and whose owner has
// not opened it yet. Pending and safety-held pieces stay in the
// approval queue first; private pieces are owner-only here, the
// same as everywhere else.
export function isSealedReady(entry: Entry, now = Date.now()): boolean {
  return Boolean(
    entry.reveal_date &&
      new Date(entry.reveal_date).getTime() <= now &&
      !entry.sealed_opened_at &&
      !(entry.pending_approval && !entry.is_visible) &&
      !entry.safety_flag,
  );
}

const openedSealedKey = (profileId: string) =>
  `fragments-opened-sealed:${profileId}`;

// Before migration 032 the opened mark lives on this browser, so
// the ready card still works and does not nag after opening.
export function readOpenedSealedIds(profileId: string): string[] {
  try {
    const raw = localStorage.getItem(openedSealedKey(profileId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === "string")
      : [];
  } catch {
    return [];
  }
}

export function rememberOpenedSealed(profileId: string, entryId: string) {
  try {
    const ids = new Set(readOpenedSealedIds(profileId));
    ids.add(entryId);
    localStorage.setItem(openedSealedKey(profileId), JSON.stringify([...ids]));
  } catch {
    /* storage is a convenience, never a blocker */
  }
}

// Due, unopened sealed fragments for the owner, message included.
// The database function checks ownership and the reveal date, so
// a future sealed message can never arrive through here. Null
// means migration 032 has not run yet; callers fall back to the
// entries already loaded plus the browser opened mark.
export async function fetchOwnerSealedReadyEntries(
  profileId: string,
): Promise<Entry[] | null> {
  const { data, error } = await sb.rpc("fetch_owner_sealed_ready", {
    p_profile_id: profileId,
  });
  if (error) return null;
  return ((data ?? []) as Entry[]).map((e) => ({
    ...e,
    sender_visitor_id: null,
  }));
}

export async function markSealedOpened(
  profileId: string,
  entryId: string,
): Promise<void> {
  rememberOpenedSealed(profileId, entryId);
  const { error } = await sb.rpc("mark_sealed_opened", {
    p_entry_id: entryId,
  });
  if (!error) return;
  // Migration 032 not applied yet: the browser mark above is the
  // record for now. Never block opening on bookkeeping.
}
