import { supabase } from "@/integrations/supabase/client";

// "How well do you know me?" quizzes: a wall owner writes 3 to 10
// multiple-choice or true/false questions, visitors play them on
// the wall, and the owner sees every score in the gate. The
// leaderboard is private by default and the owner flips it public
// per quiz. The board ranks by best score, then by how few tries
// it took to reach it, then by whether the best attempt got the
// owner's killer question right, then by whoever got there first —
// so replaying can raise your score but every extra try costs you
// the tie-break. One active quiz per wall, like polls: creating a
// new one closes the one before it.

const sb = supabase as unknown as {
  from: (table: string) => any;
};

export type QuizQuestionKind = "mc" | "tf";

export type QuizQuestion = {
  id: string;
  quiz_id: string;
  question: string;
  kind: QuizQuestionKind;
  options: string[];
  correct_index: number;
  position: number;
};

export type Quiz = {
  id: string;
  profile_id: string;
  title: string;
  leaderboard_public: boolean;
  closed: boolean;
  /** The owner's tie-breaker question, or null when none is picked. */
  killer_question_id: string | null;
  created_at: string;
};

export type QuizAttempt = {
  id: string;
  quiz_id: string;
  visitor_id: string;
  player_name: string;
  score: number;
  total: number;
  /** Question ids this attempt got right; null on plays from before
      this was recorded, which simply cannot claim the killer. */
  answers: string[] | null;
  created_at: string;
};

export type LeaderboardEntry = {
  visitor_id: string;
  player_name: string;
  score: number;
  total: number;
  /** Tries it took to reach the best score. */
  attempts: number;
  /** Whether the best attempt got the killer question right:
      true, false, or null when there is no killer question or the
      play predates per-question answers. */
  killer_correct: boolean | null;
  /** When the best score was set. */
  created_at: string;
};

export type QuizQuestionInput = {
  question: string;
  kind: QuizQuestionKind;
  /** 2 to 4 options for multiple choice; ["True", "False"] for true/false. */
  options: string[];
  correct_index: number;
};

export function isQuizOpen(quiz: Quiz): boolean {
  return !quiz.closed;
}

export async function fetchQuizzes(profileId: string): Promise<Quiz[]> {
  const { data, error } = await sb
    .from("quizzes")
    .select("*")
    .eq("profile_id", profileId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as Quiz[];
}

export async function fetchActiveQuiz(profileId: string): Promise<Quiz | null> {
  try {
    const quizzes = await fetchQuizzes(profileId);
    return quizzes.find((q) => isQuizOpen(q)) ?? null;
  } catch {
    return null;
  }
}

export async function fetchQuestions(quizId: string): Promise<QuizQuestion[]> {
  const { data, error } = await sb
    .from("quiz_questions")
    .select("*")
    .eq("quiz_id", quizId)
    .order("position", { ascending: true });
  if (error) throw error;
  return (data ?? []) as QuizQuestion[];
}

function validateQuestions(questions: QuizQuestionInput[]): void {
  if (questions.length < 3 || questions.length > 10) {
    throw new Error("A quiz needs 3 to 10 questions");
  }
  for (const q of questions) {
    const text = q.question.trim();
    if (text.length < 3 || text.length > 200) {
      throw new Error("Keep each question between 3 and 200 characters");
    }
    if (q.kind === "tf") {
      if (q.correct_index !== 0 && q.correct_index !== 1) {
        throw new Error("Pick the right answer for every question");
      }
    } else {
      const options = q.options.map((o) => o.trim()).filter(Boolean);
      if (options.length < 2 || options.length > 4) {
        throw new Error("Give 2 to 4 options for every question");
      }
      if (options.some((o) => o.length > 60)) {
        throw new Error("Keep each option under 60 characters");
      }
      if (q.correct_index < 0 || q.correct_index >= options.length) {
        throw new Error("Pick the right answer for every question");
      }
    }
  }
}

export async function createQuiz(input: {
  profile_id: string;
  title: string;
  questions: QuizQuestionInput[];
  /** Index of the owner's killer question, or null for none. */
  killer_question_index?: number | null;
}): Promise<Quiz> {
  const title = input.title.trim();
  if (title.length < 3 || title.length > 80) {
    throw new Error("Give your quiz a title (3 to 80 characters)");
  }
  validateQuestions(input.questions);
  // One active quiz per wall: the old one closes when a new one opens.
  const current = await fetchActiveQuiz(input.profile_id);
  if (current) {
    await sb.from("quizzes").update({ closed: true }).eq("id", current.id);
  }
  const { data, error } = await sb
    .from("quizzes")
    .insert({
      profile_id: input.profile_id,
      title,
      leaderboard_public: false,
      closed: false,
    })
    .select("*")
    .single();
  if (error) throw error;
  const quiz = data as Quiz;
  const rows = input.questions.map((q, i) => ({
    quiz_id: quiz.id,
    question: q.question.trim(),
    kind: q.kind,
    options:
      q.kind === "tf"
        ? ["True", "False"]
        : q.options.map((o) => o.trim()).filter(Boolean),
    correct_index: q.correct_index,
    position: i,
  }));
  const { data: saved, error: qError } = await sb
    .from("quiz_questions")
    .insert(rows)
    .select("id, position");
  if (qError) {
    // The quiz exists but its questions did not save: do not leave a
    // broken empty quiz on the wall.
    await sb.from("quizzes").delete().eq("id", quiz.id);
    throw qError;
  }
  // The killer question is picked by position in the form, but the
  // board reads it by id, so point the quiz at the saved question.
  // If this fails the quiz still goes live — the owner can pick the
  // killer question in the gate instead.
  const killerIndex = input.killer_question_index ?? null;
  if (killerIndex !== null && saved) {
    const killer = (saved as { id: string; position: number }[]).find(
      (row) => row.position === killerIndex,
    );
    if (killer) {
      await sb
        .from("quizzes")
        .update({ killer_question_id: killer.id })
        .eq("id", quiz.id);
    }
  }
  return quiz;
}

export async function closeQuiz(quizId: string): Promise<void> {
  const { error } = await sb.from("quizzes").update({ closed: true }).eq("id", quizId);
  if (error) throw error;
}

export async function deleteQuiz(quizId: string): Promise<void> {
  const { error } = await sb.from("quizzes").delete().eq("id", quizId);
  if (error) throw error;
}

export async function setLeaderboardPublic(quizId: string, value: boolean): Promise<void> {
  const { error } = await sb
    .from("quizzes")
    .update({ leaderboard_public: value })
    .eq("id", quizId);
  if (error) throw error;
}

/** Point the quiz at its killer question, or clear it. The board
    only consults this when two players share a best score reached
    in the same few tries. */
export async function setKillerQuestion(
  quizId: string,
  questionId: string | null,
): Promise<void> {
  const { error } = await sb
    .from("quizzes")
    .update({ killer_question_id: questionId })
    .eq("id", quizId);
  if (error) throw error;
}

/** How many questions this visitor got right. */
export function scoreAnswers(
  questions: QuizQuestion[],
  answers: (number | null)[],
): number {
  return questions.reduce(
    (score, q, i) => score + (answers[i] === q.correct_index ? 1 : 0),
    0,
  );
}

/** The ids of the questions this play got right, in question
    order — this is what the board checks the killer question
    against, and what a future "which questions fool people" view
    would read. */
export function correctQuestionIds(
  questions: QuizQuestion[],
  answers: (number | null)[],
): string[] {
  return questions
    .filter((q, i) => answers[i] === q.correct_index)
    .map((q) => q.id);
}

export async function submitAttempt(input: {
  quiz_id: string;
  visitor_id: string | null;
  player_name: string;
  score: number;
  total: number;
  /** Question ids this play got right. */
  answers: string[];
}): Promise<QuizAttempt> {
  if (!input.visitor_id) throw new Error("Could not tell this browser apart — try again");
  const name = input.player_name.trim() || "Anonymous";
  if (name.length > 40) throw new Error("Keep your name under 40 characters");
  if (input.total <= 0 || input.score < 0 || input.score > input.total) {
    throw new Error("That score does not add up");
  }
  const { data, error } = await sb
    .from("quiz_attempts")
    .insert({
      quiz_id: input.quiz_id,
      visitor_id: input.visitor_id,
      player_name: name,
      score: input.score,
      total: input.total,
      answers: input.answers,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data as QuizAttempt;
}

export async function fetchAttempts(quizId: string): Promise<QuizAttempt[]> {
  const { data, error } = await sb
    .from("quiz_attempts")
    .select("*")
    .eq("quiz_id", quizId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as QuizAttempt[];
}

/** Best score per player, ranked by best score, then by how few
    tries it took to reach it, then by whether the best attempt got
    the killer question right, then by whoever got there first.
    A play from before per-question answers were recorded cannot
    claim the killer question, so it sits between a known right
    answer and a known wrong one. Retakes can raise your score but
    every extra try costs you the tie-break. */
export function buildLeaderboard(
  attempts: QuizAttempt[],
  killerQuestionId: string | null = null,
): LeaderboardEntry[] {
  // Oldest first: the tries-to-best count is the position of the
  // first attempt that reached the player's best score.
  const ordered = [...attempts].sort((a, b) =>
    a.created_at.localeCompare(b.created_at),
  );
  const best = new Map<string, LeaderboardEntry>();
  const tries = new Map<string, number>();
  for (const a of ordered) {
    const count = (tries.get(a.visitor_id) ?? 0) + 1;
    tries.set(a.visitor_id, count);
    const current = best.get(a.visitor_id);
    if (!current || a.score > current.score) {
      best.set(a.visitor_id, {
        visitor_id: a.visitor_id,
        player_name: a.player_name,
        score: a.score,
        total: a.total,
        attempts: count,
        killer_correct: killerQuestionId
          ? a.answers === null
            ? null
            : a.answers.includes(killerQuestionId)
          : null,
        created_at: a.created_at,
      });
    }
  }
  // A known right answer beats an unknown one, which beats a known
  // wrong one; with no killer question every entry is unknown and
  // this step changes nothing.
  const killerRank = (v: boolean | null) => (v === true ? 0 : v === null ? 1 : 2);
  return [...best.values()]
    .sort(
      (x, y) =>
        y.score - x.score ||
        x.attempts - y.attempts ||
        killerRank(x.killer_correct) - killerRank(y.killer_correct) ||
        x.created_at.localeCompare(y.created_at),
    )
    .slice(0, 10);
}
