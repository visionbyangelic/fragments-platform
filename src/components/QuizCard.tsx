import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { RotateCcw, Share2, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  fetchQuestions,
  fetchQuizSummary,
  isQuizOpen,
  submitAttempt,
  type LeaderboardEntry,
  type Quiz,
  type QuizQuestion,
  type QuizSummary,
} from "@/lib/quizzes";
import { fetchProfileByAuthUserId } from "@/lib/platform";
import { supabase } from "@/integrations/supabase/client";
import { CUSTOM_THEME_NAME } from "@/lib/themes";
import type { CustomTheme } from "@/lib/custom-theme";
import { renderScoreCardPreview, shareCardThemes, shareScoreCard } from "@/lib/share-card";
import { notifyWallOwner } from "@/lib/notify";

// The quiz card on a wall: "How well do you know me?" with a QUIZ
// badge, just like the poll card. Visitors play it right on the
// wall, one question at a time, then see their score. The card
// stays in the wall flow, in your face; the leaderboard lives in
// its own tab on the wall, and finishing the quiz offers a jump
// there. The board only shows when the owner flipped it public
// (or to the owner themself); the owner sees every score in the
// gate either way. The board ranks by best score, then by fewest
// tries, then by the owner's killer question — so every play saves
// which questions it got right, not just the total.

type Stage = "idle" | "name" | "playing" | "result";

function resultLine(score: number, total: number): string {
  if (score === total) return "A perfect score. You know them better than they know themself.";
  if (score * 10 >= total * 7) return "You know them really well.";
  if (score * 10 >= total * 4) return "You know them a little. Room to grow.";
  return "Have you two actually met?";
}

export function LeaderboardList({
  entries,
  visitorId,
}: {
  entries: LeaderboardEntry[];
  visitorId: string | null;
}) {
  if (entries.length === 0) return null;
  return (
    <div className="mt-5 space-y-2">
      <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
        <Trophy className="h-3.5 w-3.5" aria-hidden />
        Who knows them best
      </p>
      {entries.map((e, i) => (
        <div
          key={e.visitor_id}
          className="flex items-center justify-between gap-3 rounded-2xl bg-background/40 px-4 py-2 text-sm"
        >
          <span className="flex items-center gap-2.5">
            <span
              className={
                i === 0
                  ? "flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground"
                  : "flex h-6 w-6 items-center justify-center rounded-full bg-background/60 text-xs font-semibold text-muted-foreground"
              }
            >
              {i + 1}
            </span>
            <span className={e.visitor_id === visitorId ? "font-semibold" : ""}>
              {e.player_name}
              {e.visitor_id === visitorId && " · you"}
            </span>
          </span>
          <span className="text-muted-foreground">
            {e.score}/{e.total}
            {e.attempts === 1 && " · 1st try"}
            {e.killer_correct === true && " · killer ✓"}
          </span>
        </div>
      ))}
    </div>
  );
}

function ScoreShareButton({
  score,
  total,
  quizTitle,
  playerName,
  wallUsername,
  ownerName,
  wallTheme,
  customTheme,
}: {
  score: number;
  total: number;
  quizTitle: string;
  playerName: string;
  wallUsername: string;
  ownerName: string;
  wallTheme: string;
  customTheme?: CustomTheme | null;
}) {
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState(wallTheme);
  const [preview, setPreview] = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);
  const [sharing, setSharing] = useState(false);

  // Live preview, re-drawn whenever the colour changes. Every card
  // is Compact — the small size is drawn from the same big canvas,
  // so it stays sharp on a phone and costs less data, and there is
  // no size choice to understand.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setRendering(true);
    renderScoreCardPreview(
      {
        score,
        total,
        quizTitle,
        playerName,
        username: wallUsername,
        displayName: ownerName,
        theme: wallTheme,
        customTheme,
      },
      { theme, size: "compact", customTheme },
    )
      .then((url) => {
        if (!cancelled) setPreview(url);
      })
      .catch(() => {
        if (!cancelled) setPreview(null);
      })
      .finally(() => {
        if (!cancelled) setRendering(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, theme, score, total, quizTitle, playerName, wallUsername, ownerName, wallTheme, customTheme]);

  async function handleShare() {
    setSharing(true);
    try {
      const how = await shareScoreCard(
        {
          score,
          total,
          quizTitle,
          playerName,
          username: wallUsername,
          displayName: ownerName,
          theme: wallTheme,
          customTheme,
        },
        { theme, size: "compact", customTheme },
      );
      if (how === "downloaded") toast.success("Card saved. Post it anywhere 🤍");
      setOpen(false);
    } catch {
      toast.error("Could not make the card");
    } finally {
      setSharing(false);
    }
  }

  return (
    <>
      <Button
        type="button"
        onClick={() => {
          setTheme(wallTheme);
          setOpen(true);
        }}
        className="w-full rounded-full"
      >
        <Share2 className="mr-1.5 h-4 w-4" aria-hidden />
        Share my score
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif text-2xl">Save your card</DialogTitle>
            <DialogDescription>
              Pick a colour, then save it. The file is a JPEG, so it
              stays light on data.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-2 flex justify-center">
            {preview ? (
              <img
                src={preview}
                alt="Preview of your score card"
                className="max-h-[46dvh] w-auto rounded-xl shadow-lg"
              />
            ) : (
              <div className="flex h-64 w-48 items-center justify-center rounded-xl bg-muted text-sm text-muted-foreground">
                {rendering ? "Drawing your card…" : "Preview unavailable"}
              </div>
            )}
          </div>

          <div className="mt-5 min-w-0 space-y-2">
            <p className="text-sm font-medium">Colour</p>
            <div className="flex w-full min-w-0 gap-2.5 overflow-x-auto pb-2" role="radiogroup" aria-label="Card colour">
              {wallTheme === CUSTOM_THEME_NAME && customTheme && (
                <button
                  key="custom"
                  type="button"
                  role="radio"
                  aria-checked={theme === CUSTOM_THEME_NAME}
                  aria-label="Custom — the wall's own colours"
                  title="Custom — the wall's own colours"
                  onClick={() => setTheme(CUSTOM_THEME_NAME)}
                  className={`relative h-10 w-10 shrink-0 rounded-full transition before:absolute before:-inset-0.5 before:content-[''] ${
                    theme === CUSTOM_THEME_NAME
                      ? "ring-2 ring-primary ring-offset-2 ring-offset-background"
                      : "ring-1 ring-border"
                  }`}
                  style={{
                    background: `linear-gradient(135deg, ${customTheme.bg}, ${customTheme.accent})`,
                  }}
                />
              )}
              {shareCardThemes(wallTheme).map((t) => (
                <button
                  key={t.name}
                  type="button"
                  role="radio"
                  aria-checked={theme === t.name}
                  aria-label={t.label}
                  title={t.label}
                  onClick={() => setTheme(t.name)}
                  className={`relative h-10 w-10 shrink-0 rounded-full transition before:absolute before:-inset-0.5 before:content-[''] ${
                    theme === t.name
                      ? "ring-2 ring-primary ring-offset-2 ring-offset-background"
                      : "ring-1 ring-border"
                  }`}
                  style={{
                    background: `linear-gradient(135deg, ${t.card.bg[0]}, ${t.card.bg[2]})`,
                  }}
                />
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              The card shows your score and a link back to this wall, so
              your friends can come and try to beat it.
            </p>
          </div>

          <div className="mt-5 flex gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setOpen(false)}
              className="flex-1 rounded-full"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleShare}
              disabled={sharing}
              className="flex-1 rounded-full"
            >
              {sharing ? "Please wait…" : "Share / Save image"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function QuizCard({
  quiz,
  visitorId,
  wallUsername,
  ownerName,
  wallTheme,
  customTheme,
  isOwner,
  onShowLeaderboard,
}: {
  quiz: Quiz;
  visitorId: string | null;
  wallUsername: string;
  ownerName: string;
  wallTheme: string;
  customTheme?: CustomTheme | null;
  isOwner: boolean;
  onShowLeaderboard?: () => void;
}) {
  const [questions, setQuestions] = useState<QuizQuestion[] | null>(null);
  // The board and counts, counted in the database (013) with
  // the old download as fallback inside fetchQuizSummary. This
  // card never needs the raw plays, only the numbers.
  const [summary, setSummary] = useState<QuizSummary | null>(null);
  const [stage, setStage] = useState<Stage>("idle");
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  const [picked, setPicked] = useState<number | null>(null);
  const [playerName, setPlayerName] = useState("");
  const [nameLocked, setNameLocked] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [lastScore, setLastScore] = useState<number | null>(null);
  // Correct picks, revealed by the database only after the
  // attempt was scored and saved. Null while playing: the
  // answers are not in this browser to peek at.
  const [correctIndexes, setCorrectIndexes] = useState<number[] | null>(null);
  const [saving, setSaving] = useState(false);

  const queryClient = useQueryClient();
  const open = isQuizOpen(quiz);
  const players = summary?.players ?? 0;
  const myBest = summary?.myBest ?? -1;
  // How many tries it took to reach that best — the board's
  // tie-break, so it shows here too.
  const myTries = summary?.myTries ?? 0;

  useEffect(() => {
    let live = true;
    fetchQuestions(quiz.id)
      .then((q) => live && setQuestions(q))
      .catch(() => live && setQuestions([]));
    fetchQuizSummary(quiz.id, visitorId, quiz.killer_question_id)
      .then((s) => live && setSummary(s))
      .catch(() => {});
    // Signed in? Play under your own name — no typing needed.
    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (!data.user || !live) return;
        return fetchProfileByAuthUserId(data.user.id).then((p) => {
          if (!live || !p) return;
          const name = p.display_name.trim() || p.username;
          setPlayerName(name);
          setNameLocked(true);
        });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [quiz.id, quiz.killer_question_id, visitorId]);

  if (questions === null) {
    return (
      <div className="frag-card glass mb-5 break-inside-avoid rounded-[var(--card-radius)] p-6 sm:p-7">
        <p className="text-sm text-muted-foreground">Loading the quiz…</p>
      </div>
    );
  }
  if (questions.length === 0) return null;

  const total = questions.length;
  const question = questions[current];

  function begin() {
    if (nameLocked) {
      setAnswers(Array(total).fill(null));
      setCurrent(0);
      setPicked(null);
      setLastScore(null);
      setCorrectIndexes(null);
      setStage("playing");
    } else {
      setNameDraft(playerName);
      setStage("name");
    }
  }

  function startPlaying() {
    const name = nameDraft.trim() || "Anonymous";
    setPlayerName(name);
    setAnswers(Array(total).fill(null));
    setCurrent(0);
    setPicked(null);
    setLastScore(null);
      setCorrectIndexes(null);
    setStage("playing");
  }

  async function next() {
    if (picked === null || !questions) return;
    if (current + 1 < total) {
      setCurrent(current + 1);
      setPicked(null);
      return;
    }
    if (!open) {
      toast.error("This quiz is closed");
      return;
    }
    // Picks go to the database, which scores and saves in one
    // step. The score shown is the score that was saved.
    setSaving(true);
    try {
      const attempt = await submitAttempt({
        quiz_id: quiz.id,
        visitor_id: visitorId,
        player_name: playerName,
        picks: answers,
      });
      notifyWallOwner("quiz", attempt.id);
      setLastScore(attempt.score);
      setCorrectIndexes(attempt.correct_indexes ?? null);
      setStage("result");
      // Fold this play into the numbers already on screen, the
      // same way the downloaded list used to grow by one.
      setSummary((prev) => {
        if (!prev) return prev;
        const firstPlay = prev.myPlays === 0;
        const improved = prev.myBest === null || attempt.score > prev.myBest;
        return {
          ...prev,
          totalPlays: prev.totalPlays + 1,
          players: prev.players + (firstPlay ? 1 : 0),
          myPlays: prev.myPlays + 1,
          myBest: improved ? attempt.score : prev.myBest,
          myTries: improved ? prev.myPlays + 1 : prev.myTries,
        };
      });
      queryClient.invalidateQueries({ queryKey: ["quiz-attempts", quiz.id] });
      queryClient.invalidateQueries({ queryKey: ["quiz-summary", quiz.id] });
    } catch {
      toast.error("Could not save your score. Check your connection and try again");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="frag-card glass mb-5 break-inside-avoid rounded-[var(--card-radius)] p-6 sm:p-7">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
          How well do you know me?
        </p>
        <span className="rounded-full bg-primary px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-primary-foreground">
          Quiz
        </span>
      </div>
      <p className="mt-3 font-serif text-2xl leading-snug">{quiz.title}</p>

      {stage === "idle" && (
        <>
          <p className="mt-2 text-sm text-muted-foreground">
            {total} {total === 1 ? "question" : "questions"}
            {players > 0 && ` · ${players} ${players === 1 ? "person has" : "people have"} played`}
            {myBest >= 0 && ` · your best: ${myBest}/${total} · ${myTries} ${myTries === 1 ? "try" : "tries"}`}
          </p>
          {nameLocked && (
            <p className="mt-2 text-sm text-muted-foreground">
              You are signed in, so you will play as {playerName}.
            </p>
          )}
          <Button
            onClick={begin}
            disabled={!open}
            className="mt-5 w-full rounded-full"
          >
            {open ? "Take the quiz" : "This quiz is closed"}
          </Button>
        </>
      )}

      {stage === "name" && (
        <div className="mt-5 space-y-4">
          <p className="text-sm text-muted-foreground">
            What should the leaderboard call you?
          </p>
          <Input
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            placeholder="Your name, or Anonymous"
            maxLength={40}
            className="bg-background/70"
          />
          <Button onClick={startPlaying} className="w-full rounded-full">
            Start the quiz
          </Button>
          <button
            onClick={() => setStage("idle")}
            className="w-full text-center text-sm text-muted-foreground transition hover:text-foreground"
          >
            Back
          </button>
        </div>
      )}

      {stage === "playing" && question && (
        <div className="mt-5">
          <p className="text-xs text-muted-foreground">
            Question {current + 1} of {total}
          </p>
          <div
            className="quiz-progress"
            role="progressbar"
            aria-valuenow={current + 1}
            aria-valuemin={1}
            aria-valuemax={total}
            aria-label={`Question ${current + 1} of ${total}`}
          >
            <div style={{ width: `${((current + 1) / total) * 100}%` }} />
          </div>
          <p className="quiz-question mt-2 font-serif text-xl leading-snug">{question.question}</p>
          <div className="mt-4 space-y-2">
            {question.options.map((opt, i) => {
              const isPicked = i === picked;
              return (
                <button
                  key={i}
                  onClick={() => {
                    setPicked(i);
                    setAnswers((prev) => {
                      const next = [...prev];
                      next[current] = i;
                      return next;
                    });
                  }}
                  className={`w-full rounded-full border px-4 py-2.5 text-left text-sm font-medium transition ${
                    isPicked
                      ? "border-primary bg-primary/15 text-foreground"
                      : "border-border bg-background/40 hover:bg-background/70"
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
          {picked !== null && (
            <Button onClick={next} disabled={saving} className="mt-4 w-full rounded-full">
              {saving ? "Scoring…" : current + 1 < total ? "Next question" : "See my score"}
            </Button>
          )}
        </div>
      )}

      {stage === "result" && lastScore !== null && (
        <div className="mt-5 space-y-4">
          <p className="quiz-score-badge text-center font-serif text-5xl">
            {lastScore}
            <span className="text-2xl text-muted-foreground">/{total}</span>
          </p>
          <p className="text-center text-sm text-muted-foreground">
            {resultLine(lastScore, total)}
          </p>
          {correctIndexes && (
            <div className="space-y-2 text-left">
              {questions.map((q, i) => {
                const right = answers[i] === correctIndexes[i];
                return (
                  <p key={q.id} className="text-sm text-muted-foreground">
                    {right ? "✓" : "✗"} {q.question}{" "}
                    <span className="text-foreground">
                      {q.options[correctIndexes[i]]}
                    </span>
                    {!right && answers[i] !== null && (
                      <> · you picked {q.options[answers[i] as number]}</>
                    )}
                  </p>
                );
              })}
            </div>
          )}
          <ScoreShareButton
            score={lastScore}
            total={total}
            quizTitle={quiz.title}
            playerName={playerName}
            wallUsername={wallUsername}
            ownerName={ownerName}
            wallTheme={wallTheme}
            customTheme={customTheme}
          />
          <Button
            variant="secondary"
            onClick={() => {
              setAnswers(Array(total).fill(null));
              setCurrent(0);
              setPicked(null);
              setLastScore(null);
              setCorrectIndexes(null);
              setStage("playing");
            }}
            className="w-full rounded-full"
          >
            <RotateCcw className="mr-1.5 h-4 w-4" aria-hidden />
            Play again — only your best counts
          </Button>
          {(quiz.leaderboard_public || isOwner) && onShowLeaderboard && (
            <Button
              onClick={onShowLeaderboard}
              variant="secondary"
              className="mt-2 w-full rounded-full"
            >
              <Trophy className="mr-1.5 h-4 w-4" aria-hidden />
              See where you rank
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
