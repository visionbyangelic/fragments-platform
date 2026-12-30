import { Link } from "@tanstack/react-router";
import type { SocialLink } from "@/lib/social";
import { SocialLinks } from "@/components/SocialLinks";

// Simplicity (30 Dec 2026): Angelic's black-and-white profile
// idea. Avatar, name, handle and bio, then two plain pills and
// the fragments underneath as dark rows. No colour, no
// decorations, no cover. Visitor gets Leave a fragment and
// Share; the owner gets Edit (fragment editing on the wall)
// and Share, with Gate top-right like every other wall.

interface Props {
  displayName: string;
  username: string;
  isOwner: boolean;
  editMode: boolean;
  bio?: string | null;
  socialLinks?: SocialLink[];
  avatarUrl?: string | null;
  myUsername?: string | null;
  previewMode?: boolean;
  onBegin: () => void;
  onShare: () => void;
  onToggleEdit: () => void;
}

export function SimplicityHeader({
  displayName,
  username,
  isOwner,
  editMode,
  bio,
  socialLinks,
  avatarUrl,
  myUsername,
  previewMode = false,
  onBegin,
  onShare,
  onToggleEdit,
}: Props) {
  const name = displayName.trim() || username;
  return (
    <header className="simplicity-header relative shrink-0">
      <div className="mx-auto w-full max-w-[680px] px-4">
        <div className="flex items-center justify-between pt-3">
          <Link
            to="/"
            aria-label="Fragments home"
            className="inline-flex min-h-11 items-center text-[17px] font-semibold tracking-tight"
          >
            Fragments
          </Link>
          {isOwner ? (
            <Link
              to="/gate"
              className="wall-gate-action inline-flex items-center rounded-full border border-border bg-card px-4 text-[13px] font-semibold"
            >
              Gate
            </Link>
          ) : myUsername ? (
            <Link
              to="/$username"
              params={{ username: myUsername }}
              className="inline-flex min-h-10 items-center rounded-full border border-border bg-card px-4 text-[13px] font-semibold"
            >
              My wall
            </Link>
          ) : null}
        </div>

        <div className="mt-4 flex items-center gap-5">
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={`${name} profile picture`}
              className="h-[92px] w-[92px] shrink-0 rounded-full object-cover"
            />
          ) : (
            <span
              aria-hidden
              className="grid h-[92px] w-[92px] shrink-0 place-items-center rounded-full bg-secondary text-4xl font-semibold text-foreground"
            >
              {name.charAt(0).toUpperCase()}
            </span>
          )}
          <div className="min-w-0">
            <h1 className="truncate text-[28px] font-semibold leading-tight tracking-tight">
              {name}
            </h1>
            <p className="mt-1 truncate text-[16px] text-muted-foreground">
              @{username}
            </p>
          </div>
        </div>

        <p className="mt-5 whitespace-pre-wrap text-[16px] leading-relaxed text-foreground/90">
          {bio?.trim() || "Leave something behind, signed or anonymous."}
        </p>

        <SocialLinks links={socialLinks} align="left" />

        <div className={`mt-5 grid gap-2.5 ${previewMode && !isOwner ? "grid-cols-1" : "grid-cols-2"}`}>
          {isOwner ? (
            <button
              type="button"
              onClick={onToggleEdit}
              aria-pressed={editMode}
              className="inline-flex min-h-12 items-center justify-center rounded-full bg-secondary px-4 text-[16px] font-medium transition hover:opacity-90"
            >
              {editMode ? "Done" : "Edit"}
            </button>
          ) : previewMode ? null : (
            <button
              type="button"
              onClick={onBegin}
              className="visitor-only preview-hide inline-flex min-h-12 items-center justify-center rounded-full bg-secondary px-4 text-[16px] font-medium transition hover:opacity-90"
            >
              Leave a fragment
            </button>
          )}
          <button
            type="button"
            onClick={onShare}
            className="inline-flex min-h-12 items-center justify-center rounded-full bg-secondary px-4 text-[16px] font-medium transition hover:opacity-90"
          >
            Share
          </button>
        </div>
      </div>
    </header>
  );
}
