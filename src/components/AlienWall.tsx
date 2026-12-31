import { Link } from "@tanstack/react-router";
import type { SocialLink } from "@/lib/social";
import { SocialLinks } from "@/components/SocialLinks";

// Alien and UFO (30 Dec 2026): Angelic approved both previews,
// so both became real themes. Alien is the calmer first sketch,
// UFO is the detailed second one with the beam lifting a note.
// The little alien is the default picture. On UFO the owner
// may add their own profile picture instead (Angelic,
// 31 Dec 2026): it replaces the alien, and removing it
// brings the alien back. Alien itself stays fixed.

interface Props {
  variant: "alien" | "ufo";
  displayName: string;
  username: string;
  isOwner: boolean;
  bio?: string | null;
  currentlyLabel?: string | null;
  currentlyText?: string | null;
  socialLinks?: SocialLink[];
  /** UFO only: the owner's own picture, replacing the alien. */
  avatarUrl?: string | null;
  myUsername?: string | null;
  previewMode?: boolean;
  onBegin: () => void;
  onSerendipity?: () => void;
  onShare: () => void;
}

function AlienFace() {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className="alien-face">
      <ellipse cx="50" cy="55" rx="31" ry="36" fill="#69e58f" />
      <path d="M34 29Q25 10 10 7M66 29Q75 10 90 7" stroke="#69e58f" strokeWidth="6" fill="none" strokeLinecap="round" />
      <circle cx="10" cy="7" r="6" fill="#baffd0" />
      <circle cx="90" cy="7" r="6" fill="#baffd0" />
      <ellipse cx="37" cy="55" rx="9" ry="14" fill="#032716" transform="rotate(18 37 55)" />
      <ellipse cx="63" cy="55" rx="9" ry="14" fill="#032716" transform="rotate(-18 63 55)" />
      <circle cx="40" cy="49" r="3" fill="#fff" />
      <circle cx="60" cy="49" r="3" fill="#fff" />
      <path d="M40 76q10 8 20 0" stroke="#075c31" strokeWidth="4" fill="none" strokeLinecap="round" />
      <circle cx="25" cy="70" r="6" fill="#ff9fc6" opacity=".8" />
      <circle cx="75" cy="70" r="6" fill="#ff9fc6" opacity=".8" />
    </svg>
  );
}

function AlienScene() {
  return (
    <svg className="alien-scene alien-scene--simple" viewBox="0 0 180 220" aria-hidden="true">
      <defs>
        <radialGradient id="alien-planet" cx="32%" cy="25%">
          <stop offset="0" stopColor="#baffd0" />
          <stop offset=".42" stopColor="#3fae6d" />
          <stop offset=".72" stopColor="#145c38" />
          <stop offset="1" stopColor="#07351d" />
        </radialGradient>
        <linearGradient id="alien-beam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8dffb4" stopOpacity=".34" />
          <stop offset="1" stopColor="#8dffb4" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="alien-saucer" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#eaffef" />
          <stop offset=".45" stopColor="#7ee2a2" />
          <stop offset="1" stopColor="#245f3e" />
        </linearGradient>
      </defs>
      <circle cx="126" cy="56" r="56" fill="url(#alien-planet)" />
      <ellipse cx="126" cy="64" rx="80" ry="16" fill="none" stroke="#9dffbe" strokeOpacity=".55" strokeWidth="4" transform="rotate(-13 126 64)" />
      <path d="M54 142 L86 142 L104 196 L36 196 Z" fill="url(#alien-beam)" />
      <path d="M46 126 Q52 96 70 96 Q88 96 94 126 Z" fill="#b9f4ca" fillOpacity=".82" />
      <ellipse cx="70" cy="113" rx="13" ry="15" fill="#69e58f" />
      <ellipse cx="65" cy="113" rx="3.5" ry="5.5" fill="#032716" transform="rotate(18 65 113)" />
      <ellipse cx="75" cy="113" rx="3.5" ry="5.5" fill="#032716" transform="rotate(-18 75 113)" />
      <ellipse cx="70" cy="134" rx="46" ry="15" fill="url(#alien-saucer)" />
      <g fill="#06351d">
        <circle cx="44" cy="138" r="3" />
        <circle cx="62" cy="142" r="3" />
        <circle cx="80" cy="142" r="3" />
        <circle cx="96" cy="138" r="3" />
      </g>
    </svg>
  );
}

function UfoScene() {
  return (
    <svg className="alien-scene alien-scene--ufo" viewBox="0 0 245 285" aria-hidden="true">
      <defs>
        <radialGradient id="ufo-planet" cx="32%" cy="25%">
          <stop offset="0" stopColor="#eaffef" />
          <stop offset=".32" stopColor="#7df0a7" />
          <stop offset=".68" stopColor="#1d8a52" />
          <stop offset="1" stopColor="#07351d" />
        </radialGradient>
        <linearGradient id="ufo-beam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#baffd0" stopOpacity=".72" />
          <stop offset="1" stopColor="#69ff9d" stopOpacity=".04" />
        </linearGradient>
        <linearGradient id="ufo-saucer" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset=".42" stopColor="#9df2b8" />
          <stop offset=".72" stopColor="#2c7a4d" />
          <stop offset="1" stopColor="#0b3525" />
        </linearGradient>
        <radialGradient id="ufo-dome" cx="35%" cy="20%">
          <stop offset="0" stopColor="#fff" stopOpacity=".95" />
          <stop offset=".55" stopColor="#baffd0" stopOpacity=".72" />
          <stop offset="1" stopColor="#57e88b" stopOpacity=".35" />
        </radialGradient>
      </defs>
      <circle cx="190" cy="48" r="48" fill="url(#ufo-planet)" />
      <path d="M151 35q35-17 76 3M146 58q43 18 88-4" stroke="#d8ffe488" strokeWidth="5" fill="none" strokeLinecap="round" />
      <ellipse cx="190" cy="58" rx="76" ry="17" fill="none" stroke="#baffd0" strokeWidth="4" opacity=".72" transform="rotate(-13 190 58)" />
      <ellipse cx="190" cy="58" rx="88" ry="20" fill="none" stroke="#69ff9d" strokeWidth="1.5" opacity=".45" transform="rotate(-13 190 58)" />
      <g fill="#eaffef">
        <path d="M28 44l2 7 7 2-7 2-2 7-2-7-7-2 7-2z" />
        <path d="M226 122l1.5 5 5 1.5-5 1.5-1.5 5-1.5-5-5-1.5 5-1.5z" />
        <circle cx="48" cy="118" r="2" />
        <circle cx="222" cy="196" r="2.4" />
      </g>
      <path d="M92 166 L146 166 L176 262 L62 262 Z" fill="url(#ufo-beam)" />
      <ellipse cx="119" cy="263" rx="58" ry="10" fill="#69ff9d" opacity=".18" />
      <g transform="rotate(8 119 238)">
        <rect x="98" y="218" width="42" height="39" rx="5" fill="#fff8dc" />
        <path d="M106 230h26M106 239h20" stroke="#7a9a83" strokeWidth="3" strokeLinecap="round" />
        <path d="M119 218v-9M112 209h14" stroke="#baffd0" strokeWidth="3" strokeLinecap="round" />
      </g>
      <path d="M78 137 Q84 94 119 94 Q154 94 160 137 Z" fill="url(#ufo-dome)" stroke="#eaffef" strokeOpacity=".65" />
      <ellipse cx="119" cy="119" rx="21" ry="24" fill="#69e58f" />
      <path d="M106 101q-7-13-17-15M132 101q7-13 17-15" stroke="#69e58f" strokeWidth="4" fill="none" strokeLinecap="round" />
      <circle cx="89" cy="86" r="5" fill="#baffd0" />
      <circle cx="149" cy="86" r="5" fill="#baffd0" />
      <ellipse cx="110" cy="119" rx="6" ry="9" fill="#032716" transform="rotate(18 110 119)" />
      <ellipse cx="128" cy="119" rx="6" ry="9" fill="#032716" transform="rotate(-18 128 119)" />
      <circle cx="112" cy="115" r="2" fill="#fff" />
      <circle cx="126" cy="115" r="2" fill="#fff" />
      <path d="M112 134q7 5 14 0" stroke="#075c31" strokeWidth="3" fill="none" strokeLinecap="round" />
      <circle cx="101" cy="130" r="4" fill="#ff9fc6" opacity=".75" />
      <circle cx="137" cy="130" r="4" fill="#ff9fc6" opacity=".75" />
      <ellipse cx="119" cy="145" rx="72" ry="25" fill="url(#ufo-saucer)" />
      <ellipse cx="119" cy="138" rx="58" ry="15" fill="#eaffef" opacity=".38" />
      <g fill="#06351d">
        <circle cx="76" cy="151" r="5" />
        <circle cx="98" cy="158" r="5" />
        <circle cx="121" cy="160" r="5" />
        <circle cx="144" cy="158" r="5" />
        <circle cx="164" cy="151" r="5" />
      </g>
      <g fill="#baffd0">
        <circle cx="76" cy="151" r="2" />
        <circle cx="98" cy="158" r="2" />
        <circle cx="121" cy="160" r="2" />
        <circle cx="144" cy="158" r="2" />
        <circle cx="164" cy="151" r="2" />
      </g>
    </svg>
  );
}

export function AlienHeader({
  variant,
  displayName,
  username,
  isOwner,
  bio,
  currentlyLabel,
  currentlyText,
  socialLinks,
  avatarUrl,
  myUsername,
  previewMode = false,
  onBegin,
  onSerendipity,
  onShare,
}: Props) {
  const name = displayName.trim() || username;
  const isUfo = variant === "ufo";
  const currently = currentlyText?.trim() ? `${currentlyLabel?.trim() || "currently"} ${currentlyText.trim()}` : null;
  return (
    <header className={`alien-header alien-header--${variant} relative shrink-0`}>
      {isUfo ? <UfoScene /> : <AlienScene />}
      <div className="alien-header-inner mx-auto w-full max-w-[680px] px-4">
        <div className="flex items-center justify-between pt-3">
          <Link
            to="/"
            aria-label="Fragments home"
            className="alien-brand inline-flex min-h-11 items-center"
          >
            fragments<span>.</span>
          </Link>
          {isOwner ? (
            <Link to="/gate" className="alien-top-pill wall-gate-action inline-flex items-center">
              Manage wall
            </Link>
          ) : myUsername ? (
            <Link
              to="/$username"
              params={{ username: myUsername }}
              className="alien-top-pill inline-flex items-center"
            >
              My wall
            </Link>
          ) : (
            <button type="button" onClick={onShare} className="alien-top-pill inline-flex items-center">
              Share
            </button>
          )}
        </div>

        <section className="alien-hero">
          <div className="alien-avatar-wrap">
            <div className="alien-avatar">
              {isUfo && avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={`${name} profile picture`}
                  className="h-full w-full object-cover"
                />
              ) : (
                <AlienFace />
              )}
            </div>
            {isUfo && (
              <>
                <span className="alien-orbit" aria-hidden />
                <span className="alien-moon" aria-hidden />
              </>
            )}
          </div>
          {isUfo && <p className="alien-eyebrow">Signal received</p>}
          <h1>{name}</h1>
          <p className="alien-handle">@{username}</p>
          <p className="alien-bio">
            {bio?.trim() || "Leave something behind, signed or anonymous."}
          </p>

          {currently && <p className="alien-currently">{currently}</p>}
          <SocialLinks links={socialLinks} align="left" />

          <div className="alien-actions">
            {isOwner ? null : previewMode ? null : (
              <button
                type="button"
                onClick={onBegin}
                className="visitor-only preview-hide alien-btn alien-btn--primary"
              >
                Leave a fragment
              </button>
            )}
            {onSerendipity && (
              <button type="button" onClick={onSerendipity} className="alien-btn alien-btn--ghost">
                Surprise me
              </button>
            )}
            {(isOwner || myUsername) && (
              <button type="button" onClick={onShare} className="alien-btn alien-btn--ghost">
                Share
              </button>
            )}
          </div>
        </section>
      </div>
    </header>
  );
}
