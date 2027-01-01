import { supabase } from "@/integrations/supabase/client";

// The public note behind a shared link. A fragment share link
// is /<username>?fragment=<id> and a Q&A share link is
// /<username>?qa=<id>: the page is the owner's wall, and the
// share thumbnail shows the note itself. Only the public views
// are read here, so a private, hidden, sealed, pending or
// unpublished note can never reach a thumbnail, and sender
// recording columns are never selected.

export const SHARE_ID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface PublicNote {
  kind: "fragment" | "qa";
  id: string;
  username: string;
  ownerName: string;
  avatarUrl: string | null;
  /** Signed name, or null when the sender stayed anonymous. */
  senderName: string | null;
  /** The fragment words, or the question words. */
  text: string;
  /** The owner's published Q&A answer, or their public reply
      to a fragment. Null when they have not responded. */
  answer: string | null;
}

const sb = supabase as unknown as {
  from: (table: string) => any;
};

async function fetchWall(username: string) {
  const { data } = await sb
    .from("profiles")
    .select("id, username, display_name, suspended, timeline_avatar_url")
    .eq("username", username.toLowerCase())
    .maybeSingle();
  if (!data || data.suspended) return null;
  return data;
}

export async function fetchPublicFragment(
  username: string,
  fragmentId: string,
): Promise<PublicNote | null> {
  if (!SHARE_ID_RE.test(fragmentId)) return null;
  try {
    const wall = await fetchWall(username);
    if (!wall) return null;
    // entries_public already holds only visible, non-private,
    // revealed fragments, with safe columns only.
    const { data } = await sb
      .from("entries_public")
      .select("id, name, message")
      .eq("id", fragmentId)
      .eq("profile_id", wall.id)
      .maybeSingle();
    if (!data?.message?.trim()) return null;
    // The owner's reply rides along only after the fragment
    // itself passed the public view above. fragment_replies is
    // row-level-security gated the same way, so a reply on a
    // private, hidden, sealed or suspended-wall fragment can
    // never be read here either.
    const { data: replyRow } = await sb
      .from("fragment_replies")
      .select("reply")
      .eq("entry_id", data.id)
      .maybeSingle();
    return {
      kind: "fragment",
      id: data.id,
      username: wall.username,
      ownerName: wall.display_name?.trim() || wall.username,
      avatarUrl: wall.timeline_avatar_url ?? null,
      senderName: data.name?.trim() || null,
      text: data.message.trim(),
      answer: replyRow?.reply?.trim() || null,
    };
  } catch {
    return null;
  }
}

export async function fetchPublicQuestion(
  username: string,
  questionId: string,
): Promise<PublicNote | null> {
  if (!SHARE_ID_RE.test(questionId)) return null;
  try {
    const wall = await fetchWall(username);
    if (!wall) return null;
    // questions_public holds published questions only. An
    // anonymous asker's name is masked here even if an old row
    // still carries one.
    const { data } = await sb
      .from("questions_public")
      .select("id, name, question, answer, is_anonymous")
      .eq("id", questionId)
      .eq("profile_id", wall.id)
      .maybeSingle();
    if (!data?.question?.trim()) return null;
    return {
      kind: "qa",
      id: data.id,
      username: wall.username,
      ownerName: wall.display_name?.trim() || wall.username,
      avatarUrl: wall.timeline_avatar_url ?? null,
      senderName: data.is_anonymous ? null : data.name?.trim() || null,
      text: data.question.trim(),
      answer: data.answer?.trim() || null,
    };
  } catch {
    return null;
  }
}

/** One line of a note, cut at a word, for meta descriptions. */
export function noteExcerpt(text: string, limit = 155): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= limit) return flat;
  return `${flat.slice(0, limit - 3).replace(/\s+\S*$/, "")}…`;
}
