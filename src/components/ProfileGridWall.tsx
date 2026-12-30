import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  Grid3x3,
  Heart,
  Lock,
  Menu,
  MessageCircleQuestionMark as MessageCircleQuestion,
  Plus,
  Sparkles,
  Star,
} from "lucide-react";
import { toast } from "sonner";
import { colorStyle, setEntryFavorite, type Entry, type SealedEntry } from "@/lib/entries";
import type { Question } from "@/lib/questions";
import type { Poll } from "@/lib/polls";
import type { Quiz } from "@/lib/quizzes";
import type { ReactionCounts } from "@/lib/reactions";
import { ReactionRow } from "@/components/FragmentCard";
import { SenderMark } from "@/components/SenderMark";
import type { SocialLink } from "@/lib/social";
import { SocialLinks } from "@/components/SocialLinks";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

// Profile Grid (30 Dec 2026): the dark profile-page theme
// Angelic approved from preview v5. Username on top, round
// picture, real counts, one favourites highlight, fragments
// as a three-across grid of tappable tiles. Every icon does
// a real Fragments job: plus leaves a fragment, sparkle is
// Serendipity, menu shares or reports (gate and edit for the
// owner), bottom nav is wall, leave, Q&A, create or gate.
// No platform logo, name or music pill anywhere.

export type ProfileGridTab = "grid" | "qa" | "sealed";

interface HeaderProps {
  displayName: string;
  username: string;
  isOwner: boolean;
  bio?: string | null;
  socialLinks?: SocialLink[];
  customPrompt?: string | null;
  currentlyLabel?: string | null;
  currentlyText?: string | null;
  avatarUrl?: string | null;
  stats: { fragments: number; qa: number; reactions: number };
  reactionsEnabled: boolean;
  favouritesOnly: boolean;
  onToggleFavourites: () => void;
  onBegin: () => void;
  onSerendipity?: () => void;
  onShare: () => void;
  onCopyLink: () => void;
  onReport: () => void;
  /** Previewing from the landing page: sending is off, so
      every Leave a fragment entry here is hidden. */
  previewMode?: boolean;
}

export function ProfileGridHeader({
  displayName,
  username,
  isOwner,
  bio,
  socialLinks,
  customPrompt,
  currentlyLabel,
  currentlyText,
  avatarUrl,
  stats,
  reactionsEnabled,
  favouritesOnly,
  onToggleFavourites,
  onBegin,
  onSerendipity,
  onShare,
  onCopyLink,
  onReport,
  previewMode = false,
}: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const name = displayName.trim() || username;
  const currently = currentlyText?.trim()
    ? `${currentlyLabel?.trim() || "currently"} ${currentlyText.trim()}`
    : null;
  const bubble = customPrompt?.trim()
    ? customPrompt.trim().length > 34
      ? `${customPrompt.trim().slice(0, 34)}…`
      : customPrompt.trim()
    : "leave me something…";

  return (
    <header className="pg-header relative shrink-0">
      <div className="mx-auto w-full max-w-[680px] px-4">
        <div className="flex items-center justify-between pt-3">
          <Link
            to="/"
            aria-label="Fragments home"
            className="inline-flex min-h-11 items-center text-[17px] font-semibold tracking-tight"
          >
            Fragments
          </Link>
          {isOwner && (
            <Link
              to="/gate"
              className="wall-gate-action inline-flex items-center rounded-full border border-border bg-card px-4 text-[13px] font-semibold"
            >
              Manage wall
            </Link>
          )}
        </div>

        <div className="relative flex items-center justify-between">
          {previewMode ? (
            <span aria-hidden className="h-11 w-11" />
          ) : (
            <button
              type="button"
              onClick={onBegin}
              aria-label="Leave a fragment"
              className="visitor-only preview-hide grid h-11 w-11 place-items-center"
            >
              <Plus className="h-7 w-7" aria-hidden />
            </button>
          )}
          <p className="absolute left-1/2 -translate-x-1/2 text-[22px] font-bold tracking-tight">
            {username}
          </p>
          <div className="flex items-center">
            {onSerendipity && (
              <button
                type="button"
                onClick={onSerendipity}
                aria-label="Surprise me"
                className="grid h-11 w-11 place-items-center"
              >
                <Sparkles className="h-6 w-6" aria-hidden />
              </button>
            )}
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen(!menuOpen)}
                aria-label="Wall menu"
                aria-expanded={menuOpen}
                className="grid h-11 w-11 place-items-center"
              >
                <Menu className="h-7 w-7" aria-hidden />
              </button>
              {menuOpen && (
                <div className="absolute right-0 top-12 z-40 w-52 overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground shadow-xl">
                  <button
                    type="button"
                    className="block min-h-11 w-full px-4 py-2.5 text-left text-sm hover:bg-secondary"
                    onClick={() => {
                      setMenuOpen(false);
                      onShare();
                    }}
                  >
                    Share profile
                  </button>
                  <button
                    type="button"
                    className="block min-h-11 w-full px-4 py-2.5 text-left text-sm hover:bg-secondary"
                    onClick={() => {
                      setMenuOpen(false);
                      onCopyLink();
                    }}
                  >
                    Copy link
                  </button>
                  {!isOwner && (
                    <button
                      type="button"
                      className="block min-h-11 w-full px-4 py-2.5 text-left text-sm text-destructive hover:bg-secondary"
                      onClick={() => {
                        setMenuOpen(false);
                        onReport();
                      }}
                    >
                      Report this wall
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="mt-1 flex items-start gap-5">
          <div className="relative shrink-0 pt-5">
            <span className="pg-note-bubble" aria-hidden>
              {bubble}
            </span>
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={`${name} profile picture`}
                className="h-[86px] w-[86px] rounded-full object-cover"
              />
            ) : (
              <span
                aria-hidden
                className="pg-avatar-fallback grid h-[86px] w-[86px] place-items-center rounded-full text-4xl font-bold text-white"
              >
                {name.charAt(0).toUpperCase()}
              </span>
            )}
          </div>
          <div className="min-w-0 flex-1 pt-6">
            <h1 className="truncate text-[17px] font-semibold">{name}</h1>
            <div
              className={`mt-3 grid ${reactionsEnabled ? "grid-cols-3" : "grid-cols-2"} gap-2`}
            >
              <div>
                <p className="text-[19px] font-bold leading-none">{stats.fragments}</p>
                <p className="mt-1 text-[15px]">fragments</p>
              </div>
              <div>
                <p className="text-[19px] font-bold leading-none">{stats.qa}</p>
                <p className="mt-1 text-[15px]">Q&amp;A</p>
              </div>
              {reactionsEnabled && (
                <div>
                  <p className="text-[19px] font-bold leading-none">{stats.reactions}</p>
                  <p className="mt-1 text-[15px]">reactions</p>
                </div>
              )}
            </div>
          </div>
        </div>

        <p className="mt-3 whitespace-pre-wrap text-[15px] leading-snug">
          {bio?.trim() || "Leave something behind, signed or anonymous."}
        </p>
        <p className="mt-0.5 text-[15px] text-muted-foreground">
          myfragment.link/{username}
        </p>

        {currently && (
          <p className="mt-3 inline-flex max-w-full items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-[13px]">
            <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span className="truncate">{currently}</span>
          </p>
        )}

        <SocialLinks links={socialLinks} align="left" />

        <div className={`mt-4 grid gap-2 ${previewMode && !isOwner ? "grid-cols-1" : "grid-cols-2"}`}>
          {isOwner ? (
            <Link
              to="/gate"
              className="inline-flex min-h-11 items-center justify-center rounded-[10px] bg-secondary px-4 text-[15px] font-semibold transition hover:opacity-90"
            >
              Manage wall
            </Link>
          ) : previewMode ? null : (
            <button
              type="button"
              onClick={onBegin}
              className="visitor-only preview-hide inline-flex min-h-11 items-center justify-center rounded-[10px] bg-primary px-4 text-[15px] font-semibold text-primary-foreground transition hover:opacity-90"
            >
              Leave a fragment
            </button>
          )}
          <button
            type="button"
            onClick={onShare}
            className="inline-flex min-h-11 items-center justify-center rounded-[10px] bg-secondary px-4 text-[15px] font-semibold transition hover:opacity-90"
          >
            Share profile
          </button>
        </div>

        <div className="mt-5 pb-4">
          <button
            type="button"
            onClick={onToggleFavourites}
            aria-pressed={favouritesOnly}
            className="flex flex-col items-center gap-1.5"
          >
            <span
              className={`pg-highlight grid h-[68px] w-[68px] place-items-center rounded-full ${
                favouritesOnly ? "pg-highlight-on" : ""
              }`}
            >
              <Heart className="h-7 w-7 fill-white text-white" aria-hidden />
            </span>
            <span className="text-[13px]">favourites</span>
          </button>
        </div>
      </div>
    </header>
  );
}

interface BodyProps {
  tab: ProfileGridTab;
  onTab: (tab: ProfileGridTab) => void;
  entries: Entry[];
  sealed: SealedEntry[];
  answeredQuestions: Question[];
  poll: Poll | null;
  quiz: Quiz | null;
  reactionsMap: Map<string, ReactionCounts>;
  repliesMap: Map<string, string>;
  reactionsEnabled: boolean;
  favouritesOnly: boolean;
  isOwner: boolean;
  ownerName: string;
  onReacted: () => void;
  onChanged: () => void;
  qaNode: ReactNode;
  pollNode: ReactNode;
  quizNode: ReactNode;
}

type OpenTile =
  | { kind: "entry"; entry: Entry }
  | { kind: "question"; question: Question }
  | { kind: "poll" }
  | { kind: "quiz" }
  | null;

export function ProfileGridBody({
  tab,
  onTab,
  entries,
  sealed,
  answeredQuestions,
  poll,
  quiz,
  reactionsMap,
  repliesMap,
  reactionsEnabled,
  favouritesOnly,
  isOwner,
  ownerName,
  onReacted,
  onChanged,
  qaNode,
  pollNode,
  quizNode,
}: BodyProps) {
  const [open, setOpen] = useState<OpenTile>(null);
  const shown = favouritesOnly ? entries.filter((e) => e.is_favorite) : entries;

  async function toggleFavorite(entry: Entry) {
    try {
      await setEntryFavorite(entry.id, !entry.is_favorite);
      toast.success(entry.is_favorite ? "Removed from favourites" : "Kept as a favourite");
      onChanged();
      setOpen(null);
    } catch {
      toast.error("Could not update fragment");
    }
  }

  const tabs: { key: ProfileGridTab; label: string; icon: ReactNode }[] = [
    { key: "grid", label: "fragments", icon: <Grid3x3 className="h-6 w-6" aria-hidden /> },
    {
      key: "qa",
      label: "Q&A",
      icon: <MessageCircleQuestion className="h-6 w-6" aria-hidden />,
    },
    { key: "sealed", label: "sealed", icon: <Lock className="h-6 w-6" aria-hidden /> },
  ];

  return (
    <div className="mx-auto w-full max-w-[680px]">
      <div role="tablist" aria-label="Wall sections" className="grid grid-cols-3 border-t border-border">
        {tabs.map(({ key, label, icon }) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => onTab(key)}
            className={`flex min-h-[52px] flex-col items-center justify-center gap-0.5 border-t-2 text-[13px] ${
              tab === key
                ? "-mt-px border-foreground text-foreground"
                : "border-transparent text-muted-foreground"
            }`}
          >
            {icon}
            {label}
          </button>
        ))}
      </div>

      {tab === "qa" ? (
        <div className="px-1 pt-4">{qaNode}</div>
      ) : tab === "sealed" ? (
        sealed.length === 0 ? (
          <p className="px-4 py-14 text-center text-[15px] text-muted-foreground">
            Nothing sealed yet. A sealed fragment opens itself on its day.
          </p>
        ) : (
          <div className="grid grid-cols-3 gap-[2px]">
            {sealed.map((entry) => (
              <div
                key={entry.id}
                className="pg-tile flex aspect-square flex-col items-center justify-center gap-2 bg-[#4a3f78] p-3 text-center text-white"
              >
                <Lock className="h-8 w-8" aria-hidden />
                <p className="text-[13px] font-medium leading-snug">
                  sealed · opens{" "}
                  {new Date(entry.reveal_date).toLocaleDateString(undefined, {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </p>
                <p className="text-[12px] opacity-80">
                  from {entry.name?.trim() ? entry.name : "anonymous"}
                </p>
              </div>
            ))}
          </div>
        )
      ) : shown.length === 0 && !poll && !quiz && answeredQuestions.length === 0 ? (
        <p className="px-4 py-14 text-center text-[15px] text-muted-foreground">
          {favouritesOnly
            ? "No favourites yet. The owner keeps fragments here with the Keep button."
            : "Nothing here yet. Every wall starts with one fragment."}
        </p>
      ) : (
        <div className="grid grid-cols-3 gap-[2px]">
          {poll && !favouritesOnly && (
            <button
              type="button"
              onClick={() => setOpen({ kind: "poll" })}
              className="pg-tile flex aspect-square flex-col bg-[#14967f] p-3 text-left text-white"
            >
              <span className="text-[11px] font-bold uppercase tracking-wide">poll</span>
              <span className="mt-1 line-clamp-5 text-[14px] font-medium leading-snug">
                {poll.question}
              </span>
              <span className="mt-auto text-[12px] opacity-90">tap to vote</span>
            </button>
          )}
          {shown.map((entry) => {
            const counts = reactionsMap.get(entry.id);
            const total = counts ? counts.heart + counts.laugh + counts.warm : 0;
            return (
              <button
                key={entry.id}
                type="button"
                data-fragment-id={entry.id}
                onClick={() => setOpen({ kind: "entry", entry })}
                data-fragment-color={entry.color}
                style={colorStyle(entry.color)}
                className="pg-tile flex aspect-square flex-col p-3 text-left"
              >
                <span className="line-clamp-6 text-[14px] leading-snug">{entry.message}</span>
                <span className="mt-auto flex items-end justify-between gap-1 pt-2 text-[12px]">
                  <span className="truncate">
                    — {entry.name?.trim() ? entry.name : "anonymous"}
                  </span>
                  {reactionsEnabled && total > 0 && (
                    <span className="inline-flex shrink-0 items-center gap-0.5">
                      <Heart className="h-3 w-3 fill-current" aria-hidden />
                      {total}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
          {quiz && !favouritesOnly && (
            <button
              type="button"
              onClick={() => setOpen({ kind: "quiz" })}
              className="pg-tile flex aspect-square flex-col bg-[#7fb069] p-3 text-left text-white"
            >
              <span className="text-[11px] font-bold uppercase tracking-wide">quiz</span>
              <span className="mt-1 line-clamp-5 text-[14px] font-medium leading-snug">
                {quiz.title}
              </span>
              <span className="mt-auto text-[12px] opacity-90">tap to play</span>
            </button>
          )}
          {!favouritesOnly &&
            answeredQuestions.map((question) => (
              <button
                key={question.id}
                type="button"
                onClick={() => setOpen({ kind: "question", question })}
                className="pg-tile flex aspect-square flex-col bg-[#e0a526] p-3 text-left text-white"
              >
                <span className="text-[11px] font-bold uppercase tracking-wide">Q&amp;A</span>
                <span className="mt-1 line-clamp-5 text-[14px] font-medium leading-snug">
                  {question.question}
                </span>
                <span className="mt-auto text-[12px] opacity-90">answered · tap to read</span>
              </button>
            ))}
        </div>
      )}

      <Dialog open={open !== null} onOpenChange={(value) => !value && setOpen(null)}>
        <DialogContent className="max-h-[88dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto border-border bg-card text-card-foreground">
          {open?.kind === "entry" && (
            <>
              <DialogHeader>
                <DialogTitle className="sr-only">
                  Fragment from {open.entry.name?.trim() ? open.entry.name : "Anonymous"}
                </DialogTitle>
                <DialogDescription className="sr-only">A fragment on this wall</DialogDescription>
              </DialogHeader>
              <p className="whitespace-pre-wrap break-words text-[17px] leading-relaxed">
                {open.entry.message}
              </p>
              <p className="flex items-center gap-2.5 text-sm italic text-muted-foreground">
                <SenderMark name={open.entry.name} />
                {open.entry.name?.trim() ? open.entry.name : "Anonymous"} ·{" "}
                {new Date(open.entry.created_at).toLocaleDateString(undefined, {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </p>
              {repliesMap.get(open.entry.id) && (
                <p className="border-t border-border pt-3 text-[15px] leading-relaxed">
                  <span className="font-medium">{ownerName} replied: </span>
                  {repliesMap.get(open.entry.id)}
                </p>
              )}
              {reactionsEnabled && (
                <ReactionRow
                  entryId={open.entry.id}
                  reactions={reactionsMap.get(open.entry.id)}
                  onReacted={onReacted}
                />
              )}
              {isOwner && (
                <button
                  type="button"
                  onClick={() => void toggleFavorite(open.entry)}
                  className="inline-flex min-h-11 items-center gap-1.5 self-start rounded-full bg-secondary px-4 text-sm font-medium"
                >
                  <Star className="h-4 w-4" aria-hidden />
                  {open.entry.is_favorite ? "Remove from favourites" : "Keep as favourite"}
                </button>
              )}
            </>
          )}
          {open?.kind === "question" && (
            <>
              <DialogHeader>
                <DialogTitle className="text-left text-lg">{open.question.question}</DialogTitle>
                <DialogDescription className="text-left">
                  Asked by{" "}
                  {open.question.is_anonymous || !open.question.name?.trim()
                    ? "Anonymous"
                    : open.question.name}
                </DialogDescription>
              </DialogHeader>
              <p className="whitespace-pre-wrap text-[16px] leading-relaxed">
                {open.question.answer}
              </p>
              <p className="text-sm text-muted-foreground">Answered by {ownerName}</p>
            </>
          )}
          {open?.kind === "poll" && (
            <>
              <DialogHeader>
                <DialogTitle className="sr-only">Poll</DialogTitle>
                <DialogDescription className="sr-only">Vote in this wall's poll</DialogDescription>
              </DialogHeader>
              {pollNode}
            </>
          )}
          {open?.kind === "quiz" && (
            <>
              <DialogHeader>
                <DialogTitle className="sr-only">Quiz</DialogTitle>
                <DialogDescription className="sr-only">Play this wall's quiz</DialogDescription>
              </DialogHeader>
              {quizNode}
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

interface NavProps {
  isOwner: boolean;
  myUsername: string | null;
  createTheme: string | null;
  /** Previewing: the leave item goes, the rest stays. */
  previewMode?: boolean;
  onWall: () => void;
  onBegin: () => void;
  onQa: () => void;
}

export function ProfileGridNav({ isOwner, myUsername, createTheme, previewMode = false, onWall, onBegin, onQa }: NavProps) {
  const item =
    "flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[12px] text-foreground";
  return (
    <nav
      aria-label="Wall"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background pb-[env(safe-area-inset-bottom,0px)]"
    >
      <div className={`mx-auto grid max-w-[680px] ${previewMode ? "grid-cols-3" : "grid-cols-4"}`}>
        <button type="button" onClick={onWall} className={item} aria-label="Wall">
          <Grid3x3 className="h-6 w-6" aria-hidden />
          wall
        </button>
        {!previewMode && (
          <button type="button" onClick={onBegin} className={`${item} preview-hide`} aria-label="Leave a fragment">
            <Plus className="h-7 w-7" aria-hidden />
            leave
          </button>
        )}
        <button type="button" onClick={onQa} className={item} aria-label="Q&A">
          <MessageCircleQuestion className="h-6 w-6" aria-hidden />
          Q&amp;A
        </button>
        {isOwner ? (
          <Link to="/gate" className={item} aria-label="Manage wall">
            <span className="pg-avatar-fallback grid h-7 w-7 place-items-center rounded-full text-[13px] font-bold text-white">
              {myUsername?.charAt(0).toUpperCase() ?? "G"}
            </span>
            manage
          </Link>
        ) : myUsername ? (
          <Link
            to="/$username"
            params={{ username: myUsername }}
            className={item}
            aria-label="My wall"
          >
            <span className="pg-avatar-fallback grid h-7 w-7 place-items-center rounded-full text-[13px] font-bold text-white">
              {myUsername.charAt(0).toUpperCase()}
            </span>
            my wall
          </Link>
        ) : (
          <Link
            to="/signup"
            search={createTheme ? { theme: createTheme } : undefined}
            className={`${item} visitor-only`}
            aria-label="Create your wall"
          >
            <span className="pg-avatar-fallback grid h-7 w-7 place-items-center rounded-full text-[13px] font-bold text-white">
              +
            </span>
            create
          </Link>
        )}
      </div>
    </nav>
  );
}
