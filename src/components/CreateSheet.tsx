import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Hourglass, Mail, MessageCircleQuestion, BarChart3, Gamepad2, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { createPoll } from "@/lib/polls";
import { createQuiz, type QuizQuestionInput } from "@/lib/quizzes";
import { createCapsule } from "@/lib/capsules";
import { createLetter } from "@/lib/letters";
import { updateProfile, type Profile } from "@/lib/platform";
import { showSection } from "@/lib/social";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  profile: Profile;
  onCreated: () => void | Promise<void>;
  /** The live poll's question, when one is running: a new poll
      closes it, and the owner should hear that before, not after. */
  activePollQuestion?: string | null;
  /** Same for the live quiz's title. */
  activeQuizTitle?: string | null;
}

type View = "menu" | "poll" | "quiz" | "capsule" | "letter" | "question";

// The Create sheet: the middle button of the dashboard. One place to
// start the things a wall can hold — a poll, a quiz, a time capsule,
// a letter to your future self, or the question box. Future Me is a
// placeholder: letters are kept and revealed on the dashboard when
// their day comes, and the email that would deliver one still waits
// for the domain.
export function CreateSheet({ open, onOpenChange, profile, onCreated, activePollQuestion, activeQuizTitle }: Props) {
  const [view, setView] = useState<View>("menu");
  const [busy, setBusy] = useState(false);

  const [pollQuestion, setPollQuestion] = useState("");
  const [pollOptions, setPollOptions] = useState(["", ""]);
  const [pollDays, setPollDays] = useState("");

  const [quizTitle, setQuizTitle] = useState("");
  const [quizQuestions, setQuizQuestions] = useState<
    { question: string; kind: "mc" | "tf"; options: string[]; correct: number }[]
  >([{ question: "", kind: "mc", options: ["", ""], correct: 0 }]);
  // Which question is the killer — the tie-breaker when two players
  // share a best score reached in the same few tries. Null means
  // no killer question; ties then fall back to whoever got there
  // first. The gate can change it after the quiz is live.
  const [killerIndex, setKillerIndex] = useState<number | null>(null);

  const [capsuleTitle, setCapsuleTitle] = useState("");
  const [capsuleDate, setCapsuleDate] = useState("");

  const [letterText, setLetterText] = useState("");
  const [letterDate, setLetterDate] = useState("");

  const [qaOn, setQaOn] = useState(() => showSection(profile.sections, "qa"));
  useEffect(() => { if (open) setQaOn(showSection(profile.sections, "qa")); }, [open, profile.sections]);

  function close() {
    setView("menu");
    onOpenChange(false);
  }

  // After a create, the fields go back to blank. Keeping them
  // meant reopening the sheet showed the thing you just made,
  // one tap from posting it twice.
  function resetPoll() {
    setPollQuestion("");
    setPollOptions(["", ""]);
    setPollDays("");
  }
  function resetQuiz() {
    setQuizTitle("");
    setQuizQuestions([{ question: "", kind: "mc", options: ["", ""], correct: 0 }]);
    setKillerIndex(null);
  }
  function resetCapsule() {
    setCapsuleTitle("");
    setCapsuleDate("");
  }
  function resetLetter() {
    setLetterText("");
    setLetterDate("");
  }

  async function submitPoll(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const expires = pollDays ? new Date(Date.now() + Number(pollDays) * 86400000).toISOString() : null;
      await createPoll({
        profile_id: profile.id,
        question: pollQuestion,
        options: pollOptions,
        expires_at: expires,
      });
      toast.success("Your poll is live on your wall");
      resetPoll();
      await onCreated();
      close();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create the poll");
    } finally {
      setBusy(false);
    }
  }

  async function submitQuiz(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const questions: QuizQuestionInput[] = quizQuestions.map((q) => ({
        question: q.question,
        kind: q.kind,
        options: q.kind === "tf" ? ["True", "False"] : q.options,
        correct_index: q.correct,
      }));
      await createQuiz({
        profile_id: profile.id,
        title: quizTitle,
        questions,
        killer_question_index: killerIndex,
      });
      toast.success("Your quiz is live on your wall");
      resetQuiz();
      await onCreated();
      close();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create the quiz");
    } finally {
      setBusy(false);
    }
  }

  async function submitCapsule(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await createCapsule({ profile_id: profile.id, title: capsuleTitle, reveal_date: capsuleDate });
      toast.success("Your time capsule is sealed until its day");
      resetCapsule();
      await onCreated();
      close();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create the capsule");
    } finally {
      setBusy(false);
    }
  }

  async function submitLetter(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await createLetter({ profile_id: profile.id, letter: letterText, deliver_date: letterDate });
      toast.success("Your letter is sealed until its day");
      resetLetter();
      await onCreated();
      close();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save the letter");
    } finally {
      setBusy(false);
    }
  }

  async function toggleQuestionBox() {
    setBusy(true);
    try {
      await updateProfile(profile.id, {
        sections: { ...profile.sections, qa: !qaOn },
      });
      setQaOn(!qaOn);
      toast.success(qaOn ? "Question box hidden from your wall" : "Question box is back on your wall");
      await onCreated();
      close();
    } catch {
      toast.error("Could not change that");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) close();
        else onOpenChange(true);
      }}
    >
      <DialogContent className="glass max-h-[85dvh] overflow-y-auto border-none sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl">
            {view === "menu" ? "Create something" : view === "poll" ? "A poll" : view === "quiz" ? "A quiz" : view === "capsule" ? "A time capsule" : view === "letter" ? "Dear Future Me" : "Question box"}
          </DialogTitle>
          <DialogDescription>
            {view === "menu"
              ? "What would you like to leave behind?"
              : view === "poll"
                ? "Ask your visitors to vote. Results show after they vote."
                : view === "quiz"
                  ? "How well do your friends know you? 3 to 10 questions — they play on your wall, you see every score, and you choose whether the leaderboard is public."
                  : view === "capsule"
                  ? "A date and a title. Friends contribute while it is sealed, and it opens itself on the day."
                  : view === "letter"
                    ? "A private letter to your future self. No email is sent: it is saved here and opens in your wall manager on the day."
                    : "Visitors ask, you answer. Switch the question box on or off your wall."}
          </DialogDescription>
        </DialogHeader>

        {view !== "menu" && (
          <button
            onClick={() => setView("menu")}
            className="inline-flex items-center gap-1 text-sm text-muted-foreground transition hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" /> Back
          </button>
        )}

        {view === "menu" && (
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => setView("poll")}
              className="rounded-3xl border border-border bg-background/40 p-5 text-left transition hover:bg-background/70"
            >
              <BarChart3 className="mb-3 h-6 w-6 text-primary" aria-hidden />
              <p className="font-medium">A poll</p>
              <p className="mt-1 text-xs text-muted-foreground">Ask visitors to vote.</p>
            </button>
            <button
              onClick={() => setView("quiz")}
              className="rounded-3xl border border-border bg-background/40 p-5 text-left transition hover:bg-background/70"
            >
              <Gamepad2 className="mb-3 h-6 w-6 text-primary" aria-hidden />
              <p className="font-medium">A quiz</p>
              <p className="mt-1 text-xs text-muted-foreground">How well do you know me?</p>
            </button>
            <button
              onClick={() => setView("letter")}
              className="rounded-3xl border border-border bg-background/40 p-5 text-left transition hover:bg-background/70"
            >
              <Mail className="mb-3 h-6 w-6 text-primary" aria-hidden />
              <p className="font-medium">Future me</p>
              <p className="mt-1 text-xs text-muted-foreground">Write a letter to yourself.</p>
            </button>
            <button
              onClick={() => setView("capsule")}
              className="rounded-3xl border border-border bg-background/40 p-5 text-left transition hover:bg-background/70"
            >
              <Hourglass className="mb-3 h-6 w-6 text-primary" aria-hidden />
              <p className="font-medium">Time capsule</p>
              <p className="mt-1 text-xs text-muted-foreground">Save something for later.</p>
            </button>
            <button
              onClick={() => setView("question")}
              className="rounded-3xl border border-border bg-background/40 p-5 text-left transition hover:bg-background/70"
            >
              <MessageCircleQuestion className="mb-3 h-6 w-6 text-primary" aria-hidden />
              <p className="font-medium">Question box</p>
              <p className="mt-1 text-xs text-muted-foreground">Invite people to ask you.</p>
            </button>
          </div>
        )}

        {view === "poll" && (
          <form onSubmit={submitPoll} className="space-y-4">
            {activePollQuestion && (
              <p role="alert" className="rounded-3xl border border-border bg-background/50 p-4 text-sm leading-relaxed">
                You already have a live poll:{" "}
                <span className="font-medium">“{activePollQuestion}”</span>.
                Putting this one on your wall closes that one and it
                leaves your wall. Its votes stay saved, but nobody
                can vote on it again.
              </p>
            )}
            <div className="space-y-2">
              <Label htmlFor="poll-q">Your question</Label>
              <Input
                id="poll-q"
                value={pollQuestion}
                onChange={(e) => setPollQuestion(e.target.value)}
                placeholder="What's one thing that makes you happy?"
                maxLength={200}
                className="bg-background/70"
              />
            </div>
            {pollOptions.map((opt, i) => (
              <div key={i} className="space-y-2">
                <Label htmlFor={`poll-opt-${i}`}>Option {i + 1}</Label>
                <Input
                  id={`poll-opt-${i}`}
                  value={opt}
                  onChange={(e) =>
                    setPollOptions(pollOptions.map((o, j) => (j === i ? e.target.value : o)))
                  }
                  placeholder={i === 0 ? "Spring" : i === 1 ? "Summer" : `Option ${i + 1}`}
                  maxLength={60}
                  className="bg-background/70"
                />
              </div>
            ))}
            <div className="flex gap-2">
              {pollOptions.length < 4 && (
                <Button type="button" variant="secondary" onClick={() => setPollOptions([...pollOptions, ""])} className="rounded-full">
                  + Option
                </Button>
              )}
              {pollOptions.length > 2 && (
                <Button type="button" variant="ghost" onClick={() => setPollOptions(pollOptions.slice(0, -1))} className="rounded-full">
                  − Option
                </Button>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="poll-days">Closes after (optional)</Label>
              <select
                id="poll-days"
                value={pollDays}
                onChange={(e) => setPollDays(e.target.value)}
                className="w-full rounded-full border border-border bg-background/70 px-4 py-2.5 text-sm"
              >
                <option value="">Never — I will close it</option>
                <option value="1">1 day</option>
                <option value="3">3 days</option>
                <option value="7">7 days</option>
                <option value="30">30 days</option>
              </select>
            </div>
            <Button type="submit" disabled={busy} className="w-full rounded-full">
              {busy ? "Please wait…" : activePollQuestion ? "Replace my poll" : "Put the poll on my wall"}
            </Button>
          </form>
        )}

        {view === "quiz" && (
          <form onSubmit={submitQuiz} className="space-y-4">
            {activeQuizTitle && (
              <p role="alert" className="rounded-3xl border border-border bg-background/50 p-4 text-sm leading-relaxed">
                You already have a live quiz:{" "}
                <span className="font-medium">“{activeQuizTitle}”</span>.
                Putting this one on your wall closes that one and it
                leaves your wall, leaderboard and all. The scores
                stay saved, but nobody can play it again.
              </p>
            )}
            <div className="space-y-2">
              <Label htmlFor="quiz-title">Your quiz title</Label>
              <Input
                id="quiz-title"
                value={quizTitle}
                onChange={(e) => setQuizTitle(e.target.value)}
                placeholder="How well do you know me?"
                maxLength={80}
                className="bg-background/70"
              />
            </div>

            <div className="space-y-2">
              <p className="text-sm font-medium">Start with one of these</p>
              <div className="flex flex-wrap gap-2">
                {[
                  "What's my favourite food?",
                  "What's my dream holiday?",
                  "Morning person or night owl?",
                  "Tea or coffee?",
                  "What's my favourite film?",
                  "Beach or mountains?",
                ].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      const empty = quizQuestions.findIndex((q) => !q.question.trim());
                      if (empty >= 0) {
                        setQuizQuestions(
                          quizQuestions.map((q, i) =>
                            i === empty ? { ...q, question: s } : q,
                          ),
                        );
                      } else if (quizQuestions.length < 10) {
                        setQuizQuestions([
                          ...quizQuestions,
                          { question: s, kind: "mc", options: ["", ""], correct: 0 },
                        ]);
                      }
                    }}
                    className="rounded-full border border-border bg-background/40 px-3 py-1.5 text-xs transition hover:bg-background/70"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            {quizQuestions.map((q, qi) => (
              <div key={qi} className="space-y-3 rounded-3xl border border-border bg-background/30 p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium">Question {qi + 1}</p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setKillerIndex(killerIndex === qi ? null : qi)}
                      className={`rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                        killerIndex === qi
                          ? "border-primary bg-primary/15"
                          : "border-border bg-background/40"
                      }`}
                      title="The killer question breaks ties when two players have the same best score in the same few tries"
                    >
                      {killerIndex === qi ? "Killer ✓" : "Set as killer"}
                    </button>
                    {quizQuestions.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          setQuizQuestions(quizQuestions.filter((_, i) => i !== qi));
                          // Removing a question shifts the ones after
                          // it; keep the killer pointing at the same
                          // question, or clear it if it was removed.
                          setKillerIndex((prev) =>
                            prev === null ? null : prev === qi ? null : prev > qi ? prev - 1 : prev,
                          );
                        }}
                        className="text-xs text-muted-foreground transition hover:text-foreground"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
                <Input
                  value={q.question}
                  onChange={(e) =>
                    setQuizQuestions(
                      quizQuestions.map((x, i) => (i === qi ? { ...x, question: e.target.value } : x)),
                    )
                  }
                  placeholder="Ask something about you…"
                  maxLength={200}
                  className="bg-background/70"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setQuizQuestions(
                        quizQuestions.map((x, i) => (i === qi ? { ...x, kind: "mc" as const } : x)),
                      )
                    }
                    className={`flex-1 rounded-full border px-3 py-2 text-xs font-medium transition ${
                      q.kind === "mc" ? "border-primary bg-primary/15" : "border-border bg-background/40"
                    }`}
                  >
                    Multiple choice
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setQuizQuestions(
                        quizQuestions.map((x, i) =>
                          i === qi ? { ...x, kind: "tf" as const, correct: 0 } : x,
                        ),
                      )
                    }
                    className={`flex-1 rounded-full border px-3 py-2 text-xs font-medium transition ${
                      q.kind === "tf" ? "border-primary bg-primary/15" : "border-border bg-background/40"
                    }`}
                  >
                    True or false
                  </button>
                </div>
                {q.kind === "mc" ? (
                  <>
                    {q.options.map((opt, oi) => (
                      <div key={oi} className="flex items-center gap-2">
                        <input
                          type="radio"
                          name={`quiz-${qi}-correct`}
                          checked={q.correct === oi}
                          onChange={() =>
                            setQuizQuestions(
                              quizQuestions.map((x, i) => (i === qi ? { ...x, correct: oi } : x)),
                            )
                          }
                          aria-label="This is the right answer"
                          className="h-4 w-4 shrink-0 accent-[var(--primary)]"
                        />
                        <Input
                          value={opt}
                          onChange={(e) =>
                            setQuizQuestions(
                              quizQuestions.map((x, i) =>
                                i === qi
                                  ? { ...x, options: x.options.map((o, j) => (j === oi ? e.target.value : o)) }
                                  : x,
                              ),
                            )
                          }
                          placeholder={`Option ${oi + 1}`}
                          maxLength={60}
                          className="bg-background/70"
                        />
                      </div>
                    ))}
                    <div className="flex gap-2">
                      {q.options.length < 4 && (
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() =>
                            setQuizQuestions(
                              quizQuestions.map((x, i) =>
                                i === qi ? { ...x, options: [...x.options, ""] } : x,
                              ),
                            )
                          }
                          className="rounded-full"
                        >
                          + Option
                        </Button>
                      )}
                      {q.options.length > 2 && (
                        <Button
                          type="button"
                          variant="ghost"
                          onClick={() =>
                            setQuizQuestions(
                              quizQuestions.map((x, i) =>
                                i === qi
                                  ? {
                                      ...x,
                                      options: x.options.slice(0, -1),
                                      correct: Math.min(x.correct, x.options.length - 2),
                                    }
                                  : x,
                              ),
                            )
                          }
                          className="rounded-full"
                        >
                          − Option
                        </Button>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Tap the circle next to the right answer.
                    </p>
                  </>
                ) : (
                  <div className="flex gap-2">
                    {["True", "False"].map((label, li) => (
                      <button
                        key={label}
                        type="button"
                        onClick={() =>
                          setQuizQuestions(
                            quizQuestions.map((x, i) => (i === qi ? { ...x, correct: li } : x)),
                          )
                        }
                        className={`flex-1 rounded-full border px-3 py-2.5 text-sm font-medium transition ${
                          q.correct === li ? "border-primary bg-primary/15" : "border-border bg-background/40"
                        }`}
                      >
                        {label}
                        {q.correct === li && " ✓"}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {quizQuestions.length < 10 && (
              <Button
                type="button"
                variant="secondary"
                onClick={() =>
                  setQuizQuestions([
                    ...quizQuestions,
                    { question: "", kind: "mc", options: ["", ""], correct: 0 },
                  ])
                }
                className="w-full rounded-full"
              >
                + Add a question ({quizQuestions.length}/10)
              </Button>
            )}
            <p className="text-xs text-muted-foreground">
              3 to 10 questions. The leaderboard stays private until you
              make it public from your dashboard. Mark one question as
              the killer — it breaks ties when two players have the same
              best score in the same few tries. You can change it later
              in your dashboard.
            </p>
            <Button type="submit" disabled={busy} className="w-full rounded-full">
              {busy ? "Please wait…" : activeQuizTitle ? "Replace my quiz" : "Put the quiz on my wall"}
            </Button>
          </form>
        )}

        {view === "capsule" && (
          <form onSubmit={submitCapsule} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="capsule-title">What is this capsule for?</Label>
              <Input
                id="capsule-title"
                value={capsuleTitle}
                onChange={(e) => setCapsuleTitle(e.target.value)}
                placeholder="Our graduation day"
                maxLength={80}
                className="bg-background/70"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="capsule-date">It opens on</Label>
              <Input
                id="capsule-date"
                type="date"
                value={capsuleDate}
                onChange={(e) => setCapsuleDate(e.target.value)}
                className="bg-background/70"
              />
              <p className="text-xs text-muted-foreground">
                Contributions stay sealed until the day — nobody can read
                them early, not even you.
              </p>
            </div>
            <Button type="submit" disabled={busy} className="w-full rounded-full">
              {busy ? "Please wait…" : "Seal the capsule"}
            </Button>
          </form>
        )}

        {view === "letter" && (
          <form onSubmit={submitLetter} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="letter-text">Dear future me…</Label>
              <Textarea
                id="letter-text"
                value={letterText}
                onChange={(e) => setLetterText(e.target.value)}
                placeholder="Write what you want your future self to remember…"
                rows={6}
                maxLength={5000}
                className="bg-background/70"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="letter-date">It opens here on</Label>
              <Input
                id="letter-date"
                type="date"
                value={letterDate}
                onChange={(e) => setLetterDate(e.target.value)}
                className="bg-background/70"
              />
              <p className="text-xs text-muted-foreground">
                No email is sent. Your letter is saved here and
                opens in your wall manager on the day.
              </p>
            </div>
            <Button type="submit" disabled={busy} className="w-full rounded-full">
              {busy ? "Please wait…" : "Seal the letter"}
            </Button>
          </form>
        )}

        {view === "question" && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              The question box is the Q&A tab on your wall: visitors ask,
              you answer, and you choose which answers go public.
              {qaOn ? " It is on your wall right now." : " It is hidden from your wall right now."}
            </p>
            <Button onClick={toggleQuestionBox} disabled={busy} className="w-full rounded-full">
              {busy ? "Please wait…" : qaOn ? "Hide the question box" : "Show the question box"}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
