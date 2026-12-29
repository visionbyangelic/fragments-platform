import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useSession } from "@/hooks/use-session";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Fragments: one link for everything people want to tell you" },
      {
        name: "description",
        content:
          "Share one link. People leave messages signed or anonymous, ask questions, vote in polls, take quizzes and seal notes for later. No account needed to write. You choose what goes public.",
      },
    ],
  }),
  component: Landing,
});

// The pocket front page. Notes tucked into a pocket, drag through
// them, tap one and it pops out as a paper note you can turn over.
// Nine colour worlds, one picked at random each visit, so opening
// the link never looks quite the same twice. Adult, playful, for
// everyone: the colour comes from the notes, not a mascot.

type Palette = {
  name: string;
  bg: string;
  bg2: string;
  ink: string;
  muted: string;
  accent: string;
  onAccent: string;
  pocket: string;
  pocket2: string;
  pocketInk: string;
  pocketMuted: string;
  card: string;
  line: string;
  notes: string[];
};

const PALETTES: Palette[] = [
  {
    name: "rich neutral",
    bg: "#e8ded2", bg2: "#d8c8b4", ink: "#2b2119", muted: "#6d5c4d",
    accent: "#8a4b2a", onAccent: "#fff8ec",
    pocket: "#4a382a", pocket2: "#38291e", pocketInk: "#f5eadc", pocketMuted: "#cbb493",
    card: "#fffdf8", line: "rgba(43,33,25,0.18)",
    notes: ["#fff8ec", "#e7d3b8", "#d9c2a3", "#efe4d2", "#cbb493", "#f3e7d3"],
  },
  {
    name: "deep teal",
    bg: "#0f3d3e", bg2: "#145052", ink: "#f3ead8", muted: "#b8cdc7",
    accent: "#d9a441", onAccent: "#2a1e05",
    pocket: "#082b2c", pocket2: "#062122", pocketInk: "#f3ead8", pocketMuted: "#9db8b0",
    card: "#f7ecd4", line: "rgba(243,234,216,0.28)",
    notes: ["#f7ecd4", "#d8e6da", "#e9d8ae", "#cfe0dc", "#f0dfc2", "#e2ecdf"],
  },
  {
    name: "navy coral",
    bg: "#16233f", bg2: "#1d3157", ink: "#f4efe6", muted: "#b7c2d6",
    accent: "#ff6b57", onAccent: "#33120a",
    pocket: "#0d1628", pocket2: "#0a1120", pocketInk: "#f4efe6", pocketMuted: "#93a5c4",
    card: "#fff6e8", line: "rgba(244,239,230,0.28)",
    notes: ["#fff6e8", "#ffd9cf", "#dbe6f5", "#f3e2c7", "#d7e8e2", "#f6e3da"],
  },
  {
    name: "forest cream",
    bg: "#e9e4d4", bg2: "#dfe5d2", ink: "#1e3325", muted: "#5d6f5f",
    accent: "#245c3a", onAccent: "#f2ecd9",
    pocket: "#1e4630", pocket2: "#163625", pocketInk: "#f2ecd9", pocketMuted: "#aec4ae",
    card: "#fffaf0", line: "rgba(30,51,37,0.18)",
    notes: ["#fffaf0", "#e3ecd8", "#f0dfbd", "#d8e4cf", "#efe6d2", "#e9efdc"],
  },
  {
    name: "charcoal amber",
    bg: "#232323", bg2: "#2e2a26", ink: "#f5ead6", muted: "#c2b6a4",
    accent: "#e8a33d", onAccent: "#2a1a05",
    pocket: "#171717", pocket2: "#101010", pocketInk: "#f5ead6", pocketMuted: "#a89a85",
    card: "#fff6e3", line: "rgba(245,234,214,0.28)",
    notes: ["#fff6e3", "#f0d9ae", "#e8e0d0", "#d9c8a8", "#efe4cf", "#e5d5b8"],
  },
  {
    name: "burgundy cream",
    bg: "#f1e6da", bg2: "#e8d8ce", ink: "#3d1f26", muted: "#7a5c60",
    accent: "#7c2438", onAccent: "#f6eadc",
    pocket: "#571c2b", pocket2: "#431523", pocketInk: "#f6eadc", pocketMuted: "#c9a3a8",
    card: "#fff8ec", line: "rgba(61,31,38,0.18)",
    notes: ["#fff8ec", "#efd9d2", "#e6d3bd", "#f2e4da", "#ddc8b8", "#f0dfd3"],
  },
  {
    name: "slate mint",
    bg: "#e6ebe9", bg2: "#d7e2de", ink: "#22313a", muted: "#5f737d",
    accent: "#177e70", onAccent: "#eef5f1",
    pocket: "#33454f", pocket2: "#273842", pocketInk: "#eef5f1", pocketMuted: "#a7bcc4",
    card: "#fffdf4", line: "rgba(34,49,58,0.18)",
    notes: ["#fffdf4", "#d9ece5", "#e2e8ec", "#f0e6cf", "#d4e6df", "#e6efe9"],
  },
  {
    name: "dark pocket",
    bg: "#191423", bg2: "#241b33", ink: "#f7efe3", muted: "#b9aec4",
    accent: "#ff7a66", onAccent: "#33120a",
    pocket: "#2a1f3d", pocket2: "#211832", pocketInk: "#f7efe3", pocketMuted: "#a99bbd",
    card: "#fffdf4", line: "rgba(247,239,227,0.28)",
    notes: ["#fffdf4", "#ffd7e0", "#ffe89a", "#cdeedd", "#d3e4fb", "#e7dcfb"],
  },
  {
    name: "pink diary",
    bg: "#ffeef3", bg2: "#fff5f8", ink: "#33261d", muted: "#9a8578",
    accent: "#e75484", onAccent: "#ffffff",
    pocket: "#ffe45c", pocket2: "#ffd94d", pocketInk: "#33261d", pocketMuted: "#6b5426",
    card: "#ffffff", line: "rgba(51,38,29,0.18)",
    notes: ["#ffffff", "#fff5f8", "#fff8d6", "#eaf7f0", "#eeeaff", "#ffeef3"],
  },
];

const SESSION_KEY = "fragments-landing-theme";

type Note = {
  tag: string;
  body: string;
  sig?: string;
  kind: "note" | "poll" | "sealed" | "quiz";
  back: string;
};

const NOTES: Note[] = [
  {
    tag: "Signed note",
    body: "You made the best part of my school days, and even after school you were still my guy.",
    sig: "- Faith",
    kind: "note",
    back: "written for Angelic, kept on her wall",
  },
  {
    tag: "Anonymous",
    body: "You make me nervous. I really admire you.",
    sig: "no name",
    kind: "note",
    back: "no name, still kept",
  },
  {
    tag: "Poll",
    body: "Should I cut my hair?",
    kind: "poll",
    back: "the people have voted",
  },
  {
    tag: "Sealed note",
    body: "Opens on your birthday.",
    sig: "sealed by Tobi",
    kind: "sealed",
    back: "sealed until the day",
  },
  {
    tag: "Quiz",
    body: "How well do you know me?",
    kind: "quiz",
    back: "answers stay on the wall",
  },
  {
    tag: "Question",
    body: "What is one thing you never told me?",
    sig: "ask anything",
    kind: "note",
    back: "asked, and answered",
  },
];

const serif = { fontFamily: "'Instrument Serif', Georgia, serif" } as const;
const hand = { fontFamily: "'Caveat', cursive" } as const;

function NoteFace({ note, large }: { note: Note; large?: boolean }) {
  return (
    <>
      <div
        className={`font-extrabold uppercase opacity-55 ${large ? "text-[11px] tracking-[0.14em]" : "text-[10px] tracking-[0.12em]"}`}
      >
        {note.tag}
      </div>
      {note.kind === "sealed" && (
        <div
          aria-hidden
          className={`grid place-items-center rounded-full bg-[#7c2438] text-[#f6eadc] ${large ? "my-4 h-16 w-16 text-[26px]" : "my-2.5 h-11 w-11 text-lg"}`}
          style={serif}
        >
          F
        </div>
      )}
      <p
        style={serif}
        className={large ? "mt-3 text-[27px] leading-[1.35]" : "mt-2 text-[19px] leading-[1.25]"}
      >
        {note.body}
      </p>
      {note.kind === "poll" && (
        <div className={large ? "mt-5" : "mt-3"}>
          {[
            ["Yes, do it", 68],
            ["Keep it", 32],
          ].map(([label, pct]) => (
            <div key={label as string} className={large ? "mb-3" : "mb-2"}>
              <div className="flex justify-between text-[13px] font-bold">
                <span>{label}</span>
                <span>{pct}%</span>
              </div>
              <div className="mt-1 h-[9px] overflow-hidden rounded-full bg-black/15">
                <div className="h-full rounded-full bg-black/70" style={{ width: `${pct}%` }} />
              </div>
            </div>
          ))}
        </div>
      )}
      {note.kind === "quiz" && (
        <div className={large ? "mt-5 flex gap-2" : "mt-3 flex flex-wrap gap-1.5"}>
          {["Very well", "Not yet"].map((o) => (
            <span
              key={o}
              className="rounded-full border-[1.5px] border-black/35 px-3.5 py-1.5 text-[13px] font-bold"
            >
              {o}
            </span>
          ))}
        </div>
      )}
      {note.sig && (
        <div
          style={hand}
          className={large ? "mt-6 text-[28px] opacity-80" : "mt-2 block text-[20px] opacity-75"}
        >
          {note.sig}
        </div>
      )}
    </>
  );
}

function Landing() {
  const { profile, user, loading } = useSession();
  // Navy coral is the server-rendered default; the real pick happens
  // before paint on the client, one random world per visit session.
  const [themeIdx, setThemeIdx] = useState(2);
  const [popped, setPopped] = useState<number | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const trackRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ startX: number; startOffset: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);

  useLayoutEffect(() => {
    try {
      const forced = new URLSearchParams(window.location.search).get("theme");
      const forcedIdx = PALETTES.findIndex((p) => p.name.replace(" ", "-") === forced);
      if (forcedIdx >= 0) {
        setThemeIdx(forcedIdx);
        return;
      }
      const saved = sessionStorage.getItem(SESSION_KEY);
      if (saved !== null && PALETTES[Number(saved)]) {
        setThemeIdx(Number(saved));
        return;
      }
      const pick = Math.floor(Math.random() * PALETTES.length);
      sessionStorage.setItem(SESSION_KEY, String(pick));
      setThemeIdx(pick);
    } catch {
      // Private mode storage can throw; the default world still works.
    }
  }, []);

  useEffect(() => {
    if (popped === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPopped(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [popped]);

  const theme = PALETTES[themeIdx];

  const clampOffset = (value: number) => {
    const track = trackRef.current;
    const strip = stripRef.current;
    if (!track || !strip) return Math.min(0, value);
    const max = Math.max(0, track.scrollWidth - strip.clientWidth);
    return Math.max(-max, Math.min(0, value));
  };

  const snapOffset = (value: number) => {
    const track = trackRef.current;
    const first = track?.firstElementChild as HTMLElement | null;
    if (!first) return clampOffset(value);
    // One note step: note width minus the overlap tucked under its
    // neighbour, so a flick lands a whole note at a time.
    const step = first.offsetWidth - 18;
    return clampOffset(Math.round(value / step) * step);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    dragRef.current = { startX: e.clientX, startOffset: offset, moved: false };
    setDragging(true);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = e.clientX - drag.startX;
    if (Math.abs(dx) > 6) drag.moved = true;
    if (drag.moved) setOffset(clampOffset(drag.startOffset + dx));
  };
  const endDrag = () => {
    const drag = dragRef.current;
    dragRef.current = null;
    setDragging(false);
    if (drag?.moved) {
      suppressClick.current = true;
      setOffset((o) => snapOffset(o));
    }
  };

  const openNote = (i: number) => {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    setFlipped(false);
    setPopped(i);
  };

  const navPill =
    "rounded-full px-4 py-2 text-sm font-bold transition active:scale-95";

  return (
    <div
      className="flex min-h-dvh flex-col overflow-x-clip transition-colors duration-500"
      style={{
        background: `linear-gradient(160deg, ${theme.bg}, ${theme.bg2})`,
        color: theme.ink,
        fontFamily: "'Inter', system-ui, sans-serif",
      }}
    >
      <style>{`
        @keyframes pk-pop { from { opacity: 0; transform: translateY(90px) scale(.78) rotate(-4deg); } to { opacity: 1; transform: translateY(0) scale(1) rotate(0); } }
        @keyframes pk-fade { from { opacity: 0; } to { opacity: 1; } }
        @keyframes pk-rise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
        .pk-rise { animation: pk-rise .55s ease-out both; }
        .pk-note { transition: transform .35s cubic-bezier(.2,.9,.3,1.2); }
        .pk-note:active { transform: rotate(0deg) translateY(-16px) !important; }
        @media (hover: hover) { .pk-note:hover { transform: rotate(0deg) translateY(-18px) !important; } }
        @media (prefers-reduced-motion: reduce) {
          .pk-rise, .pk-pop, .pk-fade { animation: none !important; }
          .pk-note, .pk-track, .pk-flip-inner { transition: none !important; }
        }
      `}</style>

      <div className="mx-auto w-full max-w-[1180px] px-5 sm:px-8">
        <header className="flex items-center justify-between pb-2 pt-5">
          <span className="text-[22px] font-extrabold tracking-tight">
            fragments<span style={{ color: theme.accent }}>.</span>
          </span>
          <nav className="flex items-center gap-2">
            {!loading && profile ? (
              <>
                <Link
                  to="/$username"
                  params={{ username: profile.username }}
                  className={navPill}
                  style={{ background: theme.card, color: "#2b2135" }}
                >
                  Your wall
                </Link>
                <Link
                  to="/gate"
                  className={navPill}
                  style={{ background: theme.accent, color: theme.onAccent }}
                >
                  Your gate
                </Link>
              </>
            ) : !loading && user ? (
              <Link
                to="/gate"
                className={navPill}
                style={{ background: theme.accent, color: theme.onAccent }}
              >
                Finish setting up
              </Link>
            ) : (
              <Link
                to="/login"
                className={navPill}
                style={{ background: theme.card, color: "#2b2135", border: `1.5px solid ${theme.line}` }}
              >
                Sign in
              </Link>
            )}
          </nav>
        </header>

        <section className="pk-rise max-w-[640px] pt-6 sm:pt-10">
          <h1 style={serif} className="text-[43px] font-normal leading-[1.02] sm:text-[64px] lg:text-[76px]">
            People have things
            <br />
            to <em style={{ color: theme.accent }}>tell you.</em>
          </h1>
          <p
            className="mb-5 mt-3.5 max-w-[440px] text-[15.5px] font-medium leading-[1.45] sm:text-[16.5px]"
            style={{ color: theme.muted }}
          >
            One link for notes, questions, polls and sealed notes.
          </p>
          <div className="flex gap-2.5">
            <Link
              to="/signup"
              className="flex-1 rounded-full px-4 py-3.5 text-center text-[15px] font-extrabold transition active:scale-95 sm:flex-none sm:px-6"
              style={{ background: theme.accent, color: theme.onAccent }}
            >
              Create my wall
            </Link>
            <Link
              to="/$username"
              params={{ username: "angelic" }}
              className="flex-1 rounded-full px-4 py-3.5 text-center text-[15px] font-extrabold transition active:scale-95 sm:flex-none sm:px-6"
              style={{ background: theme.card, color: "#2b2135", border: `1.5px solid ${theme.line}` }}
            >
              Preview wall
            </Link>
          </div>
        </section>
      </div>

      {/* The pocket: notes tucked in, drag through them, tap to pop. */}
      <section className="relative mt-auto pt-10">
        <div
          aria-hidden
          className="absolute left-1/2 top-3 z-30 -translate-x-1/2 whitespace-nowrap rounded-full px-4 py-2 text-[12.5px] font-bold shadow-lg"
          style={{ background: theme.card, color: "#2b2135", border: `1.5px solid ${theme.line}` }}
        >
          &harr; Drag the pocket &middot; tap a note
        </div>
        <div ref={stripRef} className="overflow-hidden pt-8">
          <div
            ref={trackRef}
            role="list"
            aria-label="Notes in the pocket"
            className="pk-track flex touch-pan-y select-none items-end px-5 sm:px-8"
            style={{
              transform: `translateX(${offset}px)`,
              transition: dragging ? "none" : "transform .45s cubic-bezier(.2,.9,.25,1)",
              cursor: dragging ? "grabbing" : "grab",
            }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            {NOTES.map((note, i) => (
              <button
                key={note.tag + i}
                type="button"
                role="listitem"
                onClick={() => openNote(i)}
                aria-label={`Open the ${note.tag.toLowerCase()}`}
                className="pk-note relative -mr-[18px] h-[218px] w-[172px] flex-none rounded-t-lg border border-b-0 border-black/10 px-4 pb-4 pt-[17px] text-left text-[#2b2135] shadow-[0_-12px_30px_rgba(0,0,0,0.18)] last:mr-5 sm:h-[252px] sm:w-[212px] sm:px-[18px] sm:pt-5"
                style={{
                  background: theme.notes[i % theme.notes.length],
                  transform: `rotate(${[-4, 2.5, -2, 3.5, -3, 2][i]}deg) translateY(${[14, 4, 18, 8, 16, 6][i]}px)`,
                  zIndex: i + 1,
                }}
              >
                <NoteFace note={note} />
              </button>
            ))}
          </div>
        </div>

        <div
          className="relative z-10 flex flex-wrap items-center justify-between gap-4 px-5 py-6 sm:px-8"
          style={{
            background: `linear-gradient(${theme.pocket}, ${theme.pocket2})`,
            color: theme.pocketInk,
            borderTop: `2px dashed ${theme.line}`,
          }}
        >
          <div>
            <p style={serif} className="text-[26px] leading-tight sm:text-[34px]">
              Your wall.{" "}
              <em style={{ textDecoration: `underline ${theme.accent} 3px`, textUnderlineOffset: "6px" }}>
                Your rules.
              </em>
            </p>
            <p className="mt-1.5 text-[13.5px] font-medium" style={{ color: theme.pocketMuted }}>
              You read everything first. Nothing goes public until you choose it.
            </p>
          </div>
          <Link
            to="/signup"
            className="rounded-full px-6 py-3.5 text-[15px] font-extrabold transition active:scale-95"
            style={{ background: theme.accent, color: theme.onAccent }}
          >
            Claim my link
          </Link>
        </div>

        <footer
          className="flex flex-wrap items-center justify-between gap-x-5 gap-y-1 px-5 py-4 text-[13px] font-bold sm:px-8"
          style={{ background: theme.pocket2, color: theme.pocketMuted }}
        >
          <span>myfragment.link/you</span>
          <span className="font-medium">
            today&rsquo;s colours: {theme.name} &middot; open again for another
          </span>
          <a
            href="https://x.com/Visionbyangelic"
            target="_blank"
            rel="noreferrer"
            className="transition active:scale-95"
            style={{ color: theme.pocketInk }}
          >
            @Visionbyangelic
          </a>
        </footer>
      </section>

      {popped !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={NOTES[popped].tag}
          className="pk-fade fixed inset-0 z-50 grid place-items-center p-5"
          style={{
            background: `radial-gradient(700px 500px at 50% 42%, ${theme.accent}40, rgba(10,8,14,0.88) 72%)`,
            animation: "pk-fade .25s ease-out both",
          }}
          onClick={() => setPopped(null)}
        >
          <div
            className="pk-pop w-[min(400px,92vw)]"
            style={{ animation: "pk-pop .45s cubic-bezier(.2,.9,.3,1.25) both", perspective: "1400px" }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-label="Turn the note over"
              className="pk-flip-inner relative block h-[min(540px,68dvh)] w-full text-left"
              style={{
                transformStyle: "preserve-3d",
                transform: flipped ? "rotateY(180deg)" : "rotateY(0deg)",
                transition: "transform .6s cubic-bezier(.35,.7,.3,1)",
              }}
              onClick={() => setFlipped((f) => !f)}
            >
              <span
                className="absolute inset-0 rounded-xl border border-black/10 px-8 py-9 text-[#2b2135] shadow-[0_40px_90px_rgba(0,0,0,0.35)]"
                style={{
                  background: theme.notes[popped % theme.notes.length],
                  backfaceVisibility: "hidden",
                  WebkitBackfaceVisibility: "hidden",
                  transform: "rotate(-1.2deg)",
                }}
              >
                <span
                  aria-hidden
                  className="absolute -top-3.5 left-1/2 h-7 w-[110px] -translate-x-1/2 -rotate-2 rounded-sm"
                  style={{ background: `${theme.accent}99` }}
                />
                <NoteFace note={NOTES[popped]} large />
                <span className="mt-8 flex gap-2">
                  {["❤️", "😂", "🫶"].map((r) => (
                    <span
                      key={r}
                      className="rounded-full bg-[#2b2135] px-4 py-2 text-[15px] text-white"
                    >
                      {r}
                    </span>
                  ))}
                </span>
              </span>
              <span
                className="absolute inset-0 flex flex-col items-center justify-center rounded-xl border border-black/10 px-8 py-9 text-center text-[#2b2135] shadow-[0_40px_90px_rgba(0,0,0,0.35)]"
                style={{
                  background: theme.notes[(popped + 3) % theme.notes.length],
                  backfaceVisibility: "hidden",
                  WebkitBackfaceVisibility: "hidden",
                  transform: "rotateY(180deg) rotate(1deg)",
                }}
              >
                <span
                  aria-hidden
                  className="absolute -top-3.5 left-1/2 h-7 w-[110px] -translate-x-1/2 -rotate-2 rounded-sm"
                  style={{ background: `${theme.accent}99` }}
                />
                <span style={hand} className="text-[34px] leading-[1.3]">
                  {NOTES[popped].back}
                </span>
                <span className="mt-4 text-[13px] font-bold uppercase tracking-[0.08em] opacity-55">
                  myfragment.link/angelic
                </span>
              </span>
            </button>
            <div className="mt-6 flex justify-center gap-3">
              <button
                type="button"
                onClick={() => setFlipped((f) => !f)}
                className="rounded-full px-6 py-3 text-sm font-bold transition active:scale-95"
                style={{ background: theme.card, color: "#2b2135" }}
              >
                Turn it over
              </button>
              <button
                type="button"
                onClick={() => setPopped(null)}
                className="rounded-full px-6 py-3 text-sm font-bold transition active:scale-95"
                style={{ background: theme.accent, color: theme.onAccent }}
              >
                Put it back
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
