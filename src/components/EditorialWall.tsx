import { Link } from "@tanstack/react-router";
import type { SocialLink, SocialPlatform } from "@/lib/social";

// Records and Times (31 Dec 2026): Angelic's two editorial
// references, built exactly as drawn. Records is an album
// cover with the vinyl sliding out and Side A listing the
// wall's real fragments as tracks. Times is a newspaper
// front page: masthead, headline, two-column story, and a
// Letters to the Editor box holding a real fragment. The
// cover and the masthead are fixed for everybody, so nobody
// uploads or changes a picture and no storage is spent.
// Name, bio, counts and social links are the owner's own,
// and sender names only ever show when the sender signed.

const SOCIAL_LABELS: Record<SocialPlatform, string> = {
  instagram: "Instagram",
  tiktok: "TikTok",
  x: "X",
  facebook: "Facebook",
  snapchat: "Snapchat",
  youtube: "YouTube",
  pinterest: "Pinterest",
  linkedin: "LinkedIn",
  spotify: "Spotify",
  twitch: "Twitch",
  github: "GitHub",
  website: "Website",
};

export interface EditorialFragment {
  id?: string;
  message: string;
  sender: string;
}

interface EditorialProps {
  displayName: string;
  username: string;
  isOwner: boolean;
  bio?: string | null;
  fragmentCount: number;
  currentlyLabel?: string | null;
  currentlyText?: string | null;
  socialLinks?: SocialLink[];
  myUsername?: string | null;
  previewMode?: boolean;
  fragments: EditorialFragment[];
  onBegin: () => void;
  onSerendipity?: () => void;
  onShare: () => void;
}

const DEFAULT_BIO =
  "A living archive of memories, questions, little truths and kind words from the people who pass through. Leave something behind, signed or anonymous.";

function GateLink({
  theme,
  isOwner,
  myUsername,
  className,
}: {
  theme: string;
  isOwner: boolean;
  myUsername?: string | null;
  className: string;
}) {
  if (isOwner) {
    return (
      <Link to="/gate" className={`${className} wall-gate-action`}>
        Manage wall
      </Link>
    );
  }
  if (myUsername) {
    return (
      <Link to="/$username" params={{ username: myUsername }} className={className}>
        My wall
      </Link>
    );
  }
  return (
    <Link to="/signup" search={{ theme }} className={className}>
      Create your wall
    </Link>
  );
}

function SocialTextRow({ socialLinks }: { socialLinks?: SocialLink[] }) {
  if (!socialLinks || socialLinks.length === 0) return null;
  return (
    <nav className="editorial-socials" aria-label="Find me elsewhere">
      {socialLinks.map((link, i) => (
        <span key={link.platform + link.url}>
          {i > 0 && <span aria-hidden="true"> &middot; </span>}
          <a href={link.url} target="_blank" rel="noopener noreferrer">
            {SOCIAL_LABELS[link.platform]}
          </a>
        </span>
      ))}
    </nav>
  );
}

function ExtraActions({
  onSerendipity,
  onShare,
}: {
  onSerendipity?: () => void;
  onShare: () => void;
}) {
  return (
    <div className="editorial-extra">
      {onSerendipity && (
        <button type="button" onClick={onSerendipity} className="editorial-ghost">
          <span aria-hidden="true">&#10022;</span> Surprise me
        </button>
      )}
      <button type="button" onClick={onShare} className="editorial-ghost">
        Share profile
      </button>
    </div>
  );
}

export function RecordsHeader({
  displayName,
  username,
  isOwner,
  bio,
  fragmentCount,
  currentlyLabel,
  currentlyText,
  socialLinks,
  myUsername,
  previewMode = false,
  fragments,
  onBegin,
  onSerendipity,
  onShare,
}: EditorialProps) {
  const name = displayName.trim() || username;
  const currently = currentlyText?.trim()
    ? `${currentlyLabel?.trim() || "currently"} ${currentlyText.trim()}`
    : null;
  const tracks = fragments.slice(0, 3);
  return (
    <header className="records-header relative shrink-0">
      <div className="mx-auto w-full max-w-[680px] px-5">
        <div className="records-topbar">
          <Link to="/" aria-label="Fragments home" className="records-brand">
            fragments records
          </Link>
          <GateLink
            theme="fragments-records"
            isOwner={isOwner}
            myUsername={myUsername}
            className="records-gate"
          />
        </div>

        <div className="records-cover-wrap" aria-hidden="true">
          <div className="records-vinyl">
            <span className="records-vinyl-label" />
          </div>
          <div className="records-cover">
            <p className="records-cover-name">{name}</p>
            <p className="records-cover-sub">Things left unsaid</p>
            <span className="records-sun" />
            <span className="records-cover-band" />
          </div>
        </div>

        <p className="records-bio">{bio?.trim() || DEFAULT_BIO}</p>
        {currently && <p className="records-currently">{currently}</p>}

        <p className="records-side">
          Side A &middot; {fragmentCount} {fragmentCount === 1 ? "track" : "tracks"}
        </p>
        {tracks.length > 0 ? (
          <ol className="records-tracks">
            {tracks.map((track, i) => (
              <li key={track.id ?? i}>
                <button
                  type="button"
                  className="records-track"
                  aria-label={`Open fragment ${i + 1} from ${track.sender}`}
                  onClick={() => {
                    if (!track.id) return;
                    document
                      .getElementById(`fragment-${track.id}`)
                      ?.scrollIntoView({ behavior: "smooth", block: "center" });
                  }}
                >
                  <span className="records-track-title">
                    {i + 1}. {track.message}
                  </span>
                  <span className="records-track-sender">{track.sender}</span>
                </button>
              </li>
            ))}
          </ol>
        ) : (
          <p className="records-empty">No tracks yet. Be the first voice on Side A.</p>
        )}

        {!isOwner && !previewMode && (
          <button
            type="button"
            onClick={onBegin}
            className="visitor-only preview-hide records-cta"
          >
            <span className="records-play" aria-hidden="true" />
            Add a track
          </button>
        )}

        <SocialTextRow socialLinks={socialLinks} />
        <ExtraActions onSerendipity={onSerendipity} onShare={onShare} />
      </div>
    </header>
  );
}

export function TimesHeader({
  displayName,
  username,
  isOwner,
  bio,
  fragmentCount,
  currentlyLabel,
  currentlyText,
  socialLinks,
  myUsername,
  previewMode = false,
  fragments,
  onBegin,
  onSerendipity,
  onShare,
}: EditorialProps) {
  const name = displayName.trim() || username;
  const currently = currentlyText?.trim()
    ? `${currentlyLabel?.trim() || "currently"} ${currentlyText.trim()}`
    : null;
  const letter = fragments[0] ?? null;
  const letterQuote = letter
    ? letter.message.length > 180
      ? `${letter.message.slice(0, 180).replace(/\s+\S*$/, "")}…`
      : letter.message
    : null;
  return (
    <header className="times-header relative shrink-0">
      <div className="mx-auto w-full max-w-[680px] px-5">
        <div className="times-topbar">
          <span>
            Vol. 1 &middot; No. {fragmentCount}
          </span>
          <GateLink
            theme="fragments-times"
            isOwner={isOwner}
            myUsername={myUsername}
            className="times-gate"
          />
        </div>

        <Link to="/" aria-label="Fragments home" className="times-masthead">
          The {name} Times
        </Link>
        <p className="times-motto">All the words fit to keep</p>

        <h1 className="times-headline">
          {name} opens a wall. Friends have things to say.
        </h1>

        <div className="times-columns">
          <p>
            {bio?.trim() || DEFAULT_BIO} Reporters confirm that {fragmentCount}{" "}
            {fragmentCount === 1 ? "letter has" : "letters have"} already arrived, with
            more expected. Readers are urged to write in.
            {currently ? ` ${currently}.` : ""}
          </p>
        </div>

        <div className="times-letters">
          <p className="times-letters-label">Letters to the Editor</p>
          {letter ? (
            <>
              <blockquote className="times-letter-quote">
                &ldquo;{letterQuote}&rdquo;
              </blockquote>
              <p className="times-letter-sender">{letter.sender}</p>
            </>
          ) : (
            <p className="times-letter-quote">No letters yet. Yours could be the first.</p>
          )}
        </div>

        {!isOwner && !previewMode && (
          <button
            type="button"
            onClick={onBegin}
            className="visitor-only preview-hide times-cta"
          >
            Write a letter
          </button>
        )}

        <SocialTextRow socialLinks={socialLinks} />
        <ExtraActions onSerendipity={onSerendipity} onShare={onShare} />
      </div>
    </header>
  );
}
