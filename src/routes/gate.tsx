import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { seoHead } from "@/lib/seo";
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/hooks/use-session";
import {
  createProfile,
  fetchAllProfiles,
  fetchReports,
  isReservedUsername,
  isUsernameAvailable,
  normalizeUsername,
  updateProfile,
  USERNAME_RE,
  type Profile,
} from "@/lib/platform";
import {
  blockEntrySender,
  deleteEntry,
  dismissPendingEntry,
  fetchEntries,
  fetchOwnerSealedEntries,
  fetchOwnerSealedReadyEntries,
  isSealedReady,
  markSealedOpened,
  readOpenedSealedIds,
  setEntryVisibility,
  subscribeToEntries,
  type Entry,
  type SealedEntry,
} from "@/lib/entries";
import {
  approveSafetyQuestion,
  blockQuestionSender,
  deleteQuestion,
  fetchQuestions,
  hideSafetyQuestion,
  subscribeToQuestions,
  type Question,
} from "@/lib/questions";
import { safetyFlagLabel } from "@/lib/safety";
import { fetchPolls, closePoll, type Poll } from "@/lib/polls";
import {
  buildLeaderboard,
  closeQuiz,
  fetchAttempts,
  fetchQuestions as fetchQuizQuestions,
  fetchQuizzes,
  setKillerQuestion,
  setLeaderboardPublic,
  type Quiz,
  type QuizAttempt,
  type QuizQuestion,
} from "@/lib/quizzes";
import { fetchCapsules, type Capsule } from "@/lib/capsules";
import { fetchLetters, markLetterOpened, type Letter } from "@/lib/letters";
import { fetchReactions, type ReactionCounts } from "@/lib/reactions";
import { fetchRepliedFragments, fetchReplies } from "@/lib/replies";
import {
  addToCollection,
  createCollection,
  deleteCollection,
  fetchAllCollectionItems,
  fetchCollections,
  removeFromCollection,
  type Collection,
} from "@/lib/collections";
import { getVisitorId } from "@/lib/visitor";
import { supabase } from "@/integrations/supabase/client";
import { isInternalEmail, visibleEmail } from "@/lib/auth-email";
import { canNativeShare, quizShareUrl, shareOrCopyLink, wallShareUrl } from "@/lib/share";
const QRCode = lazy(() => import("react-qr-code"));
import { parseSocialLinks, showSection, SOCIAL_PLATFORMS, validateSocialUrl, type SocialLink, type WallSections } from "@/lib/social";
import { FragmentCard } from "@/components/FragmentCard";
import { SealedReadyCard } from "@/components/SealedReadyCard";
import { QASection } from "@/components/QASection";
import { CreateSheet } from "@/components/CreateSheet";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
const ThemeEditorPanel = lazy(() =>
  import("@/components/ThemeEditorPanel").then((m) => ({
    default: m.ThemeEditorPanel,
  })),
);
import { useTheme, applyThemeToDocument } from "@/context/ThemeContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  carriedTheme,
  clearPendingProfile,
  readPendingProfile,
} from "@/lib/pending-wall";
import { WallDecorations } from "@/components/WallDecorations";
import { CUSTOM_THEME_NAME, isThemeName, themeDef } from "@/lib/themes";
import {
  DEFAULT_CUSTOM_THEME,
  parseCustomTheme,
  type CustomTheme,
} from "@/lib/custom-theme";
import { parseThemeOverrides } from "@/lib/theme-overrides";
import { toast } from "sonner";
import { ChevronDown, Copy, Lock, Share2, ShieldCheck, Home, Inbox, Palette, User, Plus, Hourglass, Mail, BarChart3, Gamepad2, Trophy } from "lucide-react";

// Toasts dedupe by kind and message: tapping Share, Keep or a
// switch five times replaces the one toast instead of stacking
// five copies of it. Different messages still stack normally.
const notify = {
  success: (message: string) =>
    toast.success(message, { id: `gate-success:${message}` }),
  error: (message: string) =>
    toast.error(message, { id: `gate-error:${message}` }),
};

export const Route = createFileRoute("/gate")({
  head: () =>
    seoHead({
      title: "Your wall manager · Fragments",
      description: "Manage your Fragments wall.",
      path: "/gate",
      noindex: true,
    }),
  component: GatePage,
});

function ClaimWallForm({
  userId,
  email,
  googleName,
  onClaimed,
  onSignOut,
}: {
  userId: string;
  email?: string | null;
  googleName?: string | null;
  onClaimed: () => void;
  onSignOut: () => Promise<void>;
}) {
  const { setTheme } = useTheme();
  const navigate = useNavigate();
  const pending = readPendingProfile();
  // The theme of the wall they fell for before signing up,
  // carried through Google or email in localStorage. Their
  // wall is born wearing it; an unknown or retired name in
  // storage is ignored and Timeline, the new-wall default, stands.
  const carried = carriedTheme(pending.theme);
  const [username, setUsername] = useState<string>(pending.username ?? "");
  const [displayName, setDisplayName] = useState<string>(
    pending.display_name ?? googleName ?? "",
  );
  const [touched, setTouched] = useState(Boolean(pending.username));
  const [state, setState] = useState<"idle" | "checking" | "ok" | "taken" | "invalid" | "reserved">("idle");
  const [busy, setBusy] = useState(false);
  // Newsletter is separate consent, so the box starts
  // unticked and ticking it is the opt-in. Fragment update
  // emails are the default-on ones, in the wall manager.
  // Existing walls keep their stored choice either way.
  const [newsletterOptIn, setNewsletterOptIn] = useState(false);

  // This form is recovery now, not a step everyone passes
  // through. Username sign-up creates the wall with the
  // account, and a username typed before Google is created
  // on the return. It shows only when no name was picked
  // (plain Google) or the picked name could not be created.
  // Everything
  // else is prefilled: display name from the Google profile, and
  // a suggested username from the email (or name) that is checked
  // against taken names, with a number added until one is free.
  // One tap then claims it; editing either field is optional.
  useEffect(() => {
    if (touched || username) return;
    const slug = (raw: string) =>
      raw.toLowerCase().replace(/[^a-z0-9_]+/g, "").slice(0, 20);
    const base =
      slug((email ?? "").split("@")[0]) ||
      slug(googleName ?? "") ||
      "mywall";
    const root = base.length >= 3 ? base : `${base}wall`.slice(0, 20);
    let cancelled = false;
    (async () => {
      for (let i = 0; i < 20 && !cancelled; i++) {
        const candidate =
          i === 0 ? root : `${root.slice(0, 20 - String(i).length)}${i}`;
        if (!USERNAME_RE.test(candidate) || isReservedUsername(candidate)) continue;
        try {
          if (await isUsernameAvailable(candidate)) {
            if (!cancelled) setUsername(candidate);
            return;
          }
        } catch {
          if (!cancelled) setUsername(root);
          return;
        }
      }
      if (!cancelled) setUsername(root);
    })();
    return () => {
      cancelled = true;
    };
    // Runs once on mount; touched/username guard re-entry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const name = normalizeUsername(username);
    if (!name) return setState("idle");
    if (!USERNAME_RE.test(name)) return setState("invalid");
    if (isReservedUsername(name)) return setState("reserved");
    setState("checking");
    const t = setTimeout(async () => {
      try {
        setState((await isUsernameAvailable(name)) ? "ok" : "taken");
      } catch {
        setState("idle");
      }
    }, 450);
    return () => clearTimeout(t);
  }, [username]);

  async function claim(e: React.FormEvent) {
    e.preventDefault();
    const name = normalizeUsername(username);
    if (!USERNAME_RE.test(name)) {
      notify.error("Pick a username with 3 to 20 letters, numbers or underscores");
      return;
    }
    if (isReservedUsername(name)) {
      notify.error("That name belongs to Fragments — pick another one");
      return;
    }
    setBusy(true);
    try {
      const created = await createProfile({
        username: name,
        display_name: displayName.trim() || googleName?.trim() || name,
        auth_user_id: userId,
        ...(carried ? { theme: carried } : {}),
      });
      if (newsletterOptIn && visibleEmail(email)) {
        // Consent saves as its own step, so a database that
        // has not run migration 015 yet never blocks claiming.
        try {
          await updateProfile(created.id, {
            newsletter_opt_in: true,
            newsletter_opt_in_at: new Date().toISOString(),
          });
        } catch {
          notify.error(
            "Your wall is claimed, but the newsletter signup could not save yet. You can turn it on in your wall manager.",
          );
        }
      }
      if (isThemeName(created.theme)) setTheme(created.theme);
      clearPendingProfile();
      notify.success("Your wall is live");
      onClaimed();
      navigate({ to: "/$username", params: { username: name } });
    } catch (err) {
      notify.error(err instanceof Error ? err.message : "Could not claim that name");
    } finally {
      setBusy(false);
    }
  }

  const linkName = normalizeUsername(username);
  const firstName = googleName?.split(" ")[0];
  // The name remembered from before sign-up already has a
  // wall. That wall belongs to some account, maybe this
  // person's other sign-in, so say it plainly and offer the
  // door back to sign-in instead of a bare "taken" that
  // reads like the name they picked was stolen.
  const pendingNameHasWall =
    Boolean(pending.username) &&
    normalizeUsername(pending.username ?? "") === linkName &&
    state === "taken";
  // Warm cream, one card (V1, approved by Angelic 30 Dec 2026
  // after the pocket-of-notes shell read as mad ugly). Height
  // is capped at the screen so this box itself scrolls: the
  // body never scrolls, and a min-height box just grew past
  // it and clipped the Claim button out of reach. The
  // link preview line explains itself, fields stay prefilled,
  // one tap still claims. Logic unchanged.
  return (
    <div className="h-[100dvh] max-h-[100dvh] touch-pan-y overflow-y-auto overscroll-contain bg-[#fdf6ec] px-5 py-7 text-[#3d2c22]">
      <p className="text-center font-serif text-[20px] font-bold tracking-tight">
        fragments<span className="text-[#c65d3b]">.</span>
      </p>
      <div className="mx-auto mt-8 w-full max-w-[430px] rounded-[28px] bg-white px-6 pb-7 pt-8 shadow-[0_18px_44px_rgba(120,72,40,0.10)]">
        <h1 className="font-serif text-[31px] font-semibold leading-[1.15] tracking-tight">
          {firstName ? `Welcome, ${firstName}` : "Welcome"}
        </h1>
        <p className="mt-2.5 text-[15px] leading-relaxed text-[#8a7466]">
          Pick the name people see and the link they tap.
        </p>
        <p className="mt-6 overflow-hidden text-ellipsis whitespace-nowrap rounded-2xl bg-[#fdf6ec] px-3.5 py-3.5 text-[12.5px]">
          <strong className="font-semibold">myfragment.link/{linkName || "yourname"}</strong>
          {state === "ok" && <span className="font-semibold text-[#4c8a52]">{"  "}✓ available</span>}
        </p>
        <form onSubmit={claim}>
          <label htmlFor="claim-display" className="mt-5 block text-[13px] font-semibold text-[#6b5546]">
            Name on your wall
          </label>
          <input
            id="claim-display"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Heaven, Angelic, anything"
            className="mt-2 w-full rounded-[14px] border-[1.5px] border-[#ead9c8] bg-white px-4 py-3.5 text-[16px] text-[#3d2c22] outline-none placeholder:text-[#b09a88] focus:border-[#c65d3b]"
          />
          <label htmlFor="claim-username" className="mt-5 block text-[13px] font-semibold text-[#6b5546]">
            Your link
          </label>
          <div className="mt-2 flex items-center rounded-[14px] border-[1.5px] border-[#ead9c8] bg-white px-4 focus-within:border-[#c65d3b]">
            <span className="shrink-0 text-[14px] text-[#b09a88]">myfragment.link/</span>
            <input
              id="claim-username"
              required
              value={username}
              onChange={(e) => {
                setTouched(true);
                setUsername(e.target.value);
              }}
              placeholder="yourname"
              autoCapitalize="none"
              autoCorrect="off"
              className="min-w-0 flex-1 bg-transparent py-3.5 pl-0.5 text-[16px] font-semibold text-[#3d2c22] outline-none placeholder:text-[#b09a88]"
            />
            {state === "ok" && <span aria-hidden className="shrink-0 font-bold text-[#4c8a52]">✓</span>}
          </div>
          <p className="mt-1.5 min-h-4 text-xs font-medium text-[#8a7466]" aria-live="polite">
            {state === "checking" && "Checking that name…"}
            {state === "taken" && !pendingNameHasWall && "That username is taken. Try another."}
            {state === "reserved" && "That name belongs to Fragments. Pick another one."}
            {state === "invalid" && "3 to 20 characters: small letters, numbers, underscores."}
          </p>
          {pendingNameHasWall && (
            <div className="mt-3 rounded-2xl bg-[#fdf6ec] px-4 py-3.5 text-[14px] leading-relaxed text-[#6b5546]">
              <p>
                <strong className="font-semibold">myfragment.link/{linkName}</strong>{" "}
                already has a wall. If that wall is yours, you are
                signed in with a different account. Sign out and
                sign in the way you made it. If it is not yours,
                pick a different name above.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    clearPendingProfile();
                    await onSignOut();
                    navigate({ to: "/login" });
                  } finally {
                    setBusy(false);
                  }
                }}
                className="mt-3 w-full rounded-full border-[1.5px] border-[#c65d3b] py-2.5 text-[14px] font-semibold text-[#c65d3b] disabled:opacity-50"
              >
                Sign out and sign in
              </button>
            </div>
          )}
          <label className="mt-4 flex cursor-pointer items-start gap-2.5 text-[14px] leading-snug text-[#6b5546]">
            <input
              type="checkbox"
              checked={newsletterOptIn}
              onChange={(e) => setNewsletterOptIn(e.target.checked)}
              className="mt-0.5 h-[19px] w-[19px] shrink-0 cursor-pointer appearance-none rounded-[5px] border-[1.5px] border-[#d8c3ae] bg-white checked:border-[#c65d3b] checked:bg-[#c65d3b]"
            />
            <span>
              Email me Fragments updates and the newsletter
              <span className="mt-0.5 block text-xs text-[#8a7466]">
                Only if you tick this. Turn it off any time in your wall manager.
              </span>
            </span>
          </label>
          <button
            type="submit"
            disabled={busy || !linkName || state === "checking" || state === "taken" || state === "reserved" || state === "invalid"}
            className="mt-7 w-full rounded-full bg-[#c65d3b] py-4 text-[16px] font-semibold text-white transition-opacity disabled:opacity-50"
          >
            {busy ? "Claiming…" : "Claim my wall"}
          </button>
          <p className="mt-4 text-center text-[13px] text-[#b09a88]">
            Change the name, link and theme anytime in your wall manager.
          </p>
        </form>
      </div>
    </div>
  );
}

function SealedRow({
  entry,
  onApprove,
  onKeepHidden,
}: {
  entry: SealedEntry;
  onApprove?: () => void;
  onKeepHidden?: () => void;
}) {
  const opens = new Date(entry.reveal_date).toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const waiting = !!entry.pending_approval && entry.is_visible === false;
  return (
    <div className="glass flex items-center gap-4 rounded-3xl p-5">
      <Lock className="h-5 w-5 shrink-0 text-primary" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="mb-1.5 inline-flex items-center gap-1 rounded-full bg-background/60 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide">
          <Lock className="h-3 w-3" aria-hidden /> Sealed · private until it opens
        </p>
        <p className="font-medium">Sealed until {opens}</p>
        <p className="text-sm text-muted-foreground">
          from {entry.name?.trim() ? entry.name : "Anonymous"}. Even you cannot
          read it early.{" "}
          {waiting
            ? "It is waiting for your approval, so no sealed note shows on your wall yet."
            : entry.is_private
              ? "It was sent only for you, so it stays hidden from your wall after it opens until you unhide it."
              : "On the day it will wait at the top here and on your wall with an Open button."}
        </p>
        {waiting && (
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" className="min-h-11 rounded-full px-5" onClick={onApprove}>
              Approve
            </Button>
            <Button size="sm" variant="secondary" className="min-h-11 rounded-full px-5" onClick={onKeepHidden}>
              Keep hidden
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

// One fragment waiting in the approve-first queue. Plain and
// compact on purpose: read it, approve it onto the wall, or
// keep it hidden in the inbox.
function PendingRow({
  entry,
  onApprove,
  onKeepHidden,
  onDelete,
  onBlock,
}: {
  entry: Entry;
  onApprove: () => void;
  onKeepHidden: () => void;
  onDelete?: () => void;
  onBlock?: () => void;
}) {
  return (
    <div className="glass rounded-3xl p-5">
      {entry.safety_flag && (
        <p className="mb-2 inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-red-900">
          <ShieldCheck className="h-3 w-3" aria-hidden /> {safetyFlagLabel(entry.safety_flag)}
        </p>
      )}
      {entry.is_private && (
        <p className="mb-2 ml-1 inline-flex items-center gap-1 rounded-full bg-background/60 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide">
          <Lock className="h-3 w-3" aria-hidden /> Only for you · hidden
        </p>
      )}
      <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{entry.message}</p>
      <p className="mt-2 text-xs text-muted-foreground">
        from {entry.name?.trim() ? entry.name : "Anonymous"}
        {entry.sender_username && !entry.sender_hidden
          ? ` · signed in as @${entry.sender_username}`
          : ""}
        {entry.is_private
          ? " · approving keeps it hidden unless you later unhide it"
          : ""}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" className="min-h-11 rounded-full px-5" onClick={onApprove}>
          Approve
        </Button>
        <Button size="sm" variant="secondary" className="min-h-11 rounded-full px-5" onClick={onKeepHidden}>
          {entry.safety_flag ? "Hide" : "Keep hidden"}
        </Button>
        {entry.safety_flag && onDelete && (
          <Button size="sm" variant="secondary" className="min-h-11 rounded-full px-5" onClick={onDelete}>
            Delete
          </Button>
        )}
        {entry.safety_flag && onBlock && (
          <Button size="sm" variant="secondary" className="min-h-11 rounded-full px-5" onClick={onBlock}>
            Block sender
          </Button>
        )}
      </div>
      {entry.safety_flag && (
        <p className="mt-2 text-xs text-muted-foreground">
          Nobody else can see this. It is not on your wall, in counts or in share previews until you approve it.
        </p>
      )}
    </div>
  );
}

function FlaggedQuestionRow({
  question,
  onApprove,
  onHide,
  onDelete,
  onBlock,
}: {
  question: Question;
  onApprove: () => void;
  onHide: () => void;
  onDelete: () => void;
  onBlock: () => void;
}) {
  return (
    <div className="glass rounded-3xl p-5 text-left">
      <p className="mb-2 inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-red-900">
        <ShieldCheck className="h-3 w-3" aria-hidden /> {safetyFlagLabel(question.safety_flag)}
      </p>
      <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{question.question}</p>
      <p className="mt-2 text-xs text-muted-foreground">
        from {question.is_anonymous ? "Anonymous" : question.name?.trim() || "Anonymous"}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" className="min-h-11 rounded-full px-5" onClick={onApprove}>Approve</Button>
        <Button size="sm" variant="secondary" className="min-h-11 rounded-full px-5" onClick={onHide}>Hide</Button>
        <Button size="sm" variant="secondary" className="min-h-11 rounded-full px-5" onClick={onDelete}>Delete</Button>
        <Button size="sm" variant="secondary" className="min-h-11 rounded-full px-5" onClick={onBlock}>Block sender</Button>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Nobody else can see this. Approving lets it wait for your answer like a normal question.
      </p>
    </div>
  );
}

function PlatformSection() {
  const queryClient = useQueryClient();
  const { data: profiles = [] } = useQuery({
    queryKey: ["all-profiles"],
    queryFn: fetchAllProfiles,
  });
  const { data: reports = [] } = useQuery({
    queryKey: ["reports"],
    queryFn: fetchReports,
  });
  const byId = new Map(profiles.map((p) => [p.id, p]));

  async function toggleSuspend(p: Profile) {
    try {
      await updateProfile(p.id, { suspended: !p.suspended });
      notify.success(p.suspended ? `@${p.username} restored` : `@${p.username} suspended`);
      queryClient.invalidateQueries({ queryKey: ["all-profiles"] });
    } catch {
      notify.error("Could not update that wall");
    }
  }

  return (
    <div className="space-y-10">
      <div className="glass rounded-3xl p-5">
        <p className="font-serif text-3xl">{profiles.length}</p>
        <p className="text-sm text-muted-foreground">
          {profiles.length === 1 ? "person has" : "people have"} signed up
        </p>
      </div>
      <section>
        <h2 className="font-serif text-3xl">Reports</h2>
        {reports.length === 0 ? (
          <p className="mt-3 text-muted-foreground">No reports. Quiet platform.</p>
        ) : (
          <div className="mt-4 space-y-3">
            {reports.map((r) => (
              <div key={r.id} className="glass rounded-3xl p-5">
                <p className="font-medium">
                  Wall: @{byId.get(r.profile_id)?.username ?? "unknown"}
                </p>
                <p className="mt-1 text-sm text-foreground/80">
                  {r.reason?.trim() ? r.reason : "No reason given."}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {new Date(r.created_at).toLocaleString()}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
      <section>
        <h2 className="font-serif text-3xl">All walls</h2>
        <div className="mt-4 space-y-3">
          {profiles.map((p) => (
            <div
              key={p.id}
              className="glass flex flex-wrap items-center justify-between gap-3 rounded-3xl p-5"
            >
              <div>
                <p className="font-medium">
                  @{p.username}
                  {p.is_platform_admin && " · platform owner"}
                  {p.suspended && " · suspended"}
                </p>
                <p className="text-sm text-muted-foreground">
                  {p.display_name} · joined {new Date(p.created_at).toLocaleDateString()}
                </p>
              </div>
              {!p.is_platform_admin && (
                <Button
                  size="sm"
                  variant={p.suspended ? "secondary" : "destructive"}
                  onClick={() => toggleSuspend(p)}
                  className="rounded-full"
                >
                  {p.suspended ? "Unsuspend" : "Suspend"}
                </Button>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

// Where the owner left the gate: tab, inbox tab and each
// tab's scroll place, kept for this browsing session so a
// reload (or a trip to the wall and back) returns them to
// where they were instead of dumping them on Home at the
// top. Session storage, not local: a fresh visit tomorrow
// still starts on Home.
type GateTab = "home" | "inbox" | "themes" | "profile" | "platform";
type InboxTab = "fragments" | "questions" | "memory";
const GATE_PLACE_KEY = "fragments-gate-place";

interface GatePlace {
  tab: GateTab;
  inboxTab: InboxTab;
  scroll: Partial<Record<GateTab, number>>;
}

function readGatePlace(): GatePlace {
  const fallback: GatePlace = { tab: "home", inboxTab: "fragments", scroll: {} };
  try {
    const raw = JSON.parse(
      sessionStorage.getItem(GATE_PLACE_KEY) ?? "null",
    ) as Partial<GatePlace> | null;
    if (!raw || typeof raw !== "object") return fallback;
    const tabs: GateTab[] = ["home", "inbox", "themes", "profile", "platform"];
    const inboxTabs: InboxTab[] = ["fragments", "questions", "memory"];
    return {
      tab: tabs.includes(raw.tab as GateTab) ? (raw.tab as GateTab) : "home",
      inboxTab: inboxTabs.includes(raw.inboxTab as InboxTab)
        ? (raw.inboxTab as InboxTab)
        : "fragments",
      scroll:
        raw.scroll && typeof raw.scroll === "object" ? raw.scroll : {},
    };
  } catch {
    return fallback;
  }
}

function GatePage() {
  const navigate = useNavigate();
  const {
    session,
    user,
    profile,
    profileStatus,
    profileUserId,
    initialised,
    loading,
    loadError,
    retry,
    refreshProfile,
    signOut,
  } = useSession();
  const { setTheme } = useTheme();
  const queryClient = useQueryClient();
  // Restored place. The server paint is the loading screen
  // either way, so reading session storage here cannot
  // mismatch it; the tab only renders once the profile
  // lands, by which time this is simply where they were.
  const [place] = useState<GatePlace>(() =>
    typeof window === "undefined"
      ? { tab: "home", inboxTab: "fragments", scroll: {} }
      : readGatePlace(),
  );
  const [tab, setTab] = useState<GateTab>(place.tab);
  const [inboxTab, setInboxTab] = useState<InboxTab>(place.inboxTab);
  const mainRef = useRef<HTMLElement>(null);
  const gateScrollRef = useRef<Partial<Record<GateTab, number>>>({
    ...place.scroll,
  });
  const scrollSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const restoringScrollRef = useRef(false);
  const userScrolledForRef = useRef<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [socialDraft, setSocialDraft] = useState<Record<string, string>>({});
  const [showMoreSocials, setShowMoreSocials] = useState(false);
  const [sections, setSections] = useState<WallSections>({});
  const [qotd, setQotd] = useState("");
  const [wallOpen, setWallOpen] = useState(true);
  const [approveMode, setApproveMode] = useState(false);
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [newsletterOptIn, setNewsletterOptIn] = useState(false);
  const [recoveryEmail, setRecoveryEmail] = useState("");
  const [savingEmail, setSavingEmail] = useState(false);
  const [reactionsEnabled, setReactionsEnabled] = useState(true);
  const [customPrompt, setCustomPrompt] = useState("");
  // One Save writes the whole Profile form, Currently
  // included (Angelic, 31 Dec 2026). Older tagline,
  // about and rules values stay stored but are not shown or
  // edited; the introduction is enough.
  const [currentlyLabel, setCurrentlyLabel] = useState("");
  const [currentlyText, setCurrentlyText] = useState("");
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [memoryFilter, setMemoryFilter] = useState<string>("kept");
  const [newCollectionName, setNewCollectionName] = useState("");
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  // When this owner last looked at their inbox, for the unread
  // badge. Kept in localStorage per owner, so it needs no database
  // column; another browser simply starts its own count.
  const [lastSeenAt, setLastSeenAt] = useState<number | null>(null);
  // The new counts as they stood when the inbox was opened, so the
  // inbox tabs can still say what is new after the badge clears.
  const [inboxNew, setInboxNew] = useState({ fragments: 0, questions: 0 });
  const prevTabRef = useRef(tab);

  // The gate wears the owner's saved look. The theme itself is
  // changed from the wall's palette button or the Themes tab here.
  const savedTheme = isThemeName(profile?.theme) ? profile.theme : "moonlight";
  // Decorations belong on the wall, not floating over the
  // theme picker while she is trying to compare tiles
  // (Angelic, 31 Dec 2026).
  const gateDecorations =
    tab === "themes"
      ? []
      : (parseThemeOverrides(profile?.theme_overrides)?.decorations ??
        themeDef(savedTheme)?.decorations ??
        []);

  useEffect(() => {
    // Only a settled "nobody is signed in" may bounce to the
    // sign-in page. Before initialised, the stored session
    // may not be read yet, or a Google return code may still
    // be exchanging; bouncing then is what sent people who
    // had just created an account back to sign in.
    if (initialised && !loading && !user && !loadError) {
      navigate({ to: "/login" });
    }
  }, [initialised, loading, user, loadError, navigate]);

  // Landing from the recovery-email confirmation link:
  // /api/recovery-email redirects here with the outcome.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const state = params.get("email");
    if (!state) return;
    params.delete("email");
    const rest = params.toString();
    window.history.replaceState(
      null,
      "",
      window.location.pathname + (rest ? `?${rest}` : ""),
    );
    if (state === "added") {
      notify.success("Email added. You can reset your password with it now");
      supabase.auth.refreshSession().then(() => refreshProfile(session));
    } else if (state === "expired") {
      notify.error("That link expired. Add your email again for a fresh one");
    } else if (state === "taken") {
      notify.error("That email already belongs to another wall");
    } else {
      notify.error("That link did not work. Add your email again");
    }
    // Runs once on landing; session/refresh are read as they are.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.display_name);
      setBio(profile.bio ?? "");
      const links = parseSocialLinks(profile.social_links);
      const draft: Record<string, string> = {};
      for (const l of links) draft[l.platform] = l.url;
      setSocialDraft(draft);
      setSections(profile.sections ?? {});
      setQotd(profile.qotd ?? "");
      setWallOpen(profile.wall_open);
      setApproveMode(profile.approve_mode ?? false);
      setEmailNotifications(profile.email_notifications ?? true);
      setNewsletterOptIn(profile.newsletter_opt_in ?? false);
      setReactionsEnabled(profile.reactions_enabled ?? true);
      setCustomPrompt(profile.custom_prompt ?? "");
      setCurrentlyLabel(profile.currently_label ?? "");
      setCurrentlyText(profile.currently_text ?? "");
    }
  }, [profile]);

  // The gate wears the owner's saved theme, so it looks like the wall
  // it manages.
  useEffect(() => {
    if (!profile) return;
    const custom =
      savedTheme === CUSTOM_THEME_NAME
        ? (parseCustomTheme(profile.custom_theme) ?? DEFAULT_CUSTOM_THEME)
        : undefined;
    const overrides = parseThemeOverrides(profile.theme_overrides);
    setTheme(savedTheme, custom, overrides);
    // The document gets the theme directly too: the context state can
    // sit on a stale theme from an earlier visit, and the gate kept
    // loading dark while the saved theme said otherwise.
    applyThemeToDocument(savedTheme, custom, overrides);
  }, [profile, savedTheme, setTheme]);

  // First visit after the wall is born: prompt the owner to make it
  // theirs — a theme, a bio, a question of the day. Dismissed once
  // (any button), it never comes back on this browser.
  useEffect(() => {
    if (!profile) return;
    try {
      if (!localStorage.getItem("fragments-welcome-seen")) setWelcomeOpen(true);
    } catch {
      setWelcomeOpen(true);
    }
  }, [profile]);

  function dismissWelcome() {
    try {
      localStorage.setItem("fragments-welcome-seen", "1");
    } catch {
      /* storage is a convenience, never a blocker */
    }
    setWelcomeOpen(false);
  }

  const profileId = profile?.id;
  const { data: entries = [], refetch } = useQuery({
    queryKey: ["entries", profileId],
    queryFn: () => fetchEntries(profileId!),
    enabled: !!profileId,
  });
  const { data: sealed = [], refetch: refetchSealed } = useQuery({
    queryKey: ["sealed", profileId],
    queryFn: () => fetchOwnerSealedEntries(profileId!),
    enabled: !!profileId,
  });
  const { data: sealedReadyServer = null, refetch: refetchSealedReady } = useQuery({
    queryKey: ["sealed-ready", profileId],
    queryFn: () => fetchOwnerSealedReadyEntries(profileId!),
    enabled: !!profileId,
  });
  const [openedSealedIds, setOpenedSealedIds] = useState<string[]>([]);
  const [justOpenedSealedIds, setJustOpenedSealedIds] = useState<string[]>([]);
  const [justOpenedLetterIds, setJustOpenedLetterIds] = useState<string[]>([]);
  useEffect(() => {
    setOpenedSealedIds(profileId ? readOpenedSealedIds(profileId) : []);
    setJustOpenedSealedIds([]);
  }, [profileId]);
  const { data: questions = [], refetch: refetchQuestions } = useQuery({
    queryKey: ["questions", profileId],
    queryFn: () => fetchQuestions(profileId!),
    enabled: !!profileId,
  });
  const { data: polls = [], refetch: refetchPolls } = useQuery({
    queryKey: ["polls", profileId],
    queryFn: () => fetchPolls(profileId!).catch(() => [] as Poll[]),
    enabled: !!profileId,
  });
  const { data: quizzes = [], refetch: refetchQuizzes } = useQuery({
    queryKey: ["quizzes", profileId],
    queryFn: () => fetchQuizzes(profileId!).catch(() => [] as Quiz[]),
    enabled: !!profileId,
  });
  // The live quiz and its attempts. These sit up here with the
  // other queries — never after the loading early-returns below,
  // or the hook count changes once the profile loads and React
  // throws error #310.
  const activeQuiz = quizzes.find((q) => !q.closed) ?? null;
  const { data: quizAttempts = [], refetch: refetchQuizAttempts } = useQuery({
    queryKey: ["quiz-attempts", activeQuiz?.id ?? "none"],
    queryFn: () => fetchAttempts(activeQuiz!.id).catch(() => [] as QuizAttempt[]),
    enabled: !!activeQuiz,
  });
  // The live quiz's questions, for picking the killer question.
  // Same rule as above: this query lives up here with the others,
  // never after the early returns.
  const { data: activeQuizQuestions = [] } = useQuery({
    queryKey: ["quiz-questions", activeQuiz?.id ?? "none"],
    queryFn: () => fetchQuizQuestions(activeQuiz!.id).catch(() => [] as QuizQuestion[]),
    enabled: !!activeQuiz,
  });
  const quizLeaderboard = buildLeaderboard(
    quizAttempts,
    activeQuiz?.killer_question_id ?? null,
  );
  const { data: capsules = [], refetch: refetchCapsules } = useQuery({
    queryKey: ["capsules", profileId],
    queryFn: () => fetchCapsules(profileId!).catch(() => [] as Capsule[]),
    enabled: !!profileId,
  });
  const { data: letters = [], refetch: refetchLetters } = useQuery({
    queryKey: ["letters", profileId],
    queryFn: () => fetchLetters(profileId!).catch(() => [] as Letter[]),
    enabled: !!profileId,
  });
  const { data: collections = [], refetch: refetchCollections } = useQuery({
    queryKey: ["collections", profileId],
    queryFn: () => fetchCollections(profileId!).catch(() => [] as Collection[]),
    enabled: !!profileId,
  });
  const entryIds = entries.map((e) => e.id);
  const { data: reactionsMap = new Map<string, ReactionCounts>(), refetch: refetchReactions } = useQuery({
    queryKey: ["reactions", profileId, entryIds.join(",")],
    queryFn: () => fetchReactions(entryIds, getVisitorId()).catch(() => new Map()),
    enabled: !!profileId && entryIds.length > 0,
  });
  const { data: repliesMap = new Map<string, string>(), refetch: refetchReplies } = useQuery({
    queryKey: ["replies", profileId, entryIds.join(",")],
    queryFn: () => fetchReplies(entryIds).catch(() => new Map()),
    enabled: !!profileId && entryIds.length > 0,
  });
  const { data: repliedFragments = [], refetch: refetchRepliedFragments } = useQuery({
    queryKey: ["replied-fragments", profileId],
    queryFn: () => fetchRepliedFragments(profileId!).catch(() => []),
    enabled: !!profileId,
  });
  const { data: allCollectionItems = new Map<string, string[]>(), refetch: refetchAllCollectionItems } = useQuery({
    queryKey: ["all-collection-items", profileId],
    queryFn: () => fetchAllCollectionItems(profileId!).catch(() => new Map()),
    enabled: !!profileId,
  });

  function collectionsContaining(entryId: string): string[] {
    const out: string[] = [];
    for (const [collectionId, ids] of allCollectionItems) {
      if (ids.includes(entryId)) out.push(collectionId);
    }
    return out;
  }

  async function refreshAll() {
    await Promise.allSettled([
      queryClient.invalidateQueries({ queryKey: ["capsules", profileId] }),
      queryClient.invalidateQueries({ queryKey: ["polls", profileId] }),
      queryClient.invalidateQueries({ queryKey: ["quizzes", profileId] }),
      queryClient.invalidateQueries({ queryKey: ["letters", profileId] }),
    ]);
    await refreshProfile(session);
    await Promise.allSettled([
      refetch(), refetchQuestions(), refetchPolls(), refetchQuizzes(),
      refetchCapsules(), refetchLetters(), refetchCollections(),
      refetchReactions(), refetchReplies(),
    ]);
  }

  useEffect(() => {
    if (!profileId) return;
    const unsubEntries = subscribeToEntries(() => refetch(), profileId);
    const unsubQuestions = subscribeToQuestions(() => refetchQuestions(), profileId);
    return () => {
      unsubEntries();
      unsubQuestions();
    };
  }, [profileId, refetch, refetchQuestions]);

  // The unread badge: fragments (sealed ones included) and
  // questions that arrived after the owner last opened the inbox.
  // A first visit on this browser sets the baseline to now instead
  // of badging the whole history as new.
  useEffect(() => {
    if (!profileId) return;
    const key = `fragments-gate-last-seen:${profileId}`;
    try {
      const raw = localStorage.getItem(key);
      const parsed = raw ? Number(raw) : NaN;
      if (Number.isFinite(parsed) && parsed > 0) {
        setLastSeenAt(parsed);
      } else {
        const now = Date.now();
        localStorage.setItem(key, String(now));
        setLastSeenAt(now);
      }
    } catch {
      setLastSeenAt(Date.now());
    }
  }, [profileId]);

  const newFragments =
    lastSeenAt === null
      ? 0
      : [...entries, ...sealed].filter(
          (e) => new Date(e.created_at).getTime() > lastSeenAt,
        ).length;
  const newQuestions =
    lastSeenAt === null
      ? 0
      : questions.filter(
          (q) => new Date(q.created_at).getTime() > lastSeenAt,
        ).length;
  const unreadCount = newFragments + newQuestions;

  // Opening the inbox clears the badge: the counts as they stood
  // are kept for the inbox tab labels, then last-seen moves to
  // now. While the inbox stays open, the 30 second refetch keeps
  // last-seen moving with it, so the badge never reappears under
  // the owner's eyes.
  useEffect(() => {
    if (tab === "inbox" && prevTabRef.current !== "inbox") {
      setInboxNew({ fragments: newFragments, questions: newQuestions });
    }
    prevTabRef.current = tab;
    if (tab !== "inbox" || !profileId) return;
    const now = Date.now();
    try {
      localStorage.setItem(`fragments-gate-last-seen:${profileId}`, String(now));
    } catch {
      /* storage is a convenience, never a blocker */
    }
    if (lastSeenAt === null || now - lastSeenAt > 5000) setLastSeenAt(now);
    // newFragments/newQuestions/lastSeenAt are read, not watched:
    // watching them would rerun this on every badge change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, profileId, entries, sealed, questions]);

  // Keep the place current, and put the scroll back where
  // it was. Saving is debounced; restoring retries as the
  // lists load and the page grows tall enough to hold the
  // saved place, but never once the owner has scrolled
  // themselves on this tab.
  useEffect(() => {
    try {
      sessionStorage.setItem(
        GATE_PLACE_KEY,
        JSON.stringify({ tab, inboxTab, scroll: gateScrollRef.current }),
      );
    } catch {
      /* storage is a convenience, never a blocker */
    }
  }, [tab, inboxTab]);

  useEffect(() => {
    if (tab === "platform" && profile && !profile.is_platform_admin) {
      setTab("home");
    }
  }, [tab, profile]);

  const placeKey = `${tab}:${inboxTab}`;
  useLayoutEffect(() => {
    const main = mainRef.current;
    if (!main || !profile) return;
    const saved = gateScrollRef.current[tab] ?? 0;
    if (saved <= 0) {
      if (main.scrollTop !== 0 && userScrolledForRef.current !== placeKey) {
        restoringScrollRef.current = true;
        main.scrollTop = 0;
        requestAnimationFrame(() => {
          restoringScrollRef.current = false;
        });
      }
      return;
    }
    if (userScrolledForRef.current === placeKey) return;
    if (Math.abs(main.scrollTop - saved) > 4) {
      restoringScrollRef.current = true;
      main.scrollTop = saved;
      requestAnimationFrame(() => {
        restoringScrollRef.current = false;
      });
    }
  }, [
    placeKey,
    tab,
    profile,
    entries.length,
    sealed.length,
    questions.length,
    collections.length,
  ]);

  function rememberGateScroll() {
    const main = mainRef.current;
    if (!main) return;
    gateScrollRef.current[tab] = main.scrollTop;
    if (!restoringScrollRef.current) {
      userScrolledForRef.current = placeKey;
    }
    if (scrollSaveTimer.current) clearTimeout(scrollSaveTimer.current);
    scrollSaveTimer.current = setTimeout(() => {
      try {
        sessionStorage.setItem(
          GATE_PLACE_KEY,
          JSON.stringify({ tab, inboxTab, scroll: gateScrollRef.current }),
        );
      } catch {
        /* storage is a convenience, never a blocker */
      }
    }, 150);
  }

  // A wall already on screen stays on screen through any
  // re-check; the loading and error screens are only for a
  // gate that has not opened yet.
  if ((loading || !initialised) && !profile) {
    return (
      <div
        role="status"
        aria-busy="true"
        className="flex h-[100dvh] max-h-[100dvh] touch-pan-y items-center justify-center overflow-y-auto overscroll-contain bg-background py-6 text-foreground"
      >
        <p className="flex items-center gap-2 text-muted-foreground">
          <span aria-hidden className="h-2 w-2 animate-pulse rounded-full bg-primary" />
          Opening your wall manager…
        </p>
      </div>
    );
  }
  if (loadError && profileStatus !== "found" && !profile) {
    return (
      <div className="flex h-[100dvh] max-h-[100dvh] touch-pan-y items-center justify-center overflow-y-auto overscroll-contain bg-background px-6 py-6 text-foreground">
        <div className="max-w-sm text-center">
          <p className="text-lg font-semibold">Your wall manager did not open</p>
          <p className="mt-2 text-sm text-muted-foreground">
            The sign-in check stalled. Your wall is safe. Try again, or sign in fresh.
          </p>
          <div className="mt-5 flex justify-center gap-3">
            <Button type="button" onClick={retry} className="rounded-full">
              Try again
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => navigate({ to: "/login" })}
              className="rounded-full"
            >
              Sign in
            </Button>
          </div>
        </div>
      </div>
    );
  }
  if (!user) return null;
  // The claim form shows only on a confirmed "this account
  // has no wall yet". Unknown, still loading, an error, or a
  // status earned by a different account all keep it shut;
  // reading any of those as "no wall" is what asked people
  // who already picked a name to pick one again.
  if (profileStatus === "none" && profileUserId === user.id && !profile) {
    return (
      <ClaimWallForm
        userId={user.id}
        email={visibleEmail(user.email)}
        googleName={
          (user.user_metadata?.full_name as string | undefined) ??
          (user.user_metadata?.name as string | undefined) ??
          null
        }
        onClaimed={() => refreshProfile(session)}
        onSignOut={signOut}
      />
    );
  }
  if (!profile) {
    return (
      <div
        role="status"
        aria-busy="true"
        className="flex h-[100dvh] max-h-[100dvh] touch-pan-y items-center justify-center overflow-y-auto overscroll-contain bg-background py-6 text-foreground"
      >
        <p className="flex items-center gap-2 text-muted-foreground">
          <span aria-hidden className="h-2 w-2 animate-pulse rounded-full bg-primary" />
          Opening your wall manager…
        </p>
      </div>
    );
  }

  const wallUrl = wallShareUrl(profile.username);
  const ownerName = profile.display_name.trim() || profile.username;
  // Username-only accounts have a hidden internal address that
  // receives no mail, so anything emailed is off for them until
  // they add a real address in the Account section below.
  const hasRealEmail = Boolean(visibleEmail(user?.email));
  // One share button everywhere: the phone's share sheet when
  // there is one, a copy when there is not. The label and icon
  // say which of the two the tap will do.
  const ShareIcon = canNativeShare() ? Share2 : Copy;
  const shareButtonLabel = canNativeShare() ? "Share my link" : "Copy link";
  const socialSaved: Record<string, string> = {};
  for (const l of parseSocialLinks(profile.social_links)) socialSaved[l.platform] = l.url;
  // The five people reach for first stay open. Everything else
  // waits behind More, so Find me elsewhere does not become a
  // long form before the rest of Profile.
  const commonSocialPlatforms = ["x", "instagram", "tiktok", "github", "youtube"] as const;
  const commonSocials = commonSocialPlatforms.flatMap((platform) =>
    SOCIAL_PLATFORMS.filter((p) => p.platform === platform),
  );
  const moreSocials = SOCIAL_PLATFORMS.filter(
    (p) => !commonSocialPlatforms.includes(p.platform as (typeof commonSocialPlatforms)[number]),
  );
  const filledMoreSocials = moreSocials.filter((p) => socialDraft[p.platform]?.trim()).length;
  const socialField = (p: (typeof SOCIAL_PLATFORMS)[number]) => (
    <div key={p.platform} className="flex items-center gap-3">
      <Label htmlFor={`social-${p.platform}`} className="w-20 shrink-0 text-sm">
        {p.label}
      </Label>
      <Input
        id={`social-${p.platform}`}
        value={socialDraft[p.platform] ?? ""}
        onChange={(e) => setSocialDraft({ ...socialDraft, [p.platform]: e.target.value })}
        placeholder={p.placeholder}
        className="bg-background/70"
      />
    </div>
  );
  const draftEntries = (draft: Record<string, string>) =>
    JSON.stringify(
      Object.entries(draft)
        .filter(([, v]) => v.trim())
        .sort(([a], [b]) => a.localeCompare(b)),
    );
  const settingsDirty =
    displayName !== profile.display_name ||
    bio !== (profile.bio ?? "") ||
    draftEntries(socialDraft) !== draftEntries(socialSaved) ||
    (["poll", "quiz", "guestbook", "qa", "social", "sealed"] as const).some(
      (key) => showSection(sections, key) !== showSection(profile.sections ?? {}, key),
    ) ||
    qotd !== (profile.qotd ?? "") ||
    customPrompt !== (profile.custom_prompt ?? "") ||
    wallOpen !== profile.wall_open ||
    (hasRealEmail && emailNotifications !== (profile.email_notifications ?? true));
  const extrasDirty =
    currentlyLabel !== (profile.currently_label ?? "") ||
    currentlyText !== (profile.currently_text ?? "");
  const unanswered = questions.filter(
    (q) => !q.answer?.trim() && !q.safety_flag && !q.owner_hidden,
  ).length;
  const activePoll = polls.find((p) => !p.closed && (!p.expires_at || new Date(p.expires_at) > new Date())) ?? null;

  async function saveSettings() {
    const links: SocialLink[] = [];
    for (const [platform, url] of Object.entries(socialDraft)) {
      if (!url.trim()) continue;
      const clean = validateSocialUrl(platform as SocialLink["platform"], url);
      if (!clean) {
        notify.error(`That ${platform} entry does not look right — type just your username, or a full link to ${platform}`);
        return;
      }
      links.push({ platform: platform as SocialLink["platform"], url: clean });
    }
    setSaving(true);
    try {
      await updateProfile(profile!.id, {
        display_name: displayName.trim() || profile!.username,
        bio: bio.trim() || null,
        social_links: links,
        sections,
        qotd: qotd.trim() || null,
        wall_open: wallOpen,
        // No real address, no emailed notifications, whatever
        // an older saved value says.
        email_notifications: hasRealEmail ? emailNotifications : false,
        custom_prompt: customPrompt.trim() || null,
        currently_label: currentlyLabel.trim() || null,
        currently_text: currentlyText.trim() || null,
      });
      notify.success("Saved");
      refreshProfile(session);
    } catch {
      notify.error("Could not save. Try again.");
    } finally {
      setSaving(false);
    }
  }

  async function shareLink() {
    try {
      const done = await shareOrCopyLink(wallUrl, `${ownerName} on Fragments`);
      if (done === "copied") notify.success("Your link is copied");
    } catch {
      notify.error("Copy failed, long-press the link instead");
    }
  }


  async function copyQuizLink() {
    try {
      await navigator.clipboard.writeText(quizShareUrl(profile!.username));
      notify.success("Quiz link copied");
    } catch {
      notify.error("Copy failed, long-press the link instead");
    }
  }

  async function toggleFeatured(entryId: string) {
    const current = profile!.featured_entry_ids ?? [];
    const removing = current.includes(entryId);
    if (!removing && current.length >= 5) {
      notify.error("You can feature up to 5 fragments. Unfeature one first.");
      return;
    }
    const next = removing
      ? current.filter((id) => id !== entryId)
      : [...current, entryId];
    try {
      await updateProfile(profile!.id, {
        featured_entry_ids: next,
        featured_entry_id: next[0] ?? null,
      });
      notify.success(
        removing
          ? "Featured fragment removed"
          : `Fragment featured on your wall (${next.length} of 5)`,
      );
      refreshProfile(session);
    } catch {
      notify.error("Could not change the featured fragment");
    }
  }

  // Approve-first saves the moment it is flipped, on its own,
  // so a wall that has not applied migration 010 yet only fails
  // this one switch instead of the whole settings save.
  async function toggleApproveMode(value: boolean) {
    setApproveMode(value);
    try {
      await updateProfile(profile!.id, { approve_mode: value });
      notify.success(
        value
          ? "Approve-first is on. New fragments wait here for your okay"
          : "Approve-first is off. New fragments go straight onto your wall",
      );
      refreshProfile(session);
    } catch {
      setApproveMode(!value);
      notify.error("That switch needs the database update first. Nothing changed");
    }
  }

  // Newsletter consent saves the moment it changes, with the
  // time it was given, so the record is exact. Turning it
  // off clears both.
  async function toggleNewsletterOptIn(value: boolean) {
    if (value && !visibleEmail(user?.email)) { notify.error("Add a real email above first. A username-only account has no address for the newsletter."); return; }
    setNewsletterOptIn(value);
    try {
      await updateProfile(profile!.id, {
        newsletter_opt_in: value,
        newsletter_opt_in_at: value ? new Date().toISOString() : null,
      });
      notify.success(
        value
          ? "You are on the list for Fragments updates"
          : "Newsletter emails are off",
      );
      refreshProfile(session);
    } catch {
      setNewsletterOptIn(!value);
      notify.error("That switch needs the database update first. Nothing changed");
    }
  }

  // Username-only accounts add a real email here. Our own
  // route emails the confirmation link, because Supabase's
  // email change can demand a tap from the hidden internal
  // address nobody can read. Only after the tap does the
  // address become the sign-in and recovery address.
  async function addRecoveryEmail() {
    const email = recoveryEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      notify.error("That email does not look right");
      return;
    }
    if (!session?.access_token) {
      notify.error("Sign in again, then add your email");
      return;
    }
    setSavingEmail(true);
    try {
      const res = await fetch("/api/recovery-email", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ email }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: unknown;
      } | null;
      if (!res.ok) {
        throw new Error(
          typeof data?.error === "string" && data.error
            ? data.error
            : "Could not add that email. Try again.",
        );
      }
      notify.success("If that email can be added, a confirmation link is on its way. Tap it and the email is yours");
      setRecoveryEmail("");
    } catch (err) {
      notify.error(err instanceof Error ? err.message : "Could not add that email");
    } finally {
      setSavingEmail(false);
    }
  }

  // Reactions switch saves at once, on its own, so a wall
  // that has not applied migration 016 yet only fails this
  // switch. Turning reactions off hides the buttons;
  // the reactions themselves stay stored.
  async function toggleReactionsEnabled(value: boolean) {
    setReactionsEnabled(value);
    try {
      await updateProfile(profile!.id, { reactions_enabled: value });
      notify.success(
        value
          ? "Reactions are on. Visitors can react to your fragments"
          : "Reactions are off. Buttons are hidden, nothing is deleted",
      );
      refreshProfile(session);
    } catch {
      setReactionsEnabled(!value);
      notify.error("That switch needs the database update first. Nothing changed");
    }
  }

  async function approvePending(entryId: string, isPrivate = false) {
    try {
      // Approving clears the wait and any safety hold. An
      // only-for-you fragment still stays hidden from the
      // wall until the owner taps Unhide; the database keeps
      // private rows hidden even though this settles approval
      // through the ordinary visibility update.
      await setEntryVisibility(entryId, true);
      notify.success(
        isPrivate
          ? "Approved. It stays hidden until you unhide it"
          : "Approved. It is on your wall now",
      );
      refetch();
      refetchSealed();
    } catch {
      notify.error("Could not approve that fragment");
    }
  }

  async function keepPendingHidden(entryId: string) {
    try {
      await dismissPendingEntry(entryId);
      notify.success("Kept hidden. It stays in your inbox, off your wall");
      refetch();
      refetchSealed();
    } catch {
      notify.error("Could not update that fragment");
    }
  }

  async function deleteFlaggedEntry(entryId: string) {
    try {
      await deleteEntry(entryId);
      notify.success("Deleted");
      refetch();
      refetchSealed();
    } catch {
      notify.error("Could not delete that fragment");
    }
  }

  async function blockFlaggedEntry(entryId: string) {
    try {
      const blocked = await blockEntrySender(entryId);
      notify.success(blocked ? "Sender blocked from this wall" : "Hidden. No sender fingerprint was available to block");
      refetch();
      refetchSealed();
    } catch {
      notify.error("Could not block that sender");
    }
  }

  async function approveFlaggedQuestion(questionId: string) {
    try {
      await approveSafetyQuestion(questionId);
      notify.success("Approved. It now waits for your answer");
      refetchQuestions();
    } catch {
      notify.error("Could not approve that question");
    }
  }

  async function hideFlaggedQuestion(questionId: string) {
    try {
      await hideSafetyQuestion(questionId);
      notify.success("Hidden");
      refetchQuestions();
    } catch {
      notify.error("Could not hide that question");
    }
  }

  async function deleteFlaggedQuestion(questionId: string) {
    try {
      await deleteQuestion(questionId);
      notify.success("Deleted");
      refetchQuestions();
    } catch {
      notify.error("Could not delete that question");
    }
  }

  async function blockFlaggedQuestion(questionId: string) {
    try {
      const blocked = await blockQuestionSender(questionId);
      notify.success(blocked ? "Sender blocked from this wall" : "Hidden. No sender fingerprint was available to block");
      refetchQuestions();
    } catch {
      notify.error("Could not block that sender");
    }
  }

  async function closeActivePoll() {
    if (!activePoll) return;
    try {
      await closePoll(activePoll.id);
      notify.success("Poll closed — the results stay on your wall");
      refetchPolls();
    } catch {
      notify.error("Could not close the poll");
    }
  }

  async function closeActiveQuiz() {
    if (!activeQuiz) return;
    try {
      await closeQuiz(activeQuiz.id);
      notify.success("Quiz closed — the scores stay in your dashboard");
      refetchQuizzes();
    } catch {
      notify.error("Could not close the quiz");
    }
  }

  async function toggleQuizLeaderboard(value: boolean) {
    if (!activeQuiz) return;
    try {
      await setLeaderboardPublic(activeQuiz.id, value);
      notify.success(
        value
          ? "Leaderboard is public — everyone can see who knows you best"
          : "Leaderboard is private — only you see the scores",
      );
      refetchQuizzes();
    } catch {
      notify.error("Could not change that");
    }
  }

  // Pick (or clear) the killer question: the tie-breaker when two
  // players share a best score reached in the same few tries.
  async function pickKillerQuestion(questionId: string | null) {
    if (!activeQuiz) return;
    try {
      await setKillerQuestion(activeQuiz.id, questionId);
      notify.success(
        questionId
          ? "Killer question set — it breaks ties on the board"
          : "Killer question cleared",
      );
      refetchQuizzes();
    } catch {
      notify.error("Could not change that");
    }
  }

  async function createCollectionSubmit() {
    try {
      await createCollection(profile!.id, newCollectionName);
      notify.success("Collection created");
      setNewCollectionName("");
      refetchCollections();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : "Could not create the collection");
    }
  }

  async function toggleCollectionMembership(collectionId: string, entryId: string, inIt: boolean) {
    try {
      if (inIt) await removeFromCollection(collectionId, entryId);
      else await addToCollection(collectionId, entryId);
      notify.success(inIt ? "Removed from the collection" : "Filed into the collection");
      refetchAllCollectionItems();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : "Could not change that");
    }
  }

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  type Moment = { date: Date; label: string; detail: string };
  const moments: Moment[] = [
    ...sealed.map((s) => ({
      date: new Date(s.reveal_date),
      label: "A sealed fragment",
      detail: `Opens ${new Date(s.reveal_date).toLocaleDateString(undefined, { month: "long", day: "numeric" })}`,
    })),
    ...capsules.map((c) => ({
      date: new Date(c.reveal_date),
      label: c.title,
      detail: `Capsule opens ${new Date(c.reveal_date).toLocaleDateString(undefined, { month: "long", day: "numeric" })}`,
    })),
    ...(activePoll && activePoll.expires_at
      ? [
          {
            date: new Date(activePoll.expires_at),
            label: "Your poll",
            detail: `Closes ${new Date(activePoll.expires_at).toLocaleDateString(undefined, { month: "long", day: "numeric" })}`,
          },
        ]
      : []),
    ...(letters.map((l) => ({
      date: new Date(l.deliver_date),
      label: "Dear Future Me",
      detail: `Opens in your wall manager ${new Date(l.deliver_date).toLocaleDateString(undefined, { month: "long", day: "numeric" })}`,
    }))),
  ]
    .filter((m) => m.date > new Date())
    .sort((a, b) => a.date.getTime() - b.date.getTime())
    .slice(0, 5);

  const pendingEntries = entries.filter((e) => e.pending_approval && !e.is_visible);
  const flaggedQuestions = questions.filter((q) => q.pending_approval && q.safety_flag);
  const pendingSealed = sealed.filter((e) => e.pending_approval && e.is_visible === false);
  const waitingCount = pendingEntries.length + pendingSealed.length + flaggedQuestions.length;
  const sealedReadyById = new Map<string, Entry>();
  for (const entry of [...entries, ...(sealedReadyServer ?? [])]) {
    if (isSealedReady(entry)) sealedReadyById.set(entry.id, entry);
  }
  const sealedReady = [...sealedReadyById.values()]
    .filter(
      (entry) =>
        justOpenedSealedIds.includes(entry.id) ||
        !openedSealedIds.includes(entry.id),
    )
    .sort(
      (a, b) =>
        new Date(a.reveal_date ?? 0).getTime() -
        new Date(b.reveal_date ?? 0).getTime(),
    );
  async function openSealedReady(entry: Entry) {
    setJustOpenedSealedIds((ids) =>
      ids.includes(entry.id) ? ids : [...ids, entry.id],
    );
    setOpenedSealedIds((ids) =>
      ids.includes(entry.id) ? ids : [...ids, entry.id],
    );
    await markSealedOpened(profileId!, entry.id);
    void refetchSealedReady();
  }

  const dueLetters = letters.filter(
    (letter) =>
      new Date(letter.deliver_date).getTime() <= Date.now() &&
      (!letter.opened || justOpenedLetterIds.includes(letter.id)),
  );
  async function openLetter(letter: Letter) {
    setJustOpenedLetterIds((ids) =>
      ids.includes(letter.id) ? ids : [...ids, letter.id],
    );
    try {
      await markLetterOpened(letter.id);
      void refetchLetters();
    } catch {
      /* the letter is open on screen; bookkeeping can retry */
    }
  }

  // The Memory Box holds kept pieces only: starred, or filed
  // into a collection. It is not a second copy of the inbox.
  // Private and sealed pieces get their own filters, labelled,
  // so only-for-you things are findable without mixing into
  // the kept list unnoticed. Pieces still waiting for approval
  // stay in their queue, not here.
  const isCollectionFilter = !["kept", "favourites", "private", "sealed"].includes(memoryFilter);
  const keptEntries = entries.filter(
    (e) =>
      !(e.pending_approval && !e.is_visible) &&
      (e.is_favorite || collectionsContaining(e.id).length > 0),
  );
  const privateEntries = entries.filter(
    (e) => e.is_private && !(e.pending_approval && !e.is_visible),
  );
  const memoryEntries = entries.filter((e) => {
    if (e.pending_approval && !e.is_visible) return false;
    const q = search.trim().toLowerCase();
    if (q && !e.message.toLowerCase().includes(q) && !(e.name ?? "").toLowerCase().includes(q)) return false;
    if (memoryFilter === "kept") return e.is_favorite || collectionsContaining(e.id).length > 0;
    if (memoryFilter === "favourites") return e.is_favorite;
    if (memoryFilter === "private") return e.is_private;
    if (memoryFilter === "sealed") return false;
    return collectionsContaining(e.id).includes(memoryFilter);
  });
  const memorySealed = sealed.filter((e) => {
    const q = search.trim().toLowerCase();
    return !q || (e.name ?? "").toLowerCase().includes(q);
  });

  return (
    <div className="gate-page flex h-[100dvh] max-h-[100dvh] flex-col overflow-hidden [overscroll-behavior:none]">
      <WallDecorations decorations={gateDecorations} />
      <div className="relative flex min-h-0 flex-1 flex-col">
      <nav className="mx-auto flex w-full max-w-6xl shrink-0 items-center justify-between gap-3 px-5 py-3 sm:px-6 sm:py-5">
        <Link to="/" className="font-serif text-xl tracking-tight">
          Fragments
        </Link>
        <div className="flex items-center gap-2">
          <Link
            to="/$username"
            params={{ username: profile.username }}
            className="rounded-full border border-border bg-card/40 px-4 py-2 text-sm font-medium backdrop-blur transition hover:bg-card/70"
          >
            View my wall
          </Link>
          {profile.is_platform_admin && (
            <button
              onClick={() => setTab("platform")}
              className="rounded-full border border-border bg-card/40 px-4 py-2 text-sm font-medium backdrop-blur transition hover:bg-card/70"
            >
              Platform
            </button>
          )}
          <button
            onClick={async () => {
              await signOut();
              navigate({ to: "/" });
            }}
            className="rounded-full border border-border bg-card/40 px-4 py-2 text-sm font-medium backdrop-blur transition hover:bg-card/70"
          >
            Sign out
          </button>
        </div>
      </nav>

      <main
        ref={mainRef}
        onScroll={rememberGateScroll}
        className="mx-auto min-h-0 w-full max-w-6xl flex-1 touch-pan-y overflow-y-auto px-5 pb-8 pt-2 [overscroll-behavior:contain] sm:px-6"
      >
        {tab === "home" && (
          <div className="space-y-8">
            <div>
              <h1 className="font-serif text-4xl sm:text-5xl">
                {greeting}. <span className="text-gradient">{ownerName}</span>
              </h1>
              <p className="mt-2 text-muted-foreground">Your wall manager. Your little corner is waiting.</p>
              {unanswered > 0 && (
                <button
                  onClick={() => {
                    setInboxTab("questions");
                    setTab("inbox");
                  }}
                  className="mt-3 mr-2 inline-flex items-center gap-2 rounded-full bg-primary px-4 py-1.5 text-sm font-semibold text-primary-foreground shadow-sm transition hover:opacity-90"
                >
                  {unanswered} {unanswered === 1 ? "question is" : "questions are"} live on your wall waiting for your answer
                  <span aria-hidden>→</span>
                </button>
              )}
              {unreadCount > 0 && (
                <button
                  onClick={() => setTab("inbox")}
                  className="mt-3 inline-flex items-center gap-2 rounded-full bg-[#e75480] px-4 py-1.5 text-sm font-semibold text-white shadow-sm transition hover:opacity-90"
                >
                  {unreadCount} new since your last visit
                  <span aria-hidden>→</span>
                </button>
              )}
            </div>

            {sealedReady.length > 0 && (
              <div>
                {sealedReady.map((entry) => (
                  <SealedReadyCard
                    key={entry.id}
                    entry={entry}
                    onOpen={(opened) => void openSealedReady(opened)}
                  />
                ))}
              </div>
            )}

            {dueLetters.map((letter) => {
              const opened =
                letter.opened || justOpenedLetterIds.includes(letter.id);
              return (
                <section
                  key={letter.id}
                  aria-label="Future Me letter ready to open"
                  className="glass rounded-4xl p-6 sm:p-8"
                >
                  <p className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-primary-foreground">
                    <Mail className="h-3.5 w-3.5" aria-hidden />
                    {opened ? "Opened" : "Ready to open"}
                  </p>
                  <h2 className="mt-3 font-serif text-2xl leading-tight">
                    {opened
                      ? "Dear Future Me"
                      : "Your Future Me letter is ready"}
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Sealed until{" "}
                    {new Date(letter.deliver_date).toLocaleDateString(undefined, {
                      year: "numeric",
                      month: "long",
                      day: "numeric",
                    })}{" "}
                    · private, only for you
                  </p>
                  {opened ? (
                    <p className="mt-4 whitespace-pre-wrap rounded-2xl bg-background/60 p-4 text-[16px] leading-relaxed">
                      {letter.letter}
                    </p>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void openLetter(letter)}
                      className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-primary px-6 text-[16px] font-bold text-primary-foreground transition hover:opacity-90 sm:w-auto"
                    >
                      <Mail className="h-5 w-5" aria-hidden />
                      Open Future Me letter
                    </button>
                  )}
                </section>
              );
            })}

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="glass rounded-3xl p-5 text-center">
                <p className="font-serif text-3xl">{entries.length}</p>
                <p className="mt-1 text-xs text-muted-foreground">Fragments received</p>
              </div>
              <div className="glass rounded-3xl p-5 text-center">
                <p className="font-serif text-3xl">{sealed.length}</p>
                <p className="mt-1 text-xs text-muted-foreground">Sealed messages</p>
              </div>
              <div className="glass rounded-3xl p-5 text-center">
                <p className="font-serif text-3xl">{unanswered}</p>
                <p className="mt-1 text-xs text-muted-foreground">Questions waiting</p>
              </div>
              <div className="glass rounded-3xl p-5 text-center">
                <p className="font-serif text-3xl">{capsules.length}</p>
                <p className="mt-1 text-xs text-muted-foreground">Time capsules</p>
              </div>
            </div>

            <div className="glass rounded-4xl p-6 sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-5">
                <div className="min-w-0 flex-1 basis-52">
                  <p className="text-sm font-medium">Your wall</p>
                  <p className="mt-1 break-all text-sm text-muted-foreground">{wallUrl}</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button onClick={shareLink} className="min-h-11 rounded-full">
                      <ShareIcon className="mr-2 h-4 w-4" /> {shareButtonLabel}
                    </Button>
                    <Link
                      to="/$username"
                      params={{ username: profile.username }}
                      className="inline-flex min-h-11 items-center rounded-full border border-border bg-card/40 px-5 py-2.5 text-sm font-medium backdrop-blur transition hover:bg-card/70"
                    >
                      Preview
                    </Link>
                  </div>
                  <p className="mt-4 max-w-xs text-xs leading-relaxed text-muted-foreground">
                    The code opens your wall when someone points a
                    phone camera at it. Screenshot it for your status,
                    or print it for a card.
                  </p>
                </div>
                <figure className="shrink-0 text-center">
                  <div className="rounded-3xl bg-white p-3 shadow-sm">
                    <Suspense fallback={<div className="h-28 w-28" aria-hidden />}>
                      <QRCode
                        value={wallUrl}
                        size={112}
                        role="img"
                        aria-label={`QR code for myfragment.link/${profile.username}`}
                      />
                    </Suspense>
                  </div>
                  <figcaption className="mt-2 text-xs text-muted-foreground">
                    myfragment.link/{profile.username}
                  </figcaption>
                </figure>
              </div>
            </div>

            {activePoll && (
              <div className="glass rounded-4xl p-6 sm:p-8">
                <div className="flex items-center gap-2">
                  <BarChart3 className="h-5 w-5 text-primary" aria-hidden />
                  <p className="text-sm font-medium">Your live poll</p>
                </div>
                <p className="mt-2 font-serif text-2xl leading-snug">{activePoll.question}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button variant="secondary" onClick={closeActivePoll} className="rounded-full">
                    Close the poll
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => setTab("inbox")}
                    className="rounded-full"
                  >
                    See it on your wall
                  </Button>
                </div>
              </div>
            )}

            {activeQuiz && (
              <div className="glass rounded-4xl p-6 sm:p-8">
                <div className="flex items-center gap-2">
                  <Gamepad2 className="h-5 w-5 text-primary" aria-hidden />
                  <p className="text-sm font-medium">Your live quiz</p>
                </div>
                <p className="mt-2 font-serif text-2xl leading-snug">{activeQuiz.title}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {quizAttempts.length}{" "}
                  {quizAttempts.length === 1 ? "play" : "plays"}
                  {quizLeaderboard.length > 0 &&
                    ` · best: ${quizLeaderboard[0].player_name} ${quizLeaderboard[0].score}/${quizLeaderboard[0].total}`}
                </p>
                <div className="mt-4 flex items-center justify-between gap-4 rounded-3xl border border-border bg-background/40 p-4">
                  <div>
                    <p className="text-sm font-medium">Leaderboard everyone can see</p>
                    <p className="text-xs text-muted-foreground">
                      Off means only you see the scores.
                    </p>
                  </div>
                  <Switch
                    checked={activeQuiz.leaderboard_public}
                    onCheckedChange={toggleQuizLeaderboard}
                    aria-label="Leaderboard everyone can see"
                  />
                </div>
                <div className="mt-4 space-y-2">
                  <Label htmlFor="killer-question">Killer question</Label>
                  <select
                    id="killer-question"
                    value={activeQuiz.killer_question_id ?? ""}
                    onChange={(e) => pickKillerQuestion(e.target.value || null)}
                    className="w-full rounded-xl border border-input bg-background/70 px-3 py-2 text-sm"
                  >
                    <option value="">None — ties fall back to first</option>
                    {activeQuizQuestions.map((q) => (
                      <option key={q.id} value={q.id}>
                        {q.question}
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-muted-foreground">
                    When two players have the same best score in the same
                    few tries, whoever got this one right ranks higher.
                  </p>
                </div>
                {quizAttempts.length > 0 && (
                  <div className="mt-4 max-h-64 space-y-2 overflow-y-auto">
                    <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
                      <Trophy className="h-3.5 w-3.5" aria-hidden />
                      Every score
                    </p>
                    {quizAttempts.map((a) => (
                      <div
                        key={a.id}
                        className="flex items-center justify-between gap-3 rounded-2xl bg-background/40 px-4 py-2 text-sm"
                      >
                        <span>{a.player_name}</span>
                        <span className="text-muted-foreground">
                          {a.score}/{a.total} ·{" "}
                          {new Date(a.created_at).toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric",
                          })}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button variant="secondary" onClick={closeActiveQuiz} className="rounded-full">
                    Close the quiz
                  </Button>
                  <Button variant="secondary" onClick={copyQuizLink} className="rounded-full">
                    <Copy className="mr-2 h-4 w-4" /> Copy quiz link
                  </Button>
                  <Button variant="ghost" asChild className="rounded-full">
                    <a href={wallUrl} target="_blank" rel="noreferrer">
                      See it on your wall
                    </a>
                  </Button>
                </div>
              </div>
            )}

            {letters.some(
              (letter) =>
                new Date(letter.deliver_date).getTime() > Date.now() ||
                (letter.opened && !justOpenedLetterIds.includes(letter.id)),
            ) && (
              <div className="glass rounded-4xl p-6 sm:p-8">
                <div className="flex items-center gap-2">
                  <Mail className="h-5 w-5 text-primary" aria-hidden />
                  <p className="text-sm font-medium">Dear Future Me</p>
                </div>
                <div className="mt-3 space-y-3">
                  {letters
                    .filter(
                      (letter) =>
                        new Date(letter.deliver_date).getTime() > Date.now() ||
                        (letter.opened &&
                          !justOpenedLetterIds.includes(letter.id)),
                    )
                    .map((l) => {
                    const due = new Date(l.deliver_date) <= new Date();
                    return (
                      <div key={l.id} className="rounded-3xl border border-border bg-background/40 p-4">
                        {due ? (
                          <>
                            <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{l.letter}</p>
                            <p className="mt-2 text-xs text-muted-foreground">
                              Opened here {new Date(l.deliver_date).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })} · kept private unless you share it
                            </p>
                          </>
                        ) : (
                          <p className="text-sm text-muted-foreground">
                            A letter, sealed until {new Date(l.deliver_date).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })}.
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-2xl">Your upcoming moments</h2>
              </div>
              {moments.length === 0 ? (
                <p className="mt-3 text-sm text-muted-foreground">
                  Nothing sealed for the future yet. Create a capsule or a
                  sealed fragment and it will wait here.
                </p>
              ) : (
                <div className="mt-4 space-y-3">
                  {moments.map((m, i) => (
                    <div key={i} className="glass flex items-center gap-4 rounded-3xl p-5">
                      <Hourglass className="h-5 w-5 shrink-0 text-primary" aria-hidden />
                      <div>
                        <p className="font-medium">{m.label}</p>
                        <p className="text-sm text-muted-foreground">{m.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === "inbox" && (
          <div className="space-y-8">
            <div className="flex justify-center">
              <div role="tablist" aria-label="Inbox sections" className="glass flex flex-wrap justify-center gap-1 rounded-4xl p-1">
                {(
                  [
                    [
                      "fragments",
                      `Fragments (${entries.length + sealed.length}${
                        waitingCount > 0 ? ` · ${waitingCount} waiting` : ""
                      }${inboxNew.fragments > 0 ? ` · ${inboxNew.fragments} new` : ""})`,
                    ],
                    [
                      "questions",
                      `Questions (${unanswered} waiting${
                        inboxNew.questions > 0 ? ` · ${inboxNew.questions} new` : ""
                      })`,
                    ],
                    ["memory", "Memory Box"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={inboxTab === key}
                    onClick={() => setInboxTab(key)}
                    className={`min-h-11 rounded-full px-4 py-2.5 text-sm font-medium transition ${
                      inboxTab === key ? "bg-primary text-primary-foreground" : "text-foreground/70"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {inboxTab === "fragments" && (
              <>
                {sealedReady.map((entry) => (
                  <SealedReadyCard
                    key={entry.id}
                    entry={entry}
                    onOpen={(opened) => void openSealedReady(opened)}
                  />
                ))}
                {pendingEntries.length > 0 && (
                  <div className="mx-auto max-w-3xl space-y-3">
                    <div>
                      <h2 className="font-serif text-2xl">Waiting for your approval</h2>
                      <p className="mt-1 text-sm text-muted-foreground">
                        These are hidden from your wall until you
                        approve them. Keeping one hidden leaves it
                        here in your inbox, off the wall.
                      </p>
                    </div>
                    {pendingEntries.map((entry) => (
                      <PendingRow
                        key={entry.id}
                        entry={entry}
                        onApprove={() => approvePending(entry.id, entry.is_private)}
                        onKeepHidden={() => keepPendingHidden(entry.id)}
                        onDelete={() => deleteFlaggedEntry(entry.id)}
                        onBlock={() => blockFlaggedEntry(entry.id)}
                      />
                    ))}
                  </div>
                )}
                {sealed.length > 0 && (
                  <div className="mx-auto max-w-3xl space-y-3">
                    {sealed.map((s) => (
                      <SealedRow
                        key={s.id}
                        entry={s}
                        onApprove={() => approvePending(s.id, s.is_private ?? false)}
                        onKeepHidden={() => keepPendingHidden(s.id)}
                      />
                    ))}
                  </div>
                )}
                {entries.length === 0 ? (
                  <div className="mx-auto max-w-md text-center">
                    <p className="font-serif text-2xl leading-snug">
                      Nothing here yet.
                    </p>
                    <p className="mt-2 text-sm text-muted-foreground">
                      Share your link and the fragments will come. This
                      inbox is where they land.
                    </p>
                    <div className="mt-5 flex flex-wrap justify-center gap-2">
                      <Button onClick={shareLink} className="min-h-11 rounded-full px-6">
                        <ShareIcon className="mr-2 h-4 w-4" /> {shareButtonLabel}
                      </Button>
                    </div>
                    <p className="mt-4 truncate text-xs text-muted-foreground">
                      myfragment.link/{profile.username}
                    </p>
                  </div>
                ) : (
                  <div className="columns-1 gap-5 sm:columns-2 lg:columns-3">
                    {entries
                      .filter((e) => !(e.pending_approval && !e.is_visible))
                      .map((entry, i) => (
                      <FragmentCard
                        key={entry.id}
                        entry={entry}
                        index={i}
                        isOwner
                        editMode
                        ownerName={ownerName}
                        reactions={reactionsMap.get(entry.id)}
                        reactionsEnabled={reactionsEnabled}
                        reply={repliesMap.get(entry.id) ?? null}
                        onReacted={() => {
                          refetchReactions();
                          refetchReplies();
                          refetchRepliedFragments();
                        }}
                        featured={(profile.featured_entry_ids ?? []).includes(entry.id)}
                        onFeature={() => toggleFeatured(entry.id)}
                        wallUsername={profile.username}
                        wallTheme={profile.theme}
                        customTheme={parseCustomTheme(profile.custom_theme)}
                        collections={collections}
                        inCollections={collectionsContaining(entry.id)}
                        onCollectionToggle={(collectionId, inIt) => toggleCollectionMembership(collectionId, entry.id, inIt)}
                      />
                    ))}
                  </div>
                )}
              </>
            )}

            {inboxTab === "questions" && (
              <>
              {flaggedQuestions.length > 0 && (
                <div className="mx-auto mb-8 max-w-3xl space-y-3">
                  <div>
                    <h2 className="font-serif text-2xl">Held for your approval</h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      These questions matched the safety hold. Nobody else can see them until you approve one.
                    </p>
                  </div>
                  {flaggedQuestions.map((question) => (
                    <FlaggedQuestionRow
                      key={question.id}
                      question={question}
                      onApprove={() => approveFlaggedQuestion(question.id)}
                      onHide={() => hideFlaggedQuestion(question.id)}
                      onDelete={() => deleteFlaggedQuestion(question.id)}
                      onBlock={() => blockFlaggedQuestion(question.id)}
                    />
                  ))}
                </div>
              )}
              <QASection
                questions={questions}
                repliedFragments={repliedFragments}
                isOwner
                ownerName={ownerName}
                editMode
                wallUsername={profile.username}
                wallTheme={profile.theme}
                customTheme={parseCustomTheme(profile.custom_theme)}
              />
              </>
            )}

            {inboxTab === "memory" && (
              <div className="space-y-6">
                <div className="mx-auto max-w-2xl text-center">
                  <h2 className="font-serif text-2xl">Memory Box</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Only kept pieces live here: fragments you starred
                    or filed into a collection. Only-for-you pieces
                    arrive hidden, and sealed pieces stay unreadable
                    until their day; both sit under their own
                    labelled filters.
                  </p>
                </div>
                <div className="mx-auto flex max-w-2xl flex-col gap-3 sm:flex-row">
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={memoryFilter === "sealed" ? "Search by sender…" : "Search your fragments…"}
                    className="bg-background/70"
                  />
                  <select
                    value={memoryFilter}
                    onChange={(e) => setMemoryFilter(e.target.value as typeof memoryFilter)}
                    aria-label="Filter your fragments"
                    className="rounded-full border border-border bg-background/70 px-4 py-2.5 text-sm"
                  >
                    <option value="kept">Kept fragments ({keptEntries.length})</option>
                    <option value="favourites">Favourites</option>
                    <option value="private">Only for you · hidden ({privateEntries.length})</option>
                    <option value="sealed">Sealed ({sealed.length})</option>
                    {collections.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="mx-auto flex max-w-2xl gap-2">
                  <Input
                    value={newCollectionName}
                    onChange={(e) => setNewCollectionName(e.target.value)}
                    placeholder="New collection name…"
                    maxLength={40}
                    className="bg-background/70"
                  />
                  <Button
                    onClick={createCollectionSubmit}
                    disabled={!newCollectionName.trim()}
                    className="shrink-0 rounded-full"
                  >
                    Create
                  </Button>
                </div>
                {collections.length > 0 && isCollectionFilter && (
                  <div className="text-center">
                    <Button
                      variant="ghost"
                      onClick={async () => {
                        try {
                          await deleteCollection(memoryFilter);
                          notify.success("Collection deleted");
                          setMemoryFilter("kept");
                          refetchCollections();
                        } catch {
                          notify.error("Could not delete the collection");
                        }
                      }}
                      className="rounded-full text-destructive"
                    >
                      Delete this collection
                    </Button>
                  </div>
                )}
                {memoryFilter === "sealed" ? (
                  memorySealed.length === 0 ? (
                    <p className="text-center text-muted-foreground">
                      {search.trim()
                        ? "No sealed fragment from anyone matching that search."
                        : "Nothing sealed right now. When someone seals a fragment for a future day, it waits here, unreadable until it opens."}
                    </p>
                  ) : (
                    <div className="mx-auto max-w-3xl space-y-3">
                      {memorySealed.map((entry) => (
                        <SealedRow
                          key={entry.id}
                          entry={entry}
                          onApprove={() => approvePending(entry.id, entry.is_private ?? false)}
                          onKeepHidden={() => keepPendingHidden(entry.id)}
                        />
                      ))}
                    </div>
                  )
                ) : memoryEntries.length === 0 ? (
                  <p className="text-center text-muted-foreground">
                    {search.trim()
                      ? "Nothing here matches that search."
                      : memoryFilter === "private"
                        ? "Nothing private yet. Fragments marked only for you wait here, labelled, and stay hidden from your wall unless you unhide them."
                        : "Nothing kept here yet. Keep a fragment with the star, or file one into a collection, and it will wait here."}
                  </p>
                ) : (
                  <div className="columns-1 gap-5 sm:columns-2 lg:columns-3">
                    {memoryEntries.map((entry, i) => (
                      <FragmentCard
                        key={entry.id}
                        entry={entry}
                        index={i}
                        isOwner
                        editMode
                        ownerName={ownerName}
                        reactions={reactionsMap.get(entry.id)}
                        reactionsEnabled={reactionsEnabled}
                        reply={repliesMap.get(entry.id) ?? null}
                        onReacted={() => {
                          refetchReactions();
                          refetchReplies();
                          refetchRepliedFragments();
                        }}
                        featured={(profile.featured_entry_ids ?? []).includes(entry.id)}
                        onFeature={() => toggleFeatured(entry.id)}
                        wallUsername={profile.username}
                        wallTheme={profile.theme}
                        customTheme={parseCustomTheme(profile.custom_theme)}
                        collections={collections}
                        inCollections={collectionsContaining(entry.id)}
                        onCollectionToggle={(collectionId, inIt) => toggleCollectionMembership(collectionId, entry.id, inIt)}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {tab === "themes" && (
          <div className="mx-auto max-w-2xl">
            <h1 className="mb-2 text-center font-serif text-4xl">Look</h1>
            <p className="mb-8 text-center text-sm text-muted-foreground">
              Start with a layout. Pictures and fine-tuning are optional.
            </p>
            <Suspense fallback={null}>
              <ThemeEditorPanel profile={profile} onSaved={() => refreshProfile(session)} />
            </Suspense>
          </div>
        )}

        {tab === "profile" && (
          <div className="mx-auto max-w-2xl space-y-6">
            <nav
              aria-label="Profile sections"
              className="glass sticky top-2 z-20 flex gap-1 rounded-full p-1"
            >
              {(
                [
                  ["gate-profile", "Profile"],
                  ["gate-wall-settings", "Wall settings"],
                  ["gate-account", "Account"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() =>
                    document
                      .getElementById(id)
                      ?.scrollIntoView({ behavior: "smooth", block: "start" })
                  }
                  className="flex min-h-11 flex-1 items-center justify-center rounded-full px-2 text-center text-sm font-medium text-foreground/80 transition hover:bg-background/60 hover:text-foreground"
                >
                  {label}
                </button>
              ))}
            </nav>
            <section id="gate-profile" className="glass scroll-mt-20 space-y-6 rounded-4xl p-6 sm:p-8">
              <div>
                <h2 className="font-serif text-3xl">Profile</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  How your wall introduces you: your name, your words,
                  and where else to find you.
                </p>
              </div>
            <div className="space-y-2">
              <Label htmlFor="settings-name">Display name</Label>
              <Input
                id="settings-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="bg-background/70"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="settings-bio">Your introduction</Label>
              <Textarea
                id="settings-bio"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="A little space for thoughts, questions and things left unsaid…"
                rows={3}
                maxLength={200}
                className="bg-background/70"
              />
              <p className="text-xs text-muted-foreground">
                Shown under your wall's name, instead of the usual line.
              </p>
            </div>
            <div className="space-y-4 rounded-3xl border border-border bg-background/40 p-5">
              <div>
                <Label>Currently</Label>
                <p className="mt-1 text-xs text-muted-foreground">
                  One small line about what you are into right now.
                  It shows on your wall only when you fill it in.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-[1fr_2fr]">
                <div className="space-y-2">
                  <Label htmlFor="settings-currently-label">Label</Label>
                  <Input
                    id="settings-currently-label"
                    value={currentlyLabel}
                    onChange={(e) => setCurrentlyLabel(e.target.value)}
                    placeholder="listening to"
                    maxLength={30}
                    className="bg-background/70"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="settings-currently-text">The thing itself</Label>
                  <Input
                    id="settings-currently-text"
                    value={currentlyText}
                    onChange={(e) => setCurrentlyText(e.target.value)}
                    placeholder="the song, the book, the obsession"
                    maxLength={120}
                    className="bg-background/70"
                  />
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                Shown as one line on your wall, like "listening to" and
                the song. Words only, no player.
              </p>
            </div>
            <div className="space-y-3">
              <Label>Find me elsewhere</Label>
              <p className="text-xs text-muted-foreground">
                Just your username works for these. Anything that does
                not match is left out.
              </p>
              {commonSocials.map(socialField)}
              <button
                type="button"
                aria-expanded={showMoreSocials}
                aria-controls="more-social-platforms"
                onClick={() => setShowMoreSocials((open) => !open)}
                className="flex min-h-11 w-full items-center justify-between rounded-2xl border border-border bg-background/50 px-4 text-sm font-semibold text-foreground transition hover:bg-background/80"
              >
                <span>
                  More places
                  {filledMoreSocials > 0 ? ` · ${filledMoreSocials} added` : ""}
                </span>
                <ChevronDown
                  aria-hidden
                  className={`h-4 w-4 transition-transform ${showMoreSocials ? "rotate-180" : ""}`}
                />
              </button>
              {showMoreSocials && (
                <div id="more-social-platforms" className="space-y-3 pt-1">
                  <p className="text-xs text-muted-foreground">
                    Spotify and LinkedIn need your full profile link.
                    Your website takes a link or just your domain.
                  </p>
                  {moreSocials.map(socialField)}
                </div>
              )}
            </div>
            </section>
            <section id="gate-wall-settings" className="glass scroll-mt-20 space-y-6 rounded-4xl p-6 sm:p-8">
              <div>
                <h2 className="font-serif text-3xl">Wall settings</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  What visitors see on your wall, and what they can do
                  there.
                </p>
              </div>
            <div className="space-y-3">
              <Label>Wall sections</Label>
              <p className="text-xs text-muted-foreground">
                Choose which parts of your wall visitors see.
              </p>
              {(
                [
                  ["poll", "Poll"],
                  ["quiz", "Quiz"],
                  ["guestbook", "Guestbook"],
                  ["qa", "Question box"],
                  ["social", "Social links"],
                  ["sealed", "Sealed fragments"],
                ] as const
              ).map(([key, label]) => (
                <div key={key} className="flex items-center justify-between gap-4">
                  <Label htmlFor={`section-${key}`}>{label}</Label>
                  <Switch
                    id={`section-${key}`}
                    checked={showSection(sections, key)}
                    onCheckedChange={(v) => setSections({ ...sections, [key]: v })}
                  />
                </div>
              ))}
            </div>
            <div className="space-y-2">
              <Label htmlFor="settings-qotd">Question of the day</Label>
              <Input
                id="settings-qotd"
                value={qotd}
                onChange={(e) => setQotd(e.target.value)}
                placeholder="What's one thing that made today worth it?"
                maxLength={200}
                className="bg-background/70"
              />
              <p className="text-xs text-muted-foreground">
                An optional daily prompt on your wall, for visitors to answer
                as fragments. Leave it blank to hide it.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="settings-prompt">Your wall's prompt</Label>
              <Textarea
                id="settings-prompt"
                value={customPrompt}
                onChange={(e) => setCustomPrompt(e.target.value)}
                placeholder="Tell me something you've never told anyone…"
                rows={3}
                maxLength={140}
                className="bg-background/70"
              />
              <p className="text-xs text-muted-foreground">
                This shows above the fragment form instead of the usual line.
                Leave it blank to keep the usual line.
              </p>
            </div>
            <div className="flex items-center justify-between gap-4">
              <div>
                <Label htmlFor="wall-open">Wall open</Label>
                <p className="text-xs text-muted-foreground">
                  When closed, nobody can leave new fragments or questions.
                </p>
              </div>
              <Switch id="wall-open" checked={wallOpen} onCheckedChange={setWallOpen} />
            </div>
            <div className="flex items-center justify-between gap-4">
              <div>
                <Label htmlFor="approve-mode">Approve fragments first</Label>
                <p className="text-xs text-muted-foreground">
                  New fragments wait hidden in your inbox until you
                  approve them. Nothing goes on your wall until you
                  choose it. Saves right away.
                </p>
              </div>
              <Switch id="approve-mode" checked={approveMode} onCheckedChange={toggleApproveMode} />
            </div>
            <div className="flex items-center justify-between gap-4">
              <div>
                <Label htmlFor="reactions-enabled">Reactions</Label>
                <p className="text-xs text-muted-foreground">
                  Let visitors react to fragments with a heart, laugh
                  or warmth. Turn it off and the buttons
                  hide everywhere on your wall. Reactions already
                  given are kept and come back if you turn it on.
                  Saves right away.
                </p>
              </div>
              <Switch
                id="reactions-enabled"
                checked={reactionsEnabled}
                onCheckedChange={toggleReactionsEnabled}
              />
            </div>
            </section>
            <section id="gate-account" className="glass scroll-mt-20 space-y-6 rounded-4xl p-6 sm:p-8">
              <div>
                <h2 className="font-serif text-3xl">Account</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Your sign-in email, and the emails Fragments sends
                  you.
                </p>
              </div>
            <div>
              <Label htmlFor="recovery-email">Recovery email</Label>
              {visibleEmail(user?.email) ? (
                <p className="text-xs text-muted-foreground">
                  {visibleEmail(user?.email)} — use it to sign in or
                  reset your password.
                </p>
              ) : (
                <>
                  <p className="text-xs text-muted-foreground">
                    You signed up with a username only. Add an email
                    so you can reset your password if you forget it.
                    Without one, your password is the only key.
                  </p>
                  <div className="mt-2 flex gap-2">
                    <Input
                      id="recovery-email"
                      type="email"
                      value={recoveryEmail}
                      onChange={(e) => setRecoveryEmail(e.target.value)}
                      placeholder="you@email.com"
                      autoComplete="email"
                    />
                    <Button
                      type="button"
                      onClick={addRecoveryEmail}
                      disabled={savingEmail}
                      className="shrink-0 rounded-full"
                    >
                      {savingEmail ? "Sending…" : "Add email"}
                    </Button>
                  </div>
                </>
              )}
            </div>
            <div className="flex items-center justify-between gap-4">
              <div>
                <Label htmlFor="email-notifications">Fragment updates</Label>
                <p className="text-xs text-muted-foreground">
                  {hasRealEmail
                    ? `One email a day from hello@myfragment.link, only on days something lands: new fragments, questions and reactions, sent to ${visibleEmail(user?.email)}.`
                    : "Off until you add a real email above. A username-only account has no address these could go to."}
                </p>
              </div>
              <Switch
                id="email-notifications"
                checked={hasRealEmail && emailNotifications}
                disabled={!hasRealEmail}
                onCheckedChange={setEmailNotifications}
              />
            </div>
            <div className="flex items-center justify-between gap-4">
              <div>
                <Label htmlFor="newsletter-opt-in">
                  Fragments updates and newsletter
                </Label>
                <p className="text-xs text-muted-foreground">
                  {hasRealEmail ? `Email me Fragments updates and the newsletter at ${visibleEmail(user?.email)}. Only on if you chose it. Turn it off any time. Saves right away.` : "Add a real email above first. A username-only account has no address the newsletter could go to."}
                </p>
              </div>
              <Switch
                id="newsletter-opt-in"
                checked={hasRealEmail && newsletterOptIn}
                disabled={!hasRealEmail}
                onCheckedChange={toggleNewsletterOptIn}
              />
            </div>
            </section>
            <div className="glass sticky bottom-3 z-20 flex items-center gap-3 rounded-full py-2 pl-5 pr-2 shadow-lg">
              <p aria-live="polite" className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
                {settingsDirty || extrasDirty ? "Unsaved changes" : "All saved"}
              </p>
              <Button
                onClick={saveSettings}
                disabled={saving || !(settingsDirty || extrasDirty)}
                className="min-h-11 shrink-0 rounded-full px-6"
              >
                {saving ? "Saving…" : "Save"}
              </Button>
            </div>
            {/* Room to scroll the last fields clear of the save bar. */}
            <div aria-hidden className="h-24" />
          </div>
        )}

        {tab === "platform" && profile.is_platform_admin && <PlatformSection />}
      </main>

      <nav className="z-40 shrink-0 border-t border-border bg-background/85 backdrop-blur">
        <div className="mx-auto grid max-w-md grid-cols-5">
          {(
            [
              ["home", "Home", Home],
              ["inbox", "Inbox", Inbox],
              ["create", "Create", Plus],
              ["themes", "Themes", Palette],
              ["profile", "Profile", User],
            ] as const
          ).map(([key, label, Icon]) => {
            const active = tab === key || (key === "create" && createOpen);
            if (key === "create") {
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setCreateOpen(true)}
                  aria-label="Create something"
                  className="flex flex-col items-center gap-1 py-3 text-primary"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-[var(--shadow-glow)]">
                    <Icon className="h-5 w-5" aria-hidden />
                  </span>
                  <span className="text-[11px] font-medium">{label}</span>
                </button>
              );
            }
            return (
              <button
                key={key}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => setTab(key as "home" | "inbox" | "themes" | "profile")}
                aria-label={
                  key === "inbox" && unreadCount > 0
                    ? `Inbox, ${unreadCount} new`
                    : label
                }
                className={`flex flex-col items-center gap-1 py-3 text-[11px] font-medium transition ${
                  active ? "text-primary" : "text-muted-foreground"
                }`}
              >
                <span className="relative">
                  <Icon className="h-5 w-5" aria-hidden />
                  {key === "inbox" && unreadCount > 0 && (
                    <span
                      aria-hidden
                      className="absolute -right-3 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#e75480] px-1 text-[10px] font-bold leading-none text-white ring-2 ring-background"
                    >
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </span>
                  )}
                </span>
                {label}
              </button>
            );
          })}
        </div>
      </nav>

      {createOpen && (
          <CreateSheet
            open={createOpen}
        onOpenChange={setCreateOpen}
        profile={profile}
        onCreated={refreshAll}
        activePollQuestion={activePoll?.question ?? null}
            activeQuizTitle={activeQuiz?.title ?? null}
          />
      )}

      <Dialog
        open={welcomeOpen}
        onOpenChange={(v) => {
          if (!v) dismissWelcome();
        }}
      >
        <DialogContent className="max-h-[85dvh] overflow-y-auto rounded-[28px] border border-[#e8d9c8] bg-[#fffaf3] text-[#2b2135] shadow-[0_18px_45px_rgba(122,84,40,0.2)] sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif text-[26px] leading-tight">
              Your wall is live. Make it yours.
            </DialogTitle>
            <DialogDescription>
              Take a minute to make
              it yours: pick a theme you love, add a bio, set your
              question of the day. Then share your link, because that
              is the moment your wall comes alive.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-[22px] border-2 border-dashed border-[#e0cdb2] bg-white/70 p-4 text-center">
            <p className="text-[13px] font-bold uppercase tracking-wide text-[#8a7a72]">Your link</p>
            <p className="mt-1 truncate font-serif text-lg font-semibold">
              myfragment.link/{profile.username}
            </p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <Button onClick={shareLink} className="min-h-11 rounded-full px-6">
                <ShareIcon className="mr-2 h-4 w-4" /> {shareButtonLabel}
              </Button>
            </div>
            <p className="mt-3 text-xs font-semibold text-[#8a7a72]">
              Put it in your bio or on your status. Nobody needs an
              account to leave you a fragment.
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <Button
              onClick={() => {
                dismissWelcome();
                setTab("themes");
              }}
              className="w-full rounded-full"
            >
              Choose my theme
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                dismissWelcome();
                setTab("profile");
              }}
              className="w-full rounded-full"
            >
              Add my bio
            </Button>
            <Button
              variant="ghost"
              onClick={dismissWelcome}
              className="w-full rounded-full"
            >
              Maybe later
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      </div>
    </div>
  );
}
