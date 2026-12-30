import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { submitEntry } from "@/lib/entries";
import { submitQuestion } from "@/lib/questions";
import { getVisitorId } from "@/lib/visitor";
import { useSession } from "@/hooks/use-session";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { carriedTheme } from "@/lib/pending-wall";

/** What just landed, so the wall can answer the send properly:
    refresh, and scroll to the new fragment only when it is
    actually on the public wall to be scrolled to. */
export type SentInfo = {
  kind: "fragment" | "question";
  entryId?: string;
  /** True only for a fragment a visitor can see on the wall
      right now: not sealed, not private, not waiting for
      approval. Everything else gets honest words, no scroll
      towards something that is not there. */
  visibleOnWall: boolean;
};

interface Props {
  profileId: string;
  ownerName: string;
  /** When the wall's question box is switched off, visitors only leave fragments. */
  qaEnabled?: boolean;
  /** The owner reads fragments before they appear: a new one
      waits hidden in their queue instead of landing on the wall. */
  approveMode?: boolean;
  onSent?: (info: SentInfo) => void;
}

export function SubmissionForm({ profileId, ownerName, qaEnabled = true, approveMode = false, onSent }: Props) {
  const { profile: myProfile, loading: sessionLoading } = useSession();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [asQuestion, setAsQuestion] = useState(false);
  const [sealed, setSealed] = useState(false);
  const [onlyForOwner, setOnlyForOwner] = useState(false);
  const [sealDate, setSealDate] = useState("");
  const [submitting, setSubmitting] = useState(false);
  // Signed in? Your name is already known, so the form starts
  // with it filled in. Typing over it wins, and it never
  // refills over something you wrote yourself.
  const nameTouched = useRef(false);
  const signedInName = myProfile
    ? myProfile.display_name.trim() || myProfile.username
    : "";
  useEffect(() => {
    if (signedInName && !nameTouched.current) setName(signedInName);
  }, [signedInName]);

  const maxLength = asQuestion ? 800 : 3000;
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  // Who sent it, for our own tracking, not for display. A
  // logged-in sender's username is always stored, even with the
  // anonymous toggle on, and the browser's visitor id is stored
  // with every fragment and question. That record stays in the
  // database: visitors' browsers never receive it, and the wall's
  // owner sees the name only when the sender did not hide. The
  const recordedSender = myProfile ? myProfile.username : null;

  // The send moment deserves more than a cleared form. Someone
  // who just left something heartfelt and has no wall of their
  // own gets one gentle invitation, once ever: dismissing it, or
  // simply letting it pass, means it never asks again. The
  // footer keeps its create-your-own-wall band either way,
  // and both carry this wall's theme into signup.
  function successToast(message: string) {
    let invite = false;
    try {
      invite =
        !sessionLoading &&
        !myProfile &&
        !window.localStorage.getItem("fragments-claim-invite-seen");
      if (invite) {
        window.localStorage.setItem("fragments-claim-invite-seen", "1");
      }
    } catch {
      invite = false;
    }
    if (!invite) {
      toast.success(message);
      return;
    }
    toast.success(message, {
      description: "Want a wall of your own, for fragments like this one?",
      duration: 9000,
      action: {
        label: "Create my wall",
        onClick: () => {
          const theme = carriedTheme(
            document.documentElement.dataset.theme,
          );
          void navigate({
            to: "/signup",
            search: theme ? { theme } : undefined,
          });
        },
      },
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const clean = message.trim();
    if (!clean) {
      toast.error(asQuestion ? "Write a real question first" : "Please write a message");
      return;
    }
    if (asQuestion && clean.length < 3) {
      toast.error("Write a real question first");
      return;
    }
    if (sealed && !sealDate) {
      toast.error("Pick the day this fragment should open");
      return;
    }
    setSubmitting(true);
    try {
      if (asQuestion) {
        await submitQuestion({
          profile_id: profileId,
          name: anonymous ? null : name.trim().slice(0, 40) || null,
          question: clean,
          is_anonymous: anonymous,
          sender_username: recordedSender,
          sender_visitor_id: getVisitorId(),
        });
        successToast(`Question sent for ${ownerName} to answer ✨`);
        onSent?.({ kind: "question", visibleOnWall: false });
      } else {
        const entryId = await submitEntry({
          profile_id: profileId,
          name: anonymous ? null : name.trim().slice(0, 40) || null,
          message: clean,
          // No colour choice in the composer (31 Dec 2026): the
          // owner picks the wall's palette in Manage wall, and a
          // new fragment draws one of its six slots.
          color: ["blush", "lavender", "lilac", "sky", "mint", "peach"][
            Math.floor(Math.random() * 6)
          ],
          reveal_date: sealed ? new Date(`${sealDate}T00:00:00`).toISOString() : null,
          is_private: onlyForOwner,
          approve_mode: approveMode,
          sender_username: recordedSender,
          sender_hidden: anonymous,
          sender_visitor_id: getVisitorId(),
        });
        successToast(
          onlyForOwner && sealed && approveMode
            ? `Sealed and only for ${ownerName}, waiting for their okay before its day comes 🔒`
            : onlyForOwner && sealed
              ? `Sealed until its day, and only for ${ownerName} after that 🔒`
              : onlyForOwner && approveMode
                ? `Sent only for ${ownerName} 🤍 It waits for their okay, and never shows on the public wall`
                : onlyForOwner
                  ? `Sent only for ${ownerName} 🤍 It will never show on the public wall`
                  : sealed && approveMode
                    ? `Sealed, and waiting for ${ownerName} to approve it before its day comes 🔒`
                    : sealed
                      ? "Your fragment is sealed until its day comes 🔒"
                      : approveMode
                        ? `Sent 🤍 It will appear once ${ownerName} approves it`
                        : "Your fragment has been added 🤍",
        );
        onSent?.({
          kind: "fragment",
          entryId,
          visibleOnWall: !sealed && !onlyForOwner && !approveMode,
        });
      }
      nameTouched.current = false;
      setName(signedInName);
      setMessage("");
      setAnonymous(false);
      setAsQuestion(false);
      setSealed(false);
      setOnlyForOwner(false);
      setSealDate("");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Something went wrong. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="glass rounded-4xl p-8 sm:p-10">
      <div className="grid gap-6">
        <div className="space-y-2">
          <Label htmlFor="name">Your name</Label>
          <Input
            id="name"
            value={anonymous ? "" : name}
            onChange={(e) => {
              nameTouched.current = true;
              setName(e.target.value);
            }}
            maxLength={40}
            disabled={anonymous}
            placeholder={anonymous ? "Anonymous" : "Who is this from?"}
            className="bg-background/70"
          />
          <div className="flex items-center gap-3 pt-1">
            <Switch id="anon" checked={anonymous} onCheckedChange={setAnonymous} />
            <Label htmlFor="anon" className="text-sm text-muted-foreground">
              Leave anonymously
            </Label>
          </div>
          <div className="flex items-center gap-3 pt-1">
          {qaEnabled && (
            <Switch id="as-question" checked={asQuestion} onCheckedChange={setAsQuestion} />
          )}
          {qaEnabled && (
            <Label htmlFor="as-question" className="text-sm text-muted-foreground">
              Ask a question {ownerName} can answer
            </Label>
          )}
          </div>
          {!asQuestion && (
            <div className="flex items-center gap-3 pt-1">
              <Switch id="sealed" checked={sealed} onCheckedChange={setSealed} />
              <Label htmlFor="sealed" className="text-sm text-muted-foreground">
                Seal it until a future day
              </Label>
            </div>
          )}
          {!asQuestion && (
            <div className="flex items-center gap-3 pt-1">
              <Switch id="only-for-owner" checked={onlyForOwner} onCheckedChange={setOnlyForOwner} />
              <Label htmlFor="only-for-owner" className="text-sm text-muted-foreground">
                Only for {ownerName}
              </Label>
            </div>
          )}
          {!asQuestion && (
            <p className="text-xs leading-relaxed text-muted-foreground">
              A private fragment that can only be seen by {ownerName}.
            </p>
          )}
          {!asQuestion && sealed && (
            <div className="space-y-2 pt-1">
              <Label htmlFor="seal-date">Opens on</Label>
              <Input
                id="seal-date"
                type="date"
                min={tomorrow}
                value={sealDate}
                onChange={(e) => setSealDate(e.target.value)}
                className="bg-background/70"
              />
              <p className="text-xs text-muted-foreground">
                Nobody can read it before that day, not even {ownerName}.
              </p>
            </div>
          )}
        </div>

      </div>

      <div className="mt-6 space-y-2">
        <div className="flex justify-between text-sm">
          <Label htmlFor="message">{asQuestion ? "Your question" : "Your message"}</Label>
          <span className="text-xs text-muted-foreground">
            {message.length}/{maxLength}
          </span>
        </div>
        <Textarea
          id="message"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder={
            asQuestion
              ? "Ask anything…"
              : "Share a memory, a wish, or a few kind words…"
          }
          rows={5}
          className="bg-background/70 custom-scrollbar"
          maxLength={maxLength}
        />
      </div>

      {approveMode && !asQuestion && (
        <p className="mt-6 text-xs leading-relaxed text-muted-foreground">
          {onlyForOwner
            ? `${ownerName} reads fragments before anything appears here, so yours will wait for their okay first. Private stays private either way: approving it never puts it on the public wall.`
            : `${ownerName} reads fragments before they appear here, so yours will wait for their okay first. Nothing shows on the wall until they approve it.`}
        </p>
      )}

      <div className="mt-6 flex justify-end">
        <Button type="submit" size="lg" disabled={submitting} className="w-full rounded-full px-8 sm:w-auto">
          {submitting
            ? "Sending…"
            : asQuestion
              ? "Send question"
              : onlyForOwner && sealed
                ? "Seal it privately"
                : onlyForOwner
                  ? "Send privately"
                  : sealed
                    ? "Seal this fragment"
                    : "Leave a fragment"}
        </Button>
      </div>
    </form>
  );
}
