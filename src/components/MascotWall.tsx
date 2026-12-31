import { Link } from "@tanstack/react-router";
import type { SocialLink, SocialPlatform } from "@/lib/social";

// Mascot themes (31 Dec 2026): Angelic's references built
// exactly as drawn. One shared shell (brand, scene, eyebrow,
// handwritten name, handle and count, bio card, social pills,
// big button, Surprise me) wearing five fixed scenes: Reef,
// Garden, Desk, Bakery and Camp. The mascot is the picture,
// fixed for everybody, so nobody uploads or changes it and
// no storage is spent. Name, handle, bio and social links
// are still the owner's own. Fragments Post is the first of
// the family and keeps its own header and finish.

export type MascotTheme =
  | "fragments-reef"
  | "fragments-garden"
  | "fragments-desk"
  | "fragments-bakery"
  | "fragments-camp";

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

const CONFIG: Record<
  MascotTheme,
  { brand: string; eyebrow: string; noun: string; nounOne: string; cta: string }
> = {
  "fragments-reef": {
    brand: "Fragments Reef",
    eyebrow: "Deep in thought",
    noun: "drops",
    nounOne: "drop",
    cta: "Drop a bubble",
  },
  "fragments-garden": {
    brand: "Fragments Garden",
    eyebrow: "In full bloom",
    noun: "petals",
    nounOne: "petal",
    cta: "Leave a petal",
  },
  "fragments-desk": {
    brand: "Fragments Desk",
    eyebrow: "Study break",
    noun: "notes",
    nounOne: "note",
    cta: "Pass me a note",
  },
  "fragments-bakery": {
    brand: "Fragments Bakery",
    eyebrow: "Freshly baked",
    noun: "treats",
    nounOne: "treat",
    cta: "Send something sweet",
  },
  "fragments-camp": {
    brand: "Fragments Camp",
    eyebrow: "Stories by the fire",
    noun: "stories",
    nounOne: "story",
    cta: "Add to the fire",
  },
};

export interface MascotHeaderProps {
  theme: MascotTheme;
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

function Face({ cx, cy, ink, cheek = "#f6a09a", cheekOffset = 38 }: { cx: number; cy: number; ink: string; cheek?: string; cheekOffset?: number }) {
  return (
    <g>
      <circle cx={cx - 22} cy={cy} r="8.5" fill={ink} />
      <circle cx={cx + 22} cy={cy} r="8.5" fill={ink} />
      <circle cx={cx - 19} cy={cy - 3} r="2.8" fill="#ffffff" />
      <circle cx={cx + 25} cy={cy - 3} r="2.8" fill="#ffffff" />
      <circle cx={cx - cheekOffset} cy={cy + 17} r="8.5" fill={cheek} />
      <circle cx={cx + cheekOffset} cy={cy + 17} r="8.5" fill={cheek} />
      <path
        d={`M${cx - 12} ${cy + 16} q12 12 24 0`}
        fill="none"
        stroke={ink}
        strokeWidth="4.5"
        strokeLinecap="round"
      />
    </g>
  );
}

function Fish({ x, y, flip = false }: { x: number; y: number; flip?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) ${flip ? "scale(-1 1)" : ""}`} className="mascot-drift">
      <path d="M-34 0 Q-8 -17 22 0 Q-8 17 -34 0 Z" fill="#f5a623" />
      <path d="M20 0 L42 -15 L42 15 Z" fill="#f5a623" />
      <circle cx="-20" cy="-3" r="4" fill="#123c55" />
    </g>
  );
}

function ReefScene() {
  return (
    <svg className="mascot-scene" viewBox="0 0 390 300" aria-hidden="true">
      <g fill="#ffffff" opacity="0.35">
        <circle cx="52" cy="66" r="17" />
        <circle cx="72" cy="34" r="9" />
        <circle cx="338" cy="150" r="15" />
        <circle cx="356" cy="118" r="8" />
      </g>
      <Fish x={52} y={168} flip />
      <Fish x={330} y={72} />
      <g className="mascot-bob" transform="translate(195 170) scale(0.96) translate(-195 -170)">
        <path
          d="M118 158 v-34 a77 77 0 0 1 154 0 v34 q-13 13 -26 0 q-13 13 -26 0 q-13 13 -25 0 q-13 13 -26 0 q-13 13 -25 0 q-13 13 -26 0 z"
          fill="#ffc7dd"
          stroke="#ffffff"
          strokeWidth="5"
          strokeLinejoin="round"
        />
        <Face cx={195} cy={112} ink="#3a2438" cheek="#ff9dbd" />
        <g fill="none" stroke="#ffb3d1" strokeWidth="11" strokeLinecap="round">
          <path d="M140 168 q-14 34 2 62 q14 26 2 48" />
          <path d="M176 172 q-14 34 2 62 q14 26 2 48" />
          <path d="M214 172 q14 34 -2 62 q-14 26 -2 48" />
          <path d="M250 168 q14 34 -2 62 q-14 26 -2 48" />
        </g>
      </g>
    </svg>
  );
}

function Blossom({ x, y, r }: { x: number; y: number; r: number }) {
  const petals = [0, 72, 144, 216, 288].map((deg) => {
    const rad = (deg * Math.PI) / 180;
    return { cx: x + Math.cos(rad) * r * 0.62, cy: y + Math.sin(rad) * r * 0.62 };
  });
  return (
    <g>
      {petals.map((p, i) => (
        <circle key={i} cx={p.cx} cy={p.cy} r={r * 0.58} fill="#ff9dbd" />
      ))}
      <circle cx={x} cy={y} r={r * 0.34} fill="#ffd166" />
    </g>
  );
}

function GardenScene() {
  return (
    <svg className="mascot-scene" viewBox="0 0 390 300" aria-hidden="true">
      <path d="M0 300 v-52 q120 -46 240 -14 q90 24 150 -16 v82 z" fill="#bfe3b4" />
      <path d="M390 34 Q320 52 268 84 Q226 110 196 104" fill="none" stroke="#7a4a35" strokeWidth="10" strokeLinecap="round" />
      <path d="M322 52 q14 26 4 48" fill="none" stroke="#7a4a35" strokeWidth="8" strokeLinecap="round" />
      <Blossom x={356} y={58} r={30} />
      <Blossom x={292} y={66} r={26} />
      <Blossom x={238} y={92} r={28} />
      <Blossom x={272} y={102} r={20} />
      <Blossom x={330} y={122} r={24} />
      <g className="mascot-drift">
        <Blossom x={56} y={84} r={15} />
        <Blossom x={40} y={172} r={14} />
        <Blossom x={104} y={138} r={11} />
      </g>
      <g className="mascot-bob" transform="translate(195 262) scale(1.1) translate(-195 -262)">
        <path
          d="M116 152 L102 76 L154 106 Q195 90 236 106 L288 76 L274 152 Q294 212 252 250 Q195 280 138 250 Q96 212 116 152 Z"
          fill="#ffffff"
          stroke="#7a2e4a"
          strokeWidth="5"
          strokeLinejoin="round"
        />
        <Face cx={195} cy={180} ink="#7a2e4a" cheek="#ffb3c9" />
        <Blossom x={250} y={112} r={17} />
      </g>
    </svg>
  );
}

function DeskScene() {
  return (
    <svg className="mascot-scene" viewBox="0 0 390 300" aria-hidden="true">
      <g transform="rotate(-6 84 84)">
        <rect x="30" y="38" width="108" height="92" rx="6" fill="#ffe08a" />
        <text x="84" y="92" textAnchor="middle" fontFamily="'Gochi Hand', cursive" fontSize="23" fill="#3d2c22">
          you got this
        </text>
      </g>
      <rect x="292" y="34" width="84" height="84" rx="6" fill="#bfe8d8" transform="rotate(5 334 76)" />
      {/* lamp */}
      <path d="M52 262 V176 L92 140" fill="none" stroke="#3d2c22" strokeWidth="7" strokeLinecap="round" />
      <path d="M86 118 L130 148 L94 170 Q80 142 86 118 Z" fill="#e2604c" stroke="#3d2c22" strokeWidth="4" strokeLinejoin="round" />
      <path d="M98 168 L172 262 L84 262 Z" fill="#ffedb8" opacity="0.55" />
      {/* mug */}
      <g className="mascot-bob" transform="translate(212 262) scale(0.94) translate(-212 -262)">
        <path d="M262 168 q34 4 30 34 q-4 28 -34 28" fill="none" stroke="#3d2c22" strokeWidth="9" />
        <rect x="156" y="118" width="112" height="144" rx="42" fill="#8fd0ae" stroke="#3d2c22" strokeWidth="5" />
        <Face cx={212} cy={182} ink="#3d2c22" cheek="#ffb3c9" />
        <g fill="none" stroke="#c9a68a" strokeWidth="7" strokeLinecap="round" className="mascot-steam">
          <path d="M188 96 q-10 -16 0 -30" />
          <path d="M228 96 q-10 -16 0 -30" />
        </g>
      </g>
      {/* books */}
      <g stroke="#3d2c22" strokeWidth="4">
        <rect x="296" y="228" width="76" height="34" fill="#7aa7e8" />
        <rect x="304" y="196" width="64" height="32" fill="#e2604c" />
        <rect x="298" y="164" width="72" height="32" fill="#ffe08a" />
      </g>
      <rect x="0" y="262" width="390" height="38" fill="#b07a4f" />
    </svg>
  );
}

function BakeryScene() {
  const scallops = Array.from({ length: 8 }, (_, i) => i);
  return (
    <svg className="mascot-scene mascot-scene--bakery" viewBox="0 0 390 300" aria-hidden="true">
      {scallops.map((i) => (
        <path
          key={i}
          d={`M${i * 49} 0 h49 v34 a24.5 24.5 0 0 1 -49 0 z`}
          fill={i % 2 === 0 ? "#ff9dbd" : "#fff6ea"}
        />
      ))}
      <g className="mascot-bob" transform="translate(195 262) scale(0.9) translate(-195 -262)">
        <circle cx="195" cy="96" r="17" fill="#d93a35" stroke="#5a3428" strokeWidth="4" />
        <path
          d="M104 262 v-86 q0 -62 91 -62 q91 0 91 62 v86 z"
          fill="#f7c873"
          stroke="#5a3428"
          strokeWidth="5"
          strokeLinejoin="round"
        />
        <path
          d="M104 176 q0 -62 91 -62 q91 0 91 62 q-15 18 -30 0 q-15 18 -31 0 q-15 18 -30 0 q-15 18 -30 0 q-15 18 -31 0 q-15 18 -30 0 z"
          fill="#ffa8c5"
          stroke="#5a3428"
          strokeWidth="5"
          strokeLinejoin="round"
        />
        <Face cx={195} cy={216} ink="#5a3428" cheek="#ff9dbd" />
      </g>
      {[66, 324].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy="234" r="26" fill="#eebd7d" stroke="#5a3428" strokeWidth="4" />
          <circle cx={cx - 12} cy="222" r="5" fill="#5a3428" />
          <circle cx={cx + 11} cy="242" r="5" fill="#5a3428" />
        </g>
      ))}
      <rect x="0" y="262" width="390" height="38" fill="#d9a05f" />
    </svg>
  );
}

function CampScene() {
  return (
    <svg className="mascot-scene" viewBox="0 0 390 300" aria-hidden="true">
      <g fill="#ffffff">
        <circle cx="34" cy="62" r="3" />
        <circle cx="92" cy="104" r="3" />
        <circle cx="150" cy="52" r="3" />
        <circle cx="238" cy="76" r="3" />
        <circle cx="282" cy="130" r="3" />
        <circle cx="368" cy="140" r="3" />
      </g>
      <path d="M338 44 a40 40 0 1 0 22 66 a32 32 0 1 1 -22 -66 z" fill="#ffe9a8" />
      <path d="M0 300 v-34 q195 -30 390 0 v34 z" fill="#274b3f" />
      <path d="M62 140 L104 266 H20 Z" fill="#2f6b52" />
      <path d="M330 150 L370 266 H290 Z" fill="#2f6b52" />
      <g className="mascot-flicker" transform="translate(195 282) scale(1.02) translate(-195 -244)">
        <path
          d="M195 84 q44 52 44 104 a44 44 0 1 1 -88 0 q0 -34 22 -58 q2 18 12 26 q-6 -40 10 -72 z"
          fill="#f0762e"
        />
        <path
          d="M195 140 q28 32 28 62 a28 28 0 1 1 -56 0 q0 -30 28 -62 z"
          fill="#ffd166"
        />
        <Face cx={195} cy={196} ink="#3a2438" cheek="#ff9d8a" cheekOffset={25} />
      </g>
      <g stroke="#8a5a34" strokeWidth="15" strokeLinecap="round">
        <path d="M146 252 L246 276" />
        <path d="M244 252 L144 276" />
      </g>
    </svg>
  );
}

const SCENES: Record<MascotTheme, () => React.JSX.Element> = {
  "fragments-reef": ReefScene,
  "fragments-garden": GardenScene,
  "fragments-desk": DeskScene,
  "fragments-bakery": BakeryScene,
  "fragments-camp": CampScene,
};

export function MascotHeader({
  theme,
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
}: MascotHeaderProps) {
  const config = CONFIG[theme];
  const Scene = SCENES[theme];
  const name = displayName.trim() || username;
  const currently = currentlyText?.trim()
    ? `${currentlyLabel?.trim() || "currently"} ${currentlyText.trim()}`
    : null;
  return (
    <header className="mascot-header relative shrink-0">
      <div className="mascot-hero">
        <div className="mascot-topbar mx-auto w-full max-w-[680px]">
          <Link to="/" aria-label="Fragments home" className="mascot-brand">
            {config.brand}
          </Link>
          {isOwner ? (
            <Link to="/gate" className="mascot-top-pill wall-gate-action">
              Manage wall
            </Link>
          ) : myUsername ? (
            <Link to="/$username" params={{ username: myUsername }} className="mascot-top-pill">
              My wall
            </Link>
          ) : (
            <Link to="/signup" search={{ theme }} className="mascot-top-pill">
              Create your wall
            </Link>
          )}
        </div>
        <Scene />
      </div>

      <div className="mascot-lower">
        <div className="mx-auto w-full max-w-[680px] px-4">
          <p className="mascot-eyebrow">{config.eyebrow}</p>
          <h1 className="mascot-name">{name}</h1>
          <p className="mascot-handle">
            @{username} &middot; {fragmentCount}{" "}
            {fragmentCount === 1 ? config.nounOne : config.noun}
          </p>

          <div className="mascot-bio-card">
            <p>
              {bio?.trim() ||
                "A living archive of memories, questions, little truths and kind words from the people who pass through. Leave something behind, signed or anonymous."}
            </p>
            {currently && <p className="mascot-currently">{currently}</p>}
          </div>

          {socialLinks && socialLinks.length > 0 && (
            <nav className="mascot-socials" aria-label="Find me elsewhere">
              {socialLinks.map((link) => (
                <a
                  key={link.platform + link.url}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mascot-social-pill"
                >
                  {SOCIAL_LABELS[link.platform]}
                </a>
              ))}
            </nav>
          )}

          <div className="mascot-actions">
            {!isOwner && !previewMode && (
              <button
                type="button"
                onClick={onBegin}
                className="visitor-only preview-hide mascot-cta"
              >
                {config.cta}
              </button>
            )}
            <div className="mascot-actions-row">
              {onSerendipity && (
                <button type="button" onClick={onSerendipity} className="mascot-ghost-pill">
                  <span aria-hidden="true">&#10022;</span> Surprise me
                </button>
              )}
              <button type="button" onClick={onShare} className="mascot-ghost-pill">
                Share profile
              </button>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
