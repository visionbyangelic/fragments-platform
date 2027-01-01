import { lazy, Suspense, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  answerQuestion,
  deleteQuestion,
  setQuestionPublished,
  type Question,
} from "@/lib/questions";
import { CircleCheck as CheckCircle2, MessageCircleQuestionMark as MessageCircleQuestion, Reply, Send, Share2, Trash2 } from "lucide-react";
import { toast } from "sonner";
const SaveCardSheet = lazy(() =>
  import("@/components/SaveCardSheet").then((m) => ({ default: m.SaveCardSheet })),
);
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { SenderMark } from "@/components/SenderMark";
import { undoableDelete } from "@/lib/undoable-delete";
import type { CustomTheme } from "@/lib/custom-theme";
import { qaShareUrl } from "@/lib/share";
import {
  repliedFragmentIsPublic,
  type RepliedFragment,
} from "@/lib/replies";

interface Props {
  questions: Question[];
  /** Fragments the owner replied to. They sit in Q/A beside
      answered questions, because a reply is an answer too. */
  repliedFragments?: RepliedFragment[];
  /** Jump to the fragment on the wall board. */
  onOpenFragment?: (entryId: string) => void;
  isOwner: boolean;
  ownerName: string;
  editMode?: boolean;
  wallUsername: string;
  wallTheme: string;
  /** The wall's own colours when its theme is Custom. */
  customTheme?: CustomTheme | null;
  /** Previewing the wall: sending is off, so the ask-a-question
      invitation is hidden with the send box. */
  previewMode?: boolean;
}

function ShareCardButton({
  question,
  wallUsername,
  ownerName,
  wallTheme,
  customTheme,
}: {
  question: Question;
  wallUsername: string;
  ownerName: string;
  wallTheme: string;
  customTheme?: CustomTheme | null;
}) {
  const [open, setOpen] = useState(false);
  const input = {
    question: question.question,
    answer: question.answer ?? "",
    username: wallUsername,
    displayName: ownerName,
    theme: wallTheme,
    customTheme,
  };
  return (
    <div className="mt-3 flex justify-center">
      <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(true)} className="min-h-10 rounded-full px-3 text-xs">
        <Share2 className="mr-1.5 h-3.5 w-3.5" aria-hidden />
        Share
      </Button>
      {open && (
        <Suspense fallback={null}>
          <SaveCardSheet
        open={open}
        onOpenChange={setOpen}
        wallTheme={wallTheme}
        customTheme={customTheme}
        previewAlt="Preview of your answer card"
        renderPreview={async (theme, style) =>
          (await import("@/lib/share-card")).renderAnswerCardPreview(input, { theme, size: "compact", customTheme, style })
        }
        onAction={async (theme, action, style) =>
          (await import("@/lib/share-card")).shareAnswerCard(input, { theme, size: "compact", customTheme, action, style })
        }
        linkUrl={qaShareUrl(wallUsername, question.id)}
        linkTitle={`Ask ${ownerName} anything`}
        linkText={`Ask ${ownerName} a question, signed or anonymous.`}
          />
        </Suspense>
      )}
    </div>
  );
}

function askerName(q: Question) {
  if (q.is_anonymous || !q.name?.trim()) return "Anonymous soul";
  return q.name;
}

function shortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

const LETTER_COLORS = ["letter-note", "letter-note-pink", "letter-note-blue", "letter-note-aged"];

function getLetterColor(index: number): string {
  return LETTER_COLORS[index % LETTER_COLORS.length];
}

function QuestionAdminControls({
  question,
  onGone,
  onBack,
}: {
  question: Question;
  /** Hide the whole card while the undo toast runs. */
  onGone: () => void;
  onBack: () => void;
}) {
  const queryClient = useQueryClient();
  const [answer, setAnswer] = useState(question.answer ?? "");
  // The last answer the server accepted, so the field can
  // clear on success while the saved state stays visible.
  const [savedAnswer, setSavedAnswer] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  function refreshQuestions() {
    queryClient.invalidateQueries({ queryKey: ["questions"] });
  }

  async function saveAnswer() {
    setBusy(true);
    try {
      await answerQuestion(question.id, answer);
      // Only now, after the server said yes: clear the field
      // so it does not look unsent, and keep the published
      // words on show underneath. A failed save never reaches
      // here, so the text stays put for another try.
      setSavedAnswer(answer.trim());
      setAnswer("");
      toast.success("Answer published");
      refreshQuestions();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not publish answer");
    } finally {
      setBusy(false);
    }
  }

  async function togglePublished() {
    const next = !question.is_published;
    setBusy(true);
    try {
      await setQuestionPublished(question.id, next);
      toast.success(next ? "Question shown on your wall" : "Question hidden from your wall");
      refreshQuestions();
    } catch {
      toast.error(next ? "Could not show question" : "Could not hide question");
    } finally {
      setBusy(false);
    }
  }

  // Confirmed first, then undoable: the question unpublishes
  // straight away and the card leaves the screen, and only when
  // the undo toast closes is the row deleted for good. Undo
  // restores its published state exactly.
  async function removeQuestion() {
    setBusy(true);
    const wasPublished = question.is_published;
    onGone();
    const started = await undoableDelete({
      label: "Question deleted",
      hide: () => setQuestionPublished(question.id, false),
      restore: async () => {
        await setQuestionPublished(question.id, wasPublished);
        onBack();
      },
      remove: () => deleteQuestion(question.id),
      onChanged: refreshQuestions,
    });
    setBusy(false);
    setConfirmDelete(false);
    if (!started) onBack();
  }

  return (
    <div className="mt-5 border-t border-border pt-5">
      <Textarea
        value={answer}
        onChange={(e) => setAnswer(e.target.value)}
        placeholder={savedAnswer ? "Write a new answer to replace it…" : "Write your answer…"}
        rows={4}
        maxLength={2000}
        className="resize-none bg-card/60"
      />
      {savedAnswer ? (
        <p className="mt-3 text-sm text-muted-foreground" role="status">
          <span className="font-medium text-foreground">Saved and published:</span>{" "}
          {savedAnswer}
        </p>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">
          {question.is_published
            ? question.answer?.trim()
              ? "This question and answer are live on your wall. Hide takes both down."
              : "This question is already live on your wall, waiting for your answer."
            : "This question is hidden. Saving an answer puts it back on your wall."}
        </p>
      )}
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <Button type="button" size="sm" disabled={busy || !answer.trim()} onClick={saveAnswer} className="min-h-11 rounded-full px-5">
          <Send className="mr-2 h-3.5 w-3.5" aria-hidden /> Save and publish
        </Button>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={busy}
          onClick={togglePublished}
          className="min-h-11 rounded-full px-5"
        >
          <CheckCircle2 className="mr-2 h-3.5 w-3.5" aria-hidden />
          {question.is_published ? "Hide from wall" : "Show on wall"}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="destructive"
          disabled={busy}
          onClick={() => setConfirmDelete(true)}
          className="min-h-11 rounded-full px-5"
        >
          <Trash2 className="mr-2 h-3.5 w-3.5" aria-hidden /> Delete
        </Button>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete this question?"
        description={
          question.answer
            ? "The question and your answer disappear straight away, and you get a few seconds to undo. After that both are deleted for good."
            : "It disappears straight away, and you get a few seconds to undo. After that it is deleted for good and cannot be brought back."
        }
        confirmLabel="Delete question"
        busy={busy}
        onConfirm={() => void removeQuestion()}
      />
    </div>
  );
}


function RepliedFragmentCard({
  item,
  ownerName,
  isOwner,
  letterIndex,
  onOpenFragment,
}: {
  item: RepliedFragment;
  ownerName: string;
  isOwner: boolean;
  letterIndex: number;
  onOpenFragment?: (entryId: string) => void;
}) {
  const { entry, reply } = item;
  const sender = entry.name?.trim() ? entry.name : "Anonymous";
  const isPublic = repliedFragmentIsPublic(item);
  return (
    <article data-qa-reply-id={entry.id} className="relative rounded-[var(--card-radius)]">
      <div className="qa-card frag-card glass w-full rounded-[var(--card-radius)] p-5 text-center sm:p-6">
        <div className="mb-3 flex w-full flex-wrap items-center justify-center gap-x-3 gap-y-2 text-center text-sm text-muted-foreground">
          <span className="inline-flex flex-wrap items-center justify-center gap-2.5">
            <SenderMark name={entry.name} />
            Fragment from {sender}
            {shortDate(entry.created_at) && (
              <span className="text-xs">· {shortDate(entry.created_at)}</span>
            )}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">
            <Reply className="h-3 w-3" aria-hidden /> Replied to
          </span>
          {isOwner && !isPublic && (
            <span className="rounded-full bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">
              {entry.is_private ? "Private fragment" : "Hidden fragment"}
            </span>
          )}
        </div>
        <h3 className="mx-auto w-full max-w-2xl text-center font-serif text-[22px] leading-snug text-foreground/90 whitespace-pre-wrap break-words">
          {entry.message}
        </h3>
        <div
          className={`animate-letter mt-4 w-full rounded-2xl p-4 text-center max-h-[400px] overflow-y-auto custom-scrollbar ${getLetterColor(letterIndex)}`}
        >
          <p className="mx-auto w-full max-w-2xl text-center font-serif text-lg leading-relaxed whitespace-pre-wrap break-words" style={{ fontFamily: "var(--font-serif)" }}>
            {reply}
          </p>
          <p className="mt-4 text-sm opacity-70">
            — {ownerName}
            {shortDate(item.replyUpdatedAt) && (
              <span className="text-xs"> · {shortDate(item.replyUpdatedAt)}</span>
            )}
          </p>
        </div>
        {onOpenFragment && isPublic && (
          <div className="mt-3 flex justify-center">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onOpenFragment(entry.id)}
              className="min-h-10 rounded-full px-3 text-xs"
            >
              View fragment
            </Button>
          </div>
        )}
      </div>
    </article>
  );
}

export function QASection({ questions, repliedFragments = [], onOpenFragment, isOwner, ownerName, editMode, wallUsername, wallTheme, customTheme, previewMode = false }: Props) {
  // Cards being deleted, hidden from the screen while their undo
  // toast runs. The row itself is only unpublished until then.
  const [goneIds, setGoneIds] = useState<ReadonlySet<string>>(new Set());
  // Safety-held questions live only in the owner's flagged
  // queue in Manage wall, never in Q/A.
  // Safe questions post themselves the moment they are asked,
  // so visitors see waiting questions too, clearly labelled.
  // Safety-held and owner-hidden questions never reach here.
  const visibleQuestions = (isOwner
    ? questions.filter((q) => !q.safety_flag)
    : questions.filter(
        (q) =>
          q.is_published &&
          !q.pending_approval &&
          !q.owner_hidden &&
          !q.safety_flag,
      )
  ).filter((q) => !goneIds.has(q.id));
  const unansweredCount = questions.filter(
    (q) => !q.answer?.trim() && !q.safety_flag && !q.owner_hidden,
  ).length;
  const unpublishedAnsweredCount = questions.filter(
    (q) => q.answer?.trim() && !q.is_published && !q.safety_flag,
  ).length;
  // Visitors only see replies on public fragments. The owner
  // also sees replies on their hidden fragments, labelled.
  // Private and sealed fragments never reach this list for
  // visitors: the data layer and database both gate them.
  const visibleReplies = repliedFragments.filter(
    (item) => isOwner || repliedFragmentIsPublic(item),
  );
  type QaItem =
    | { kind: "question"; date: number; question: Question }
    | { kind: "reply"; date: number; item: RepliedFragment };
  const items: QaItem[] = [
    ...visibleQuestions.map((question) => ({
      kind: "question" as const,
      date: new Date(question.answered_at ?? question.created_at).getTime(),
      question,
    })),
    ...visibleReplies.map((item) => ({
      kind: "reply" as const,
      date: new Date(item.replyUpdatedAt).getTime(),
      item,
    })),
  ].sort((a, b) => b.date - a.date);

  return (
    <section className="qa-section mx-auto w-full max-w-3xl animate-float-up text-center" aria-labelledby="ama-title">
      <div className="mb-8 flex flex-col items-center text-center">
        <MessageCircleQuestion className="mb-3 h-6 w-6 text-primary" aria-hidden />
        <p className="text-sm font-medium uppercase tracking-[0.25em] text-primary">The Q&A</p>
        <h2 id="ama-title" className="mt-2 font-serif text-4xl text-gradient sm:text-5xl">
          Asked &amp; answered
        </h2>
        <p className="mx-auto mt-3 max-w-2xl text-base leading-relaxed text-foreground/75">
          Questions people have left on this wall, answered and still waiting, plus fragments {ownerName} replied to.
          {!previewMode && <> Want to ask one? Leave a fragment and flip on “ask a question”.</>}
        </p>
        {isOwner && (
          <p className="mt-4 text-sm font-medium text-primary">
            Owner view: {unansweredCount} waiting for an answer
            {unpublishedAnsweredCount > 0 &&
              ` · ${unpublishedAnsweredCount} answered but not published`}
          </p>
        )}
      </div>

      <div className="w-full">
        <div className="space-y-5">
          {items.length === 0 ? (
            <div className="glass rounded-4xl p-6 text-center text-muted-foreground">
              No questions or replies yet.
            </div>
          ) : (
            items.map((qaItem, idx) =>
              qaItem.kind === "reply" ? (
                <RepliedFragmentCard
                  key={`reply-${qaItem.item.entry.id}`}
                  item={qaItem.item}
                  ownerName={ownerName}
                  isOwner={isOwner}
                  letterIndex={idx}
                  onOpenFragment={onOpenFragment}
                />
              ) : (
                (() => {
                  const q = qaItem.question;
                  return (
              <article key={q.id} data-qa-id={q.id} className="relative rounded-[var(--card-radius)]">
                {/* Question card - glass style */}
                <div className="qa-card frag-card glass w-full rounded-[var(--card-radius)] p-5 text-center sm:p-6">
                  <div className="mb-3 flex w-full flex-wrap items-center justify-center gap-x-3 gap-y-2 text-center text-sm text-muted-foreground">
                    <span className="inline-flex flex-wrap items-center justify-center gap-2.5">
                      <SenderMark name={q.is_anonymous ? null : q.name} />
                      Asked by {askerName(q)}
                      {isOwner && q.sender_username && !q.is_anonymous && (
                        <span className="ml-2 font-medium text-primary">
                          · Signed in as @{q.sender_username}
                        </span>
                      )}
                    </span>
                    {!q.answer?.trim() && q.is_published && (
                      <span className="rounded-full bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">
                        Waiting for {ownerName}&rsquo;s answer
                      </span>
                    )}
                    {isOwner && !q.is_published && (
                      <span className="rounded-full bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">
                        {q.answer?.trim() ? "Answered, hidden" : "Hidden from wall"}
                      </span>
                    )}
                  </div>
                  <h3 className="mx-auto w-full max-w-2xl text-center font-serif text-[22px] leading-snug text-foreground/90 whitespace-pre-wrap break-words">{q.question}</h3>

                  {q.answer ? (
                    <div
                      className={`animate-letter mt-4 w-full rounded-2xl p-4 text-center max-h-[400px] overflow-y-auto custom-scrollbar ${getLetterColor(idx)}`}
                      style={{ animationDelay: `${idx * 100}ms` }}
                    >
                      <p className="mx-auto w-full max-w-2xl text-center font-serif text-lg leading-relaxed whitespace-pre-wrap break-words" style={{ fontFamily: "var(--font-serif)" }}>
                        {q.answer}
                      </p>
                      <p className="mt-4 text-sm opacity-70">— {ownerName}</p>
                    </div>
                  ) : (
                    <p className="mt-5 text-sm text-muted-foreground">
                      {ownerName} has not answered yet.
                    </p>
                  )}

                  {q.is_published && !q.safety_flag && (
                    <ShareCardButton
                      question={q}
                      wallUsername={wallUsername}
                      ownerName={ownerName}
                      wallTheme={wallTheme}
                      customTheme={customTheme}
                    />
                  )}

                  {isOwner && editMode && (
                    <QuestionAdminControls
                      question={q}
                      onGone={() =>
                        setGoneIds((prev) => new Set(prev).add(q.id))
                      }
                      onBack={() =>
                        setGoneIds((prev) => {
                          const next = new Set(prev);
                          next.delete(q.id);
                          return next;
                        })
                      }
                    />
                  )}
                </div>
              </article>
                  );
                })()
              ),
            )
          )}
        </div>
      </div>
    </section>
  );
}
