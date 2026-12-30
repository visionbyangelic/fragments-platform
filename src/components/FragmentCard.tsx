import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  type Entry,
  colorStyle,
  setEntryVisibility,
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
import { CUSTOM_THEME_NAME, themeDef, themeLabel } from "@/lib/themes";
import { renderFragmentCardPreview, shareCardThemes, shareFragmentCard } from "@/lib/share-card";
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

interface Props {
  entry: Entry;
  index: number;
  isOwner: boolean;
  editMode?: boolean;
  /** The wall owner's display name, for the reply line. */
  ownerName?: string;
  /** Reactions for this fragment, fetched by the parent for the whole list. */
  reactions?: ReactionCounts;
  /** Owner switch: false hides reaction buttons and counts.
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
}: {
  entryId: string;
  reactions: ReactionCounts | undefined;
  onReacted?: () => void;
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
    <div className="mt-3 flex flex-wrap gap-1.5">
      {REACTION_KINDS.map(({ kind, label, glyph }) => {
        const n = counts[kind];
        const mine = counts.mine.includes(kind);
        return (
          <button
            key={kind}
            onClick={() => react(kind)}
            disabled={busy}
            aria-label={label}
            aria-pressed={mine}
            title={label}
            className={`relative inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium backdrop-blur transition before:absolute before:-inset-y-2.5 before:inset-x-0 before:content-[''] ${
              mine
                ? "bg-primary text-primary-foreground"
                : "bg-background/55 hover:bg-background/75"
            }`}
          >
            <span aria-hidden>{glyph}</span>
            {n > 0 && <span>{n}</span>}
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
}: {
  entryId: string;
  message: string;
  author: string;
  /** The colour the sender picked for this fragment, as stored. */
  color?: string | null;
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
    renderFragmentCardPreview(
      {
        message,
        author,
        color,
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
  }, [open, theme, message, author, color, wallUsername, ownerName, wallTheme, customTheme]);

  async function handleShare() {
    setSharing(true);
    try {
      const how = await shareFragmentCard(
        {
          message,
          author,
          color,
          username: wallUsername,
          displayName: ownerName,
          theme: wallTheme,
          customTheme,
        },
        { theme, size: "compact", customTheme },
      );
      if (how === "downloaded") toast.success("Card saved. Post it anywhere 🤍", { id: "fragment-card:Card saved. Post it anywhere 🤍" });
      setOpen(false);
    } catch {
      toast.error("Could not make the card", { id: "fragment-card:Could not make the card" });
    } finally {
      setSharing(false);
    }
  }

  return (
    <div className="mt-1 flex justify-end">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => {
          setTheme(wallTheme);
          setOpen(true);
        }}
        className="min-h-10 rounded-full px-3 text-xs"
      >
        <Share2 className="mr-1.5 h-3.5 w-3.5" aria-hidden />
        Share as image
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
                alt="Preview of your fragment card"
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
              {themeLabel(theme)} ·{" "}
              {theme === CUSTOM_THEME_NAME
                ? "Your colours, your wall"
                : (themeDef(theme)?.blurb ?? "")}
            </p>
          </div>

          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(
                    `${window.location.origin}/${wallUsername}#fragment-${entryId}`,
                  );
                  toast.success("Fragment link copied", { id: "fragment-card:Fragment link copied" });
                } catch {
                  toast.error("Copy failed, long-press the link instead", { id: "fragment-card:Copy failed, long-press the link instead" });
                }
              }}
              className="mr-auto min-h-11 rounded-full"
            >
              Copy link to this fragment
            </Button>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)} className="min-h-11 rounded-full">
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleShare}
              disabled={sharing || rendering || !preview}
              className="min-h-11 rounded-full"
            >
              <Share2 className="mr-2 h-4 w-4" aria-hidden />
              {sharing ? "Making your card…" : "Share / Save image"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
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
}: Props) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  // Gone from the screen while the undo toast runs. The row is
  // only hidden in the database until that toast closes.
  const [gone, setGone] = useState(false);
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyText, setReplyText] = useState(reply ?? "");
  const [replySaving, setReplySaving] = useState(false);

  function refreshEntries() {
    queryClient.invalidateQueries({ queryKey: ["entries"] });
    queryClient.invalidateQueries({ queryKey: ["sealed"] });
  }
  const hidden = !entry.is_visible;
  const displayName = entry.name?.trim() ? entry.name : "Anonymous";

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
      toast.success(entry.is_favorite ? "Removed from favourites" : "Kept as a favourite", { id: "fragment-card:favourite" });
      refreshEntries();
    } catch {
      toast.error("Could not update fragment", { id: "fragment-card:Could not update fragment" });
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
      toast.success("Your reply is public on the wall", { id: "fragment-card:Your reply is public on the wall" });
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
        className="mb-3.5 break-inside-avoid sm:mb-4 animate-float-up scroll-mt-24"
        style={{ animationDelay: `${Math.min(index * 60, 600)}ms` }}
      >
        <div
          style={colorStyle(entry.color)}
          className={`frag-card group relative w-full rounded-[var(--card-radius)] p-4 sm:p-5 text-left shadow-[var(--shadow-soft)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[var(--shadow-glow)] ${hidden ? "opacity-50" : ""} ${highlighted ? "fragment-just-sent" : ""}`}
        >
          <button onClick={() => setOpen(true)} className="block w-full text-left">
            {entry.is_private && isOwner && (
              <span className="mb-2 mr-2 inline-flex items-center gap-1 rounded-full bg-background/60 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide">
                <Lock className="h-3 w-3" aria-hidden /> Only for you · private
              </span>
            )}
            {entry.pending_approval && !entry.is_visible && isOwner && (
              <span className="mb-2 mr-2 inline-flex items-center gap-1 rounded-full bg-background/60 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide">
                Waiting for your approval
              </span>
            )}
            {entry.is_favorite && (
              <Star className="mb-2 h-4 w-4 fill-current opacity-70" aria-hidden />
            )}
            {featured && (
              <span className="mb-2 inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-primary-foreground">
                <Pin className="h-3 w-3" aria-hidden /> Featured
              </span>
            )}
            <p className="font-serif text-base leading-[1.45] line-clamp-6 sm:text-[17px] whitespace-pre-wrap break-words">
              {entry.message}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1">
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
                  Read full note →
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
            <div className="mt-4 border-t border-black/5 pt-3">
              <p className="text-sm leading-relaxed">
                <span className="font-medium">{ownerName ?? "The wall's owner"} replied: </span>
                {reply}
              </p>
            </div>
          )}

          {reactionsEnabled && (
            <ReactionRow entryId={entry.id} reactions={reactions} onReacted={onReacted} />
          )}

          {/* Shareable as an image — public fragments only. A private
              or hidden fragment never gets the button, so nothing
              hidden can leak out as a picture. */}
          {wallUsername && !entry.is_private && entry.is_visible && (
            <FragmentShareButton
              entryId={entry.id}
              message={entry.message}
              author={displayName}
              color={entry.color}
              wallUsername={wallUsername}
              ownerName={ownerName ?? wallUsername}
              wallTheme={wallTheme ?? "moonlight"}
              customTheme={customTheme}
            />
          )}

          {/* Owner moderation: real buttons, keyboard
              activatable, 44px tap targets. A private fragment
              gets no Hide/Show (it is never on the public wall
              either way), no Feature and no public Reply. */}
          {isOwner && editMode && (
            <div className="mt-4 flex flex-wrap gap-2 border-t border-black/5 pt-3">
              {!entry.is_private && (
                <button type="button" onClick={toggleVisibility} className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-background/55 px-4 text-xs font-medium backdrop-blur transition hover:bg-background/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                  {entry.is_visible ? (
                    <>
                      <EyeOff className="h-3.5 w-3.5" aria-hidden /> Hide
                    </>
                  ) : (
                    <>
                      <Eye className="h-3.5 w-3.5" aria-hidden /> Show
                    </>
                  )}
                </button>
              )}
              <button type="button" onClick={toggleFavorite} className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-background/55 px-4 text-xs font-medium backdrop-blur transition hover:bg-background/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                <Star className="h-3.5 w-3.5" aria-hidden /> {entry.is_favorite ? "Unkeep" : "Keep"}
              </button>
              {onFeature && !entry.is_private && (
                <button type="button" onClick={onFeature} className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-background/55 px-4 text-xs font-medium backdrop-blur transition hover:bg-background/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                  <Pin className="h-3.5 w-3.5" aria-hidden /> {featured ? "Unfeature" : "Feature"}
                </button>
              )}
              {!entry.is_private && (
                <button
                  type="button"
                  onClick={() => {
                    setReplyText(reply ?? "");
                    setReplyOpen(!replyOpen);
                  }}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-background/55 px-4 text-xs font-medium backdrop-blur transition hover:bg-background/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <Reply className="h-3.5 w-3.5" aria-hidden /> {reply ? "Edit reply" : "Reply"}
                </button>
              )}
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-background/55 px-4 text-xs font-medium backdrop-blur transition hover:bg-background/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary text-destructive"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete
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

          {isOwner && editMode && replyOpen && (
            <div className="mt-3 space-y-2">
              <textarea
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Reply publicly, in your own words…"
                rows={3}
                maxLength={1000}
                className="w-full rounded-3xl border border-border bg-background/70 p-3 text-sm"
              />
              <div className="flex gap-2">
                <button
                  onClick={submitReply}
                  disabled={replySaving || !replyText.trim()}
                  className="min-h-11 rounded-full bg-primary px-5 text-xs font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-60"
                >
                  {replySaving ? "Saving…" : "Post reply"}
                </button>
                {reply && (
                  <button
                    onClick={removeReply}
                    disabled={replySaving}
                    className="min-h-11 rounded-full bg-background/55 px-5 text-xs font-medium text-destructive backdrop-blur transition hover:bg-background/75"
                  >
                    Remove reply
                  </button>
                )}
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
                <Lock className="h-3 w-3" aria-hidden /> Only for you · private, never on your public wall
              </p>
            )}
            {reply && (
              <p className="mt-4 border-t border-black/10 pt-4 text-base leading-relaxed">
                <span className="font-medium">{ownerName ?? "The wall's owner"} replied: </span>
                {reply}
              </p>
            )}
            <div className="mt-[22px] flex flex-nowrap items-center justify-between gap-3 [&>*:first-child]:mt-0 [&>*:first-child]:flex-nowrap [&>*:first-child_button]:bg-[rgba(20,26,34,0.88)] [&>*:first-child_button]:text-white">
              {reactionsEnabled ? (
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
                  />
                </div>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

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
