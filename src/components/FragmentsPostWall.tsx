import { Link } from "@tanstack/react-router";
import type { SocialLink, SocialPlatform } from "@/lib/social";

// Fragments Post (31 Dec 2026): Angelic's reference, built
// exactly as drawn. Airmail stripe, pale sky, the red mailbox
// mascot with flying envelopes, then the cream letter section.
// The mailbox is the picture, fixed for everybody, so nobody
// uploads or changes it and no storage is spent. Name, handle,
// bio and social links are still the owner's own.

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

interface Props {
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
  onBegin: () => void;
  onSerendipity?: () => void;
  onShare: () => void;
}

function Envelope({
  x,
  y,
  scale = 1,
  rotate = 0,
  className,
}: {
  x: number;
  y: number;
  scale?: number;
  rotate?: number;
  className?: string;
}) {
  return (
    <g
      className={className}
      transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`}
    >
      <rect x="-34" y="-23" width="68" height="46" rx="5" fill="#fffdf4" stroke="#1d3461" strokeWidth="4" />
      <path d="M-32 -20 L0 8 L32 -20" fill="none" stroke="#1d3461" strokeWidth="4" strokeLinejoin="round" />
      <circle cx="0" cy="7" r="7" fill="#d93a35" />
    </g>
  );
}

function MailboxScene() {
  return (
    <svg className="post-scene" viewBox="0 0 390 292" aria-hidden="true">
      {/* clouds */}
      <g fill="#ffffff">
        <ellipse cx="76" cy="82" rx="58" ry="24" />
        <ellipse cx="104" cy="66" rx="38" ry="25" />
        <ellipse cx="330" cy="118" rx="52" ry="19" />
      </g>
      {/* flight path */}
      <path
        d="M92 132 Q128 150 158 142"
        fill="none"
        stroke="#1d3461"
        strokeWidth="3"
        strokeDasharray="1 9"
        strokeLinecap="round"
      />
      <Envelope x={58} y={140} scale={1.05} rotate={-17} className="post-envelope post-envelope--one" />
      <Envelope x={122} y={104} scale={0.82} rotate={13} className="post-envelope post-envelope--two" />
      {/* mailbox post */}
      <rect x="211" y="218" width="17" height="58" fill="#8a5a34" />
      {/* mailbox body: side, then the smiling front */}
      <path
        d="M238 72 h44 a34 34 0 0 1 34 34 v112 h-78 z"
        fill="#b92c28"
        stroke="#1d3461"
        strokeWidth="5"
        strokeLinejoin="round"
      />
      <path
        d="M158 218 v-84 a62 62 0 0 1 124 0 v84 z"
        fill="#d93a35"
        stroke="#1d3461"
        strokeWidth="5"
        strokeLinejoin="round"
      />
      {/* yellow flag */}
      <path
        d="M292 96 h34 l-11 13 11 13 h-24 v34 h-10 z"
        fill="#f5c542"
        stroke="#1d3461"
        strokeWidth="4"
        strokeLinejoin="round"
      />
      {/* face */}
      <circle cx="196" cy="140" r="9" fill="#1d3461" />
      <circle cx="240" cy="140" r="9" fill="#1d3461" />
      <circle cx="199" cy="137" r="3" fill="#ffffff" />
      <circle cx="243" cy="137" r="3" fill="#ffffff" />
      <circle cx="180" cy="163" r="9" fill="#f6a09a" />
      <circle cx="256" cy="163" r="9" fill="#f6a09a" />
      <path d="M204 164 q14 13 28 0" fill="none" stroke="#1d3461" strokeWidth="5" strokeLinecap="round" />
      <Envelope x={220} y={202} scale={0.92} rotate={-4} className="post-envelope post-envelope--held" />
      <Envelope x={338} y={82} scale={0.95} rotate={17} className="post-envelope post-envelope--three" />
      {/* green hill */}
      <path d="M0 292 v-18 q110 -44 220 -18 q96 22 170 -8 v44 z" fill="#93c7a3" />
    </svg>
  );
}

export function FragmentsPostHeader({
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
  onBegin,
  onSerendipity,
  onShare,
}: Props) {
  const name = displayName.trim() || username;
  const currently = currentlyText?.trim()
    ? `${currentlyLabel?.trim() || "currently"} ${currentlyText.trim()}`
    : null;
  return (
    <header className="post-header relative shrink-0">
      <div className="post-sky">
        <div className="post-topbar mx-auto w-full max-w-[680px]">
          <Link to="/" aria-label="Fragments home" className="post-brand">
            Fragments Post
          </Link>
          {isOwner ? (
            <Link to="/gate" className="post-top-pill wall-gate-action">
              Manage wall
            </Link>
          ) : myUsername ? (
            <Link to="/$username" params={{ username: myUsername }} className="post-top-pill">
              My wall
            </Link>
          ) : (
            <Link to="/signup" search={{ theme: "fragments-post" }} className="post-top-pill">
              Create your wall
            </Link>
          )}
        </div>
        <MailboxScene />
      </div>

      <div className="post-cream">
        <div className="mx-auto w-full max-w-[680px] px-4">
          <p className="post-eyebrow">You&rsquo;ve got mail</p>
          <h1 className="post-name">{name}</h1>
          <p className="post-handle">
            @{username} &middot; {fragmentCount} {fragmentCount === 1 ? "letter" : "letters"}
          </p>

          <div className="post-bio-card">
            <span className="post-stamp" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path
                  d="M12 20s-7-4.6-9.3-9A5.2 5.2 0 0 1 12 6.4 5.2 5.2 0 0 1 21.3 11C19 15.4 12 20 12 20z"
                  fill="#d93a35"
                />
              </svg>
            </span>
            <p>
              {bio?.trim() ||
                "A living archive of memories, questions, little truths and kind words from the people who pass through. Leave something behind, signed or anonymous."}
            </p>
            {currently && <p className="post-currently">{currently}</p>}
          </div>

          {socialLinks && socialLinks.length > 0 && (
            <nav className="post-socials" aria-label="Find me elsewhere">
              {socialLinks.map((link) => (
                <a
                  key={link.platform + link.url}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="post-social-pill"
                >
                  {SOCIAL_LABELS[link.platform]}
                </a>
              ))}
            </nav>
          )}

          <div className="post-actions">
            {!isOwner && !previewMode && (
              <button
                type="button"
                onClick={onBegin}
                className="visitor-only preview-hide post-letter-btn"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="2.5" y="5" width="19" height="14" rx="2" fill="none" stroke="currentColor" strokeWidth="2" />
                  <path d="M3.5 6.5 L12 13 L20.5 6.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
                </svg>
                Post me a letter
              </button>
            )}
            <div className="post-actions-row">
              {onSerendipity && (
                <button type="button" onClick={onSerendipity} className="post-ghost-pill">
                  <span aria-hidden="true">&#10022;</span> Surprise me
                </button>
              )}
              <button type="button" onClick={onShare} className="post-ghost-pill">
                Share profile
              </button>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
