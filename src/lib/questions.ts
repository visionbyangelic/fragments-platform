import { supabase } from "@/integrations/supabase/client";
import { friendlyWriteError } from "@/lib/friendly-error";
import { pollWhileVisible } from "@/lib/polling";

export type Question = {
  id: string;
  profile_id: string;
  name: string | null;
  question: string;
  answer: string | null;
  is_anonymous: boolean;
  is_published: boolean;
  pending_approval?: boolean;
  /** Owner deliberately hid it. Future auto-posting and the
      backfill must leave it hidden. */
  owner_hidden?: boolean;
  /** Safety hold reason, owner only. Null for visitors. */
  safety_flag?: string | null;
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
  throw error;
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

  // Id minted here, not read back. A safe question is posted
  // to the wall by the database trigger, but a safety-held
  // one is not readable by its sender, so returning the row
  // would fail for exactly the rows that need privacy.
  const id = crypto.randomUUID();
  // Only the columns migration 009 grants insert on. Naming
  // is_published, answer or answered_at here, even as false and
  // null, is refused with a column permission error, because a
  // sender must never be able to publish or answer their own
  // question. The database trigger does the publishing: safe
  // questions go straight onto the wall, flagged slurs and
  // threats stay private for owner approval.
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
  if (error) throw friendlyWriteError(error);
  return id;
}

// owner_hidden arrives with migration 031. Until it runs, a
// write naming it would fail, so retry once without it rather
// than breaking answering or hiding on the live site.
async function updateQuestion(
  id: string,
  values: Record<string, unknown>,
): Promise<void> {
  const { error } = await sb.from("questions").update(values).eq("id", id);
  if (!error) return;
  const message = String(error.message ?? error);
  if (!("owner_hidden" in values) || !/owner_hidden/.test(message)) throw error;
  const { owner_hidden: _dropped, ...rest } = values;
  const retry = await sb.from("questions").update(rest).eq("id", id);
  if (retry.error) throw retry.error;
}

export async function answerQuestion(id: string, answer: string): Promise<void> {
  const cleanAnswer = answer.trim();
  if (cleanAnswer.length < 1 || cleanAnswer.length > 2000) {
    throw new Error("Answer must be between 1 and 2000 characters.");
  }

  // The question is already live waiting. Answering publishes
  // the answer in the same update and clears any earlier hide,
  // because answering is the owner choosing to show it.
  await updateQuestion(id, {
    answer: cleanAnswer,
    answered_at: new Date().toISOString(),
    is_published: true,
    owner_hidden: false,
  });
}

export async function setQuestionPublished(id: string, is_published: boolean): Promise<void> {
  // Hiding is recorded as the owner's choice, so auto-posting
  // and any migration rerun never put it back on the wall.
  await updateQuestion(id, { is_published, owner_hidden: !is_published });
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

// Approve a safety-held question. Approval is the owner
// confirming it, so it then posts to the wall like any other
// question, answered or still waiting.
export async function approveSafetyQuestion(id: string): Promise<void> {
  await updateQuestion(id, {
    pending_approval: false,
    safety_flag: null,
    safety_reviewed_at: new Date().toISOString(),
    is_published: true,
    owner_hidden: false,
  });
}

// Hide a safety-held question for good. The flag stays, so it
// cannot be answered or published later by accident.
export async function hideSafetyQuestion(id: string): Promise<void> {
  await updateQuestion(id, {
    pending_approval: false,
    is_published: false,
    owner_hidden: true,
  });
}

export async function blockQuestionSender(id: string): Promise<boolean> {
  const { data, error } = await sb.rpc("block_sender_for_question", {
    p_question_id: id,
  });
  if (error) throw error;
  return data === true;
}
