import { supabase } from "@/integrations/supabase/client";

// Polls: one question, 2 to 4 options, optional end date. One active
// poll per wall — creating a new one closes the one before it.
// A vote is ~120 bytes, so even thousands of votes are nothing
// against the free tier.

const sb = supabase as unknown as {
  from: (table: string) => any;
  rpc: (fn: string, args: Record<string, unknown>) => Promise<any>;
};

export type Poll = {
  id: string;
  profile_id: string;
  question: string;
  options: string[];
  expires_at: string | null;
  closed: boolean;
  created_at: string;
};

export type PollVote = {
  poll_id: string;
  visitor_id: string;
  option_index: number;
};

export function isPollOpen(poll: Poll): boolean {
  if (poll.closed) return false;
  if (poll.expires_at && new Date(poll.expires_at) <= new Date()) return false;
  return true;
}

export async function fetchPolls(profileId: string): Promise<Poll[]> {
  const { data, error } = await sb
    .from("polls")
    .select("id, profile_id, question, options, expires_at, closed, created_at")
    .eq("profile_id", profileId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as Poll[];
}

export async function fetchActivePoll(profileId: string): Promise<Poll | null> {
  try {
    const polls = await fetchPolls(profileId);
    return polls.find((p) => isPollOpen(p)) ?? null;
  } catch {
    return null;
  }
}

// The wall shows the latest poll, open or closed: closing a poll
// leaves its results on the wall (the close toast says so), and a
// new poll takes the spot when one opens. PollCard already renders
// a closed poll as results bars with "this poll is closed".
export async function fetchLatestPoll(profileId: string): Promise<Poll | null> {
  try {
    const polls = await fetchPolls(profileId);
    return polls.find((p) => isPollOpen(p)) ?? polls[0] ?? null;
  } catch {
    return null;
  }
}

export async function createPoll(input: {
  profile_id: string;
  question: string;
  options: string[];
  expires_at?: string | null;
}): Promise<Poll> {
  const question = input.question.trim();
  const options = input.options.map((o) => o.trim()).filter(Boolean);
  if (question.length < 3 || question.length > 200) {
    throw new Error("Ask a real question (3 to 200 characters)");
  }
  if (options.length < 2 || options.length > 4) {
    throw new Error("Give 2 to 4 options");
  }
  if (options.some((o) => o.length > 60)) {
    throw new Error("Keep each option under 60 characters");
  }
  // One active poll per wall: the old one closes when a new one opens.
  const current = await fetchActivePoll(input.profile_id);
  if (current) {
    await sb.from("polls").update({ closed: true }).eq("id", current.id);
  }
  const { data, error } = await sb
    .from("polls")
    .insert({
      profile_id: input.profile_id,
      question,
      options,
      expires_at: input.expires_at ?? null,
      closed: false,
    })
    .select("id, profile_id, question, options, expires_at, closed, created_at")
    .single();
  if (error) throw error;
  return data as Poll;
}

export async function closePoll(pollId: string): Promise<void> {
  const { error } = await sb.from("polls").update({ closed: true }).eq("id", pollId);
  if (error) throw error;
}

export async function deletePoll(pollId: string): Promise<void> {
  const { error } = await sb.from("polls").delete().eq("id", pollId);
  if (error) throw error;
}

/** Vote counts and my vote through fetch_poll_summary
    (migration 017): counts come back, raw visitor ids never
    do. Before 017 lands the function does not exist, so the
    old direct reads stay as a fallback and deploy order
    cannot break a live poll. */
async function fetchPollSummary(
  pollId: string,
  visitorId: string | null,
): Promise<{ counts: number[]; myVote: number | null } | null> {
  try {
    const { data, error } = await sb.rpc("fetch_poll_summary", {
      p_poll_id: pollId,
      p_visitor_id: visitorId,
    });
    if (error || !data) return null;
    const counts = Array.isArray(data.counts)
      ? data.counts.map((n: unknown) => Number(n) || 0)
      : [];
    return {
      counts,
      myVote: typeof data.my_vote === "number" ? data.my_vote : null,
    };
  } catch {
    return null;
  }
}

export async function fetchVoteCounts(
  pollId: string,
  optionCount = 4,
): Promise<number[]> {
  const summary = await fetchPollSummary(pollId, null);
  if (summary) {
    return Array.from({ length: optionCount }, (_, i) => summary.counts[i] ?? 0);
  }
  const counts = await Promise.all(
    Array.from({ length: optionCount }, async (_, i) => {
      const { count, error } = await sb
        .from("poll_votes")
        .select("id", { count: "exact", head: true })
        .eq("poll_id", pollId)
        .eq("option_index", i);
      if (error) throw error;
      return count ?? 0;
    }),
  );
  return counts;
}

export async function fetchMyVote(pollId: string, visitorId: string | null): Promise<number | null> {
  if (!visitorId) return null;
  const summary = await fetchPollSummary(pollId, visitorId);
  if (summary) return summary.myVote;
  const { data, error } = await sb
    .from("poll_votes")
    .select("option_index")
    .eq("poll_id", pollId)
    .eq("visitor_id", visitorId)
    .maybeSingle();
  if (error) throw error;
  return (data as { option_index: number } | null)?.option_index ?? null;
}

export async function vote(pollId: string, optionIndex: number, visitorId: string | null): Promise<string> {
  if (!visitorId) throw new Error("Could not tell this browser apart — try again");
  // The id is minted here so the caller can hand it to the notify
  // route, the same way fragments and questions do.
  const id = crypto.randomUUID();
  const { error } = await sb
    .from("poll_votes")
    .insert({ id, poll_id: pollId, visitor_id: visitorId, option_index: optionIndex });
  if (error) {
    // The unique (poll_id, visitor_id) row: this browser already voted.
    if (String((error as { code?: string }).code) === "23505") {
      throw new Error("This browser already voted on this poll");
    }
    throw error;
  }
  return id;
}
