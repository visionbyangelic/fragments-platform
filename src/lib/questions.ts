import { supabase } from "@/integrations/supabase/client";
import { pollWhileVisible } from "@/lib/polling";

export type Question = {
  id: string;
  profile_id: string;
  name: string | null;
  question: string;
  answer: string | null;
  is_anonymous: boolean;
  is_published: boolean;
  answered_at: string | null;
  /** The sender's wall username when they were signed in. Only ever
      shown to the wall's owner, and only when is_anonymous is false. */
  sender_username: string | null;
  /** A stable id for the browser it came from (localStorage), so
      questions from the same browser can be linked even when the
      sender was not logged in. Never a name on its own. */
  sender_visitor_id: string | null;
  created_at: string;
  updated_at: string;
};

const sb = supabase as unknown as {
  from: (table: string) => any;
  rpc: (fn: string, args?: Record<string, unknown>) => any;
};

// Safe columns only. Sender recording stays in the database for
// our own tracking; browsers never receive sender columns. The
// owner-only sender name arrives through fetch_wall_questions.
const QUESTION_COLUMNS =
  "id, profile_id, name, question, answer, is_anonymous, is_published, answered_at, created_at, updated_at";

export async function fetchQuestions(profileId: string): Promise<Question[]> {
  const { data, error } = await sb.rpc("fetch_wall_questions", {
    p_profile_id: profileId,
  });
  if (error) throw error;
  return ((data ?? []) as Question[]).map((q) => ({
    ...q,
    sender_visitor_id: null,
  }));
}

export type QuestionsPage = { questions: Question[]; hasMore: boolean };

export async function fetchQuestionsPage(
  profileId: string,
  cursor?: { created_at: string; id: string } | null,
): Promise<QuestionsPage> {
  const { data, error } = await sb.rpc("fetch_wall_questions_page", {
    p_profile_id: profileId,
    p_limit: 51,
    p_before_created: cursor?.created_at ?? null,
    p_before_id: cursor?.id ?? null,
  });
  if (!error) {
    const rows = ((data ?? []) as Question[]).map((q) => ({
      ...q,
      sender_visitor_id: null,
    }));
    return { questions: rows.slice(0, 50), hasMore: rows.length > 50 };
  }
  const all = await fetchQuestions(profileId);
  const rows = cursor
    ? all.filter(
        (q) =>
          q.created_at < cursor.created_at ||
          (q.created_at === cursor.created_at && q.id < cursor.id),
      )
    : all;
  return { questions: rows.slice(0, 50), hasMore: rows.length > 50 };
}

export async function submitQuestion(input: {
  profile_id: string;
  name: string | null;
  question: string;
  is_anonymous: boolean;
  /** The sender's own wall username. Only the caller ever passes
      their own — the database refuses anyone else's. Recorded even
      when is_anonymous is true; the owner only sees it when it is
      false; the stored name is our tracking record, never
      sent to a visitor browser. */
  sender_username?: string | null;
  /** The browser's visitor id, if one could be made. */
  sender_visitor_id?: string | null;
}): Promise<string> {
  const cleanQuestion = input.question.trim();
  if (cleanQuestion.length < 3 || cleanQuestion.length > 800) {
    throw new Error("Question must be between 3 and 800 characters.");
  }

  // Id minted here, not read back: an unpublished question is
  // not readable by its sender, so returning the row would fail.
  const id = crypto.randomUUID();
  // Only the columns migration 009 grants insert on. Naming
  // is_published, answer or answered_at here, even as false and
  // null, is refused with a column permission error, because a
  // sender must never be able to publish or answer their own
  // question. The column defaults already say unpublished and
  // unanswered, so leaving them out stores the same row.
  const { error } = await sb
    .from("questions")
    .insert({
      id,
      profile_id: input.profile_id,
      name: input.is_anonymous ? null : input.name?.trim() || null,
      question: cleanQuestion,
      is_anonymous: input.is_anonymous,
      sender_username: input.sender_username ?? null,
      sender_visitor_id: input.sender_visitor_id ?? null,
    });
  if (error) throw error;
  return id;
}

export async function answerQuestion(id: string, answer: string): Promise<void> {
  const cleanAnswer = answer.trim();
  if (cleanAnswer.length < 1 || cleanAnswer.length > 2000) {
    throw new Error("Answer must be between 1 and 2000 characters.");
  }

  const { error } = await sb
    .from("questions")
    .update({ answer: cleanAnswer, answered_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw error;
}

export async function setQuestionPublished(id: string, is_published: boolean): Promise<void> {
  const { error } = await sb.from("questions").update({ is_published }).eq("id", id);
  if (error) throw error;
}

export async function deleteQuestion(id: string): Promise<void> {
  const { error } = await sb.from("questions").delete().eq("id", id);
  if (error) throw error;
}

export function subscribeToQuestions(onChange: () => void, _profileId: string) {
  // Polling, not realtime: realtime payloads carry whole rows,
  // sender columns included. See subscribeToEntries.
  return pollWhileVisible(onChange);
}

export async function fetchRandomQuestion(profileId: string): Promise<Question | null> {
  const { count, error: countError } = await sb
    .from("questions_public")
    .select("id", { count: "exact", head: true })
    .eq("profile_id", profileId)
    .not("answer", "is", null);

  if (countError || !count || count === 0) return null;

  const randomOffset = Math.floor(Math.random() * count);

  const { data, error } = await sb
    .from("questions_public")
    .select(QUESTION_COLUMNS)
    .eq("profile_id", profileId)
    .not("answer", "is", null)
    .range(randomOffset, randomOffset)
    .maybeSingle();

  if (error || !data) return null;
  return {
    ...(data as Question),
    sender_username: null,
    sender_visitor_id: null,
  };
}
