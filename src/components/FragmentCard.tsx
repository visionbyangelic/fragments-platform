import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  type Entry,
  colorStyle,
  setEntryVisibility,
  unhidePrivateEntry,
  setEntryFavorite,
  deleteEntry,
  restorePendingEntry,
} from "@/lib/entries";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { SenderMark } from "@/components/SenderMark";
import { undoableDelete } from "@/lib/undoable-delete";
import { Eye, EyeOff, Trash2, Lock, Star, Pin, Reply, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { toast } from "sonner";
const SaveCardSheet = lazy(() =>
  import("@/components/SaveCardSheet").then((m) => ({ default: m.SaveCardSheet })),
);
import type { CustomTheme } from "@/lib/custom-theme";
import {
  REACTION_KINDS,
  toggleReaction,
  type ReactionCounts,
  type ReactionKind,
} from "@/lib/reactions";
import { deleteReply, saveReply } from "@/lib/replies";
import { getVisitorId } from "@/lib/visitor";
import type { Collection } from "@/lib/collections";
import { fragmentShareUrl } from "@/lib/share";

interface Props {
  entry: Entry;
  index: number;
  isOwner: boolean;
  editMode?: boolean;
  /** The wall owner's display name, for the reply line. */
  ownerName?: string;
  /** Reactions for this fragment, fetched by the parent for the whole list. */
  reactions?: ReactionCounts;
  /** Owner switch: false hides reaction buttons.
      Existing reactions stay stored and return when on. */
  reactionsEnabled?: boolean;
  /** The owner's public reply, if one was written. */
  reply?: string | null;
  /** After a reaction or reply changes, so the parent refetches. */
  onReacted?: () => void;
  /** Whether this fragment is the wall's featured one. */
  featured?: boolean;
  /** Owner only: pin or unpin this fragment as the featured one. */
  onFeature?: () => void;
  /** Owner only: the collections this fragment can be filed into. */
  collections?: Collection[];
  /** Ids of the collections this fragment is already in. */
  inCollections?: string[];
  /** Owner only: add or remove this fragment from a collection. */
  onCollectionToggle?: (collectionId: string, inIt: boolean) => void;
  /** The wall's username, for the share card's link. Without it the
      share button does not render. */
  wallUsername?: string;
  /** The wall's theme, so the share card wears the wall's colours. */
  wallTheme?: string;
  /** The wall's own colours when its theme is Custom. */
  customTheme?: CustomTheme | null;
  /** Just sent by the person looking at the wall: ring it
      briefly so their eye lands on it. Theme-neutral outline,
      defined once in styles.css, gone again in seconds. */
  highlighted?: boolean;
  /** Favorites reading view: same card and controls, sized
      for reading rather than managing the whole wall. */
  compact?: boolean;
}

/** When a fragment landed, in plain words: today, yesterday,
    a few days ago, then a short date. Small and theme-neutral,
    so it sits quietly on every card finish. */
function fragmentDate(createdAt: string): string {
  const then = new Date(createdAt);
  if (Number.isNaN(then.getTime())) return "";
  const startOfDay = (d: Date) =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOfDay(new Date()) - startOfDay(then)) / 86400000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  return then.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function ReactionRow({
  entryId,
  reactions,
  onReacted,
  className = "mt-3",
  compact = false,
}: {
  entryId: string;
  reactions: ReactionCounts | undefined;
  onReacted?: () => void;
  className?: string;
  compact?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const counts = reactions ?? { heart: 0, laugh: 0, warm: 0, mine: [] };

  async function react(kind: ReactionKind) {
    if (busy) return;
    setBusy(true);
    try {
      await toggleReaction(entryId, kind, getVisitorId());
      onReacted?.();
    } catch {
      toast.error("Could not react", { id: "fragment-card:Could not react" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`${className} flex flex-wrap gap-1.5`}>
      {REACTION_KINDS.map(({ kind, label, glyph }) => {
        const mine = counts.mine.includes(kind);
        return (
          <button
            key={kind}
            onClick={() => react(kind)}
            disabled={busy}
            aria-label={label}
            aria-pressed={mine}
            title={label}
            className={`reaction-pill relative inline-flex ${compact ? "min-h-8 min-w-9 px-2 py-1" : "min-h-9 min-w-11 px-3 py-1.5"} items-center justify-center rounded-full border backdrop-blur transition before:absolute before:-inset-y-2 before:inset-x-0 before:content-[''] ${
              mine
                ? "border-transparent bg-primary shadow-md ring-2 ring-primary/50"
                : "border-foreground/15 bg-background/70 hover:bg-background/90"
            }`}
          >
            <span aria-hidden className={`reaction-glyph leading-none ${compact ? "text-[16px]" : "text-[19px]"}`}>
              {glyph}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** A fragment as a shareable image, the same card maker the answered
    questions already have: live preview, pick a colour and a size,
    save a light JPEG. The image shows exactly what the wall shows —
    the words and the displayed name — and nothing else. */
function FragmentShareButton({
  entryId,
  message,
  author,
  color,
  wallUsername,
  ownerName,
  wallTheme,
  customTheme,
  reply,
}: {
  entryId: string;
  message: string;
  author: string;
  /** The owner's public reply, carried onto the saved image. */
  reply?: string | null;
  color?: string | null;
  wallUsername: string;
  ownerName: string;
  wallTheme: string;
  customTheme?: CustomTheme | null;
}) {
  const [open, setOpen] = useState(false);
  const input = {
    message,
    author,
    color,
    username: wallUsername,
    displayName: ownerName,
    theme: wallTheme,
    customTheme,
    reply: reply?.trim() || null,
  };
  return (
    <div className="flex">
      <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(true)} className="min-h-9 rounded-full px-2.5 text-xs opacity-80">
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
        previewAlt="Preview of your fragment card"
        renderPreview={async (theme, style) =>
          (await import("@/lib/share-card")).renderFragmentCardPreview(input, { theme, size: "compact", customTheme, style })
        }
        onAction={async (theme, action, style) =>
          (await import("@/lib/share-card")).shareFragmentCard(input, { theme, size: "compact", customTheme, action, style })
        }
        linkUrl={fragmentShareUrl(wallUsername, entryId)}
        linkTitle={`A fragment for ${ownerName}`}
        linkText={reply?.trim() ? `${ownerName} replied to this fragment. Leave ${ownerName} one too, signed or anonymous.` : `Leave ${ownerName} a fragment, signed or anonymous.`}
          />
        </Suspense>
      )}
    </div>
  );
}

export function FragmentCard({
  entry,
  index,
  isOwner,
  editMode,
  ownerName,
  reactions,
  reactionsEnabled = true,
  reply,
  onReacted,
  featured,
  onFeature,
  collections,
  inCollections,
  onCollectionToggle,
  wallUsername,
  wallTheme,
  customTheme,
  highlighted = false,
  compact = false,
}: Props) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmUnhide, setConfirmUnhide] = useState(false);
  const [unhideBusy, setUnhideBusy] = useState(false);
  // Gone from the screen while the undo toast runs. The row is
  // only hidden in the database until that toast closes.
  const [gone, setGone] = useState(false);
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyText, setReplyText] = useState(reply ?? "");
  const [replySaving, setReplySaving] = useState(false);
  const replyBoxRef = useRef<HTMLTextAreaElement>(null);

  // The reply editor starts at two lines and grows only as
  // the words need it, so a short reply never sits in a
  // giant empty box. It stops growing at a readable cap
  // and scrolls inside itself past that.
  useEffect(() => {
    const box = replyBoxRef.current;
    if (!box || !replyOpen) return;
    box.style.height = "auto";
    box.style.height = `${Math.min(box.scrollHeight, 168)}px`;
  }, [replyText, replyOpen]);

  function refreshEntries() {
    queryClient.invalidateQueries({ queryKey: ["entries"] });
    queryClient.invalidateQueries({ queryKey: ["sealed"] });
    queryClient.invalidateQueries({ queryKey: ["wall-counts"] });
    queryClient.invalidateQueries({ queryKey: ["favorites-strip"] });
    queryClient.invalidateQueries({ queryKey: ["favorites-all"] });
  }
  // Private fragments are stored hidden, but their label already
  // says so. Dimming is for fragments the owner hid from the wall.
  const hidden = !entry.is_visible && !entry.is_private;
  const displayName = entry.name?.trim() ? entry.name : "Anonymous";
  const waitingApproval = !!entry.pending_approval && !entry.is_visible;
  const sealedNotOpen =
    !!entry.reveal_date && new Date(entry.reveal_date).getTime() > Date.now();
  const unhideBlockedReason = entry.safety_flag
    ? "Approve this flagged fragment before you can unhide it."
    : waitingApproval
      ? "Approve this fragment before you can unhide it."
      : sealedNotOpen
        ? "This sealed fragment cannot be unhidden before it opens."
        : null;

  async function toggleVisibility() {
    try {
      await setEntryVisibility(entry.id, !entry.is_visible);
      toast.success(entry.is_visible ? "Fragment hidden" : "Fragment shown", { id: "fragment-card:visibility" });
      refreshEntries();
    } catch {
      toast.error("Could not update fragment", { id: "fragment-card:Could not update fragment" });
    }
  }

  async function toggleFavorite() {
    try {
      await setEntryFavorite(entry.id, !entry.is_favorite);
      toast.success(entry.is_favorite ? "Removed from Favorites" : "Kept in Favorites", { id: "fragment-card:favorite" });
      refreshEntries();
    } catch {
      toast.error("Could not update fragment", { id: "fragment-card:Could not update fragment" });
    }
  }

  async function unhidePrivate() {
    if (unhideBusy) return;
    setUnhideBusy(true);
    try {
      await unhidePrivateEntry(entry.id);
      setConfirmUnhide(false);
      toast.success("Fragment unhidden. It is on your wall now", {
        id: "fragment-card:unhide",
      });
      refreshEntries();
      onReacted?.();
    } catch (err) {
      const message = err instanceof Error ? err.message : "";
      toast.error(
        /approve|sealed|owner/i.test(message)
          ? message
          : "Could not unhide this fragment",
        { id: "fragment-card:unhide-error" },
      );
    } finally {
      setUnhideBusy(false);
    }
  }

  // Delete is confirmed first, then undoable for a few seconds:
  // the fragment hides straight away, and only when the undo
  // toast closes is the row deleted for good. Undo restores the
  // exact state, waiting-for-approval included.
  async function remove() {
    setDeleting(true);
    const wasVisible = entry.is_visible;
    const wasPending = !!entry.pending_approval && !entry.is_visible;
    setGone(true);
    const started = await undoableDelete({
      label: "Fragment deleted",
      hide: () => setEntryVisibility(entry.id, false),
      restore: async () => {
        if (wasPending) await restorePendingEntry(entry.id);
        else await setEntryVisibility(entry.id, wasVisible);
        setGone(false);
      },
      remove: () => deleteEntry(entry.id),
      onChanged: refreshEntries,
    });
    setDeleting(false);
    setConfirmDelete(false);
    if (!started) setGone(false);
  }

  async function submitReply() {
    setReplySaving(true);
    try {
      await saveReply(entry.id, replyText);
      toast.success("Your reply is public on the wall and in Q&A", { id: "fragment-card:Your reply is public on the wall" });
      setReplyOpen(false);
      onReacted?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save the reply");
    } finally {
      setReplySaving(false);
    }
  }

  async function removeReply() {
    setReplySaving(true);
    try {
      await deleteReply(entry.id);
      setReplyText("");
      setReplyOpen(false);
      onReacted?.();
    } catch {
      toast.error("Could not remove the reply", { id: "fragment-card:Could not remove the reply" });
    } finally {
      setReplySaving(false);
    }
  }

  if (gone) return null;

  return (
    <>
      <div
        id={!entry.is_private && entry.is_visible ? `fragment-${entry.id}` : undefined}
        data-fragment-id={entry.id}
        className={`${compact ? "mb-3" : "mb-3.5 sm:mb-4"} break-inside-avoid animate-float-up scroll-mt-24`}
        style={{ animationDelay: `${Math.min(index * 60, 600)}ms` }}
      >
        <div
          data-fragment-color={entry.color}
          style={colorStyle(entry.color)}
          className={`frag-card group relative w-full rounded-[var(--card-radius)] ${compact ? "p-4" : "p-3.5 sm:p-5"} text-left shadow-[var(--shadow-soft)] transition-all duration-300 ${compact ? "" : "hover:-translate-y-1"} hover:shadow-[var(--shadow-glow)] ${hidden ? "opacity-50" : ""} ${highlighted ? "fragment-just-sent" : ""}`}
        >
          <button onClick={() => setOpen(true)} className="block w-full text-left">
            {entry.is_private && isOwner && (
              <span className="mb-2 mr-2 inline-flex items-center gap-1 rounded-full bg-background/60 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide">
                <Lock className="h-3 w-3" aria-hidden /> Only for you · hidden
              </span>
            )}
            {entry.pending_approval && !entry.is_visible && isOwner && (
              <span className="mb-2 mr-2 inline-flex items-center gap-1 rounded-full bg-background/60 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide">
                Waiting for your approval
              </span>
            )}
            {compact ? (
              featured && (
                <Star className="mb-1.5 h-3.5 w-3.5 fill-current opacity-55" aria-label="Featured" />
              )
            ) : entry.is_favorite && !featured ? (
              <Star className="mb-2 h-4 w-4 fill-current opacity-60" aria-hidden />
            ) : featured ? (
              <span className="mb-2 inline-flex items-center gap-1 rounded-full bg-background/55 px-2.5 py-0.5 text-[11px] font-semibold">
                <Pin className="h-3 w-3" aria-hidden /> Featured
              </span>
            ) : null}
            <p className={`font-serif whitespace-pre-wrap break-words ${compact ? "text-[15px] leading-[1.5] line-clamp-[8]" : "text-base leading-[1.45] line-clamp-6 sm:text-[17px]"}`}>
              {entry.message}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <SenderMark name={entry.name} />
              <p className="min-w-0 text-[13px] italic opacity-70">
                {displayName}
                {fragmentDate(entry.created_at) && (
                  <span className="text-xs not-italic">
                    {" · "}
                    <time dateTime={entry.created_at}>
                      {fragmentDate(entry.created_at)}
                    </time>
                  </span>
                )}
              </p>
              {entry.message.length > 150 && (
                <span className="ml-auto shrink-0 whitespace-nowrap text-xs font-medium opacity-60 transition-opacity group-hover:opacity-100">
                  Read more
                </span>
              )}
            </div>
            {isOwner && entry.sender_username && !entry.sender_hidden && (
              <p className="mt-1 text-xs font-medium opacity-70">
                Signed in as @{entry.sender_username}
              </p>
            )}
          </button>

          {reply && (
            <div className="mt-2.5 border-t border-black/5 pt-2.5">
              <p className="text-sm leading-snug">
                <span className="font-medium">{ownerName ?? "The wall's owner"} replied: </span>
                {reply}
              </p>
            </div>
          )}

          {/* One compact row for everything a person can do
              with the card: reactions on the left, Share and
              the owner's Reply on the right. It wraps only
              when the card is too narrow to hold them. */}
          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5">
            {reactionsEnabled && !entry.is_private && entry.is_visible && (
              <ReactionRow entryId={entry.id} reactions={reactions} onReacted={onReacted} className="" compact={compact} />
            )}

            {/* Shareable as an image, public fragments only. A
                private or hidden fragment never gets the
                button, so nothing hidden can leak out as a
                picture. */}
            {wallUsername && !entry.is_private && entry.is_visible && (
              <div className="ml-auto">
                <FragmentShareButton
                  entryId={entry.id}
                  message={entry.message}
                  author={displayName}
                  color={entry.color}
                  wallUsername={wallUsername}
                  ownerName={ownerName ?? wallUsername}
                  wallTheme={wallTheme ?? "moonlight"}
                  customTheme={customTheme}
                  reply={reply}
                />
              </div>
            )}

            {/* Owner reply, surfaced: the owner sees Reply on
                their own wall without hunting through edit
                mode. Visitors never see this control. Private
                fragments get no public reply. The tap area
                stays tall through the invisible inset, even
                though the pill itself is small. */}
            {isOwner && !entry.is_private && (
              <button
                type="button"
                onClick={() => {
                  setReplyText(reply ?? "");
                  setReplyOpen(!replyOpen);
                }}
                aria-expanded={replyOpen}
                className={`relative inline-flex min-h-9 items-center gap-1.5 rounded-full bg-background/55 px-3 text-xs font-medium backdrop-blur transition before:absolute before:-inset-y-1.5 before:inset-x-0 before:content-[''] hover:bg-background/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${wallUsername && !entry.is_private && entry.is_visible ? "" : "ml-auto"}`}
              >
                <Reply className="h-3.5 w-3.5" aria-hidden /> {reply ? "Edit reply" : "Reply"}
              </button>
            )}
          </div>

          {/* Owner moderation: real buttons, keyboard
              activatable, 44px tap targets. Hide/Show is the
              one visibility control. An only-for-you fragment
              arrives hidden; Unhide is its Show, after a plain
              confirmation because the sender sent it only for
              the owner. Safety-held, approval-waiting and
              not-yet-open sealed fragments stay hidden until
              those gates clear. Re-hiding uses Hide above. */}
          {isOwner && editMode && (
            <div className={`${compact ? "mt-2.5 gap-1.5 pt-2.5" : "mt-4 gap-2 pt-3"} flex flex-wrap border-t border-black/5`}>
              {entry.is_private ? (
                <button
                  type="button"
                  onClick={() => setConfirmUnhide(true)}
                  disabled={unhideBusy || !!unhideBlockedReason}
                  aria-label="Unhide fragment"
                  title={unhideBlockedReason ?? "Unhide"}
                  className={`inline-flex ${compact ? "h-9 w-9 justify-center px-0" : "min-h-11 px-4"} items-center gap-1.5 rounded-full bg-primary text-xs font-semibold text-primary-foreground transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50`}
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden /> <span className={compact ? "sr-only" : ""}>Unhide</span>
                </button>
              ) : (
                <button type="button" onClick={toggleVisibility} aria-label={entry.is_visible ? "Hide fragment" : "Show fragment"} title={entry.is_visible ? "Hide" : "Show"} className={`inline-flex ${compact ? "h-9 w-9 justify-center px-0" : "min-h-11 px-4"} items-center gap-1.5 rounded-full bg-background/55 text-xs font-medium backdrop-blur transition hover:bg-background/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`}>
                  {entry.is_visible ? (
                    <>
                      <EyeOff className="h-3.5 w-3.5" aria-hidden /> <span className={compact ? "sr-only" : ""}>Hide</span>
                    </>
                  ) : (
                    <>
                      <Eye className="h-3.5 w-3.5" aria-hidden /> <span className={compact ? "sr-only" : ""}>Show</span>
                    </>
                  )}
                </button>
              )}
              <button type="button" onClick={toggleFavorite} aria-label={entry.is_favorite ? "Remove from Favorites" : "Keep in Favorites"} title={entry.is_favorite ? "Unkeep" : "Keep"} className={`inline-flex ${compact ? "h-9 w-9 justify-center px-0" : "min-h-11 px-4"} items-center gap-1.5 rounded-full bg-background/55 text-xs font-medium backdrop-blur transition hover:bg-background/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`}>
                <Star className={`h-3.5 w-3.5 ${entry.is_favorite ? "fill-current" : ""}`} aria-hidden /> <span className={compact ? "sr-only" : ""}>{entry.is_favorite ? "Unkeep" : "Keep"}</span>
              </button>
              {onFeature && !entry.is_private && (
                <button type="button" onClick={onFeature} aria-label={featured ? "Unfeature fragment" : "Feature fragment"} title={featured ? "Unfeature" : "Feature"} className={`inline-flex ${compact ? "h-9 w-9 justify-center px-0" : "min-h-11 px-4"} items-center gap-1.5 rounded-full bg-background/55 text-xs font-medium backdrop-blur transition hover:bg-background/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`}>
                  <Pin className="h-3.5 w-3.5" aria-hidden /> <span className={compact ? "sr-only" : ""}>{featured ? "Unfeature" : "Feature"}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                aria-label="Delete fragment"
                title="Delete"
                className={`inline-flex ${compact ? "h-9 w-9 justify-center px-0" : "min-h-11 px-4"} items-center gap-1.5 rounded-full bg-background/55 text-xs font-medium backdrop-blur transition hover:bg-background/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary text-destructive`}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden /> <span className={compact ? "sr-only" : ""}>Delete</span>
              </button>
              {collections && collections.length > 0 && onCollectionToggle && (
                <select
                  aria-label="File into a collection"
                  value=""
                  onChange={(e) => {
                    if (e.target.value)
                      onCollectionToggle(e.target.value, (inCollections ?? []).includes(e.target.value));
                  }}
                  className="min-h-11 rounded-full bg-background/55 px-4 text-xs font-medium backdrop-blur transition hover:bg-background/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <option value="">File into a collection…</option>
                  {collections.map((c) => (
                    <option key={c.id} value={c.id}>
                      {(inCollections ?? []).includes(c.id) ? "✓ " : ""}{c.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          {isOwner && editMode && entry.is_private && unhideBlockedReason && (
            <p className="mt-2 text-xs leading-relaxed opacity-75">
              {unhideBlockedReason}
            </p>
          )}

          {isOwner && !entry.is_private && replyOpen && (
            <div className="mt-2.5 space-y-2">
              <textarea
                ref={replyBoxRef}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Reply publicly, in your own words…"
                rows={2}
                maxLength={1000}
                className="w-full resize-none overflow-y-auto rounded-2xl border border-border bg-background/70 px-3 py-2.5 text-sm leading-snug"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={submitReply}
                  disabled={replySaving || !replyText.trim()}
                  className="relative min-h-9 rounded-full bg-primary px-4 text-xs font-medium text-primary-foreground transition before:absolute before:-inset-y-1.5 before:inset-x-0 before:content-[''] hover:opacity-90 disabled:opacity-60"
                >
                  {replySaving ? "Saving…" : "Post reply"}
                </button>
                {reply && (
                  <button
                    onClick={removeReply}
                    disabled={replySaving}
                    className="relative min-h-9 rounded-full bg-background/55 px-4 text-xs font-medium text-destructive backdrop-blur transition before:absolute before:-inset-y-1.5 before:inset-x-0 before:content-[''] hover:bg-background/75"
                  >
                    Remove reply
                  </button>
                )}
                <button
                  onClick={() => {
                    setReplyText(reply ?? "");
                    setReplyOpen(false);
                  }}
                  disabled={replySaving}
                  className="relative ml-auto min-h-9 rounded-full px-3 text-xs font-medium opacity-75 transition before:absolute before:-inset-y-1.5 before:inset-x-0 before:content-[''] hover:opacity-100"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        {/* Paper note on the wallpaper, the diary look Angelic picked:
            cream note, slight tilt, tape strip on top, the wall dimmed
            behind it. Reactions themselves are untouched. */}
        <DialogContent
          overlayClassName="bg-[rgba(8,12,20,0.38)]"
          className="w-[calc(100%-3rem)] max-w-[calc(100%-3rem)] border-none bg-transparent p-0 shadow-none overflow-visible sm:w-full sm:max-w-xl [&>button]:-top-10 [&>button]:right-0 [&>button]:text-white [&>button]:opacity-90"
        >
          <div className="relative -rotate-[1.1deg] rounded bg-[#faf6ec] px-[30px] pb-[30px] pt-10 text-[#262019] shadow-[0_26px_60px_rgba(0,0,0,0.5)] max-h-[calc(100dvh-7rem)] overflow-y-auto overscroll-contain custom-scrollbar">
            <span className="absolute -top-3.5 left-1/2 h-7 w-[110px] -translate-x-1/2 rotate-[1.5deg] border-x border-dashed border-black/10 bg-[rgba(238,220,170,0.75)]" />
            <DialogHeader>
              <DialogTitle className="sr-only">Fragment from {displayName}</DialogTitle>
              <DialogDescription className="sr-only">A message left in the archive</DialogDescription>
            </DialogHeader>
            <p
              className="whitespace-pre-wrap break-words text-[17.5px] leading-[1.8]"
              style={{ fontFamily: "Georgia, 'Noto Serif', serif" }}
            >
              {entry.message}
            </p>
            <p
              className="mt-6 text-[15.5px] italic opacity-70"
              style={{ fontFamily: "Georgia, 'Noto Serif', serif" }}
            >
              — {displayName}
              {fragmentDate(entry.created_at) && (
                <span className="text-[13px] not-italic">
                  {" · "}
                  <time dateTime={entry.created_at}>
                    {fragmentDate(entry.created_at)}
                  </time>
                </span>
              )}
            </p>
            {isOwner && entry.sender_username && !entry.sender_hidden && (
              <p className="mt-1 text-sm font-medium opacity-70">
                Signed in as @{entry.sender_username}
              </p>
            )}
            {isOwner && entry.is_private && (
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-black/5 px-3 py-1 text-xs font-semibold uppercase tracking-wide">
                <Lock className="h-3 w-3" aria-hidden /> Only for you · hidden from your wall
              </p>
            )}
            {reply && (
              <p className="mt-4 border-t border-black/10 pt-4 text-base leading-relaxed">
                <span className="font-medium">{ownerName ?? "The wall's owner"} replied: </span>
                {reply}
              </p>
            )}
            <div className="mt-[22px] flex flex-nowrap items-center justify-between gap-3 [&>*:first-child]:mt-0 [&>*:first-child]:flex-nowrap [&>*:first-child_button]:bg-[rgba(20,26,34,0.88)] [&>*:first-child_button]:text-white">
              {reactionsEnabled && !entry.is_private && entry.is_visible ? (
                <ReactionRow entryId={entry.id} reactions={reactions} onReacted={onReacted} />
              ) : (
                <span />
              )}
              {/* Share lives inside the open note too, so it is never
                  half-hidden behind the modal. Same public-only rule. */}
              {wallUsername && !entry.is_private && entry.is_visible && (
                <div className="shrink-0 [&>div]:mt-0">
                  <FragmentShareButton
                    entryId={entry.id}
                    message={entry.message}
                    author={displayName}
                    color={entry.color}
                    wallUsername={wallUsername}
                    ownerName={ownerName ?? wallUsername}
                    wallTheme={wallTheme ?? "moonlight"}
                    customTheme={customTheme}
                    reply={reply}
                  />
                </div>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmUnhide}
        onOpenChange={setConfirmUnhide}
        title="Unhide this fragment?"
        description="The sender sent this only for you, so it arrived hidden from your wall. Unhiding will show the fragment and the name they left on your wall. You can hide it again later."
        confirmLabel="Unhide"
        cancelLabel="Keep hidden"
        confirmTone="primary"
        busy={unhideBusy}
        onConfirm={() => void unhidePrivate()}
      />
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete this fragment?"
        description={`From ${displayName}. It disappears straight away, and you get a few seconds to undo. After that it is deleted for good and cannot be brought back.`}
        confirmLabel="Delete fragment"
        busy={deleting}
        onConfirm={() => void remove()}
      />
    </>
  );
}
