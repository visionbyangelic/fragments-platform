import { supabase } from "@/integrations/supabase/client";

export type Entry = {
  id: string;
  profile_id: string;
  name: string | null;
  message: string;
  color: string;
  shape: string;
  is_visible: boolean;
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

export async function fetchSealedEntries(profileId: string): Promise<SealedEntry[]> {
  const { data, error } = await sb
    .from("sealed_entries")
    .select("id, profile_id, name, reveal_date, created_at")
    .eq("profile_id", profileId)
    .order("reveal_date", { ascending: true });
  if (error) throw error;
  return (data ?? []) as SealedEntry[];
}

export async function submitEntry(input: {
  profile_id: string;
  name: string | null;
  message: string;
  color: string;
  reveal_date?: string | null;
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
      is_private: false,
      is_visible: true,
      reveal_date: input.reveal_date ?? null,
      sender_username: input.sender_username ?? null,
      sender_hidden: input.sender_hidden ?? false,
      sender_visitor_id: input.sender_visitor_id ?? null,
    });
  if (error) throw error;
  return id;
}

export async function setEntryVisibility(id: string, is_visible: boolean): Promise<void> {
  const { error } = await sb.from("entries").update({ is_visible }).eq("id", id);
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
  // subscribed browsers, sender columns included. A 30 second
  // refetch keeps the wall fresh without that leak.
  const timer = setInterval(onChange, 30_000);
  return () => clearInterval(timer);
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
