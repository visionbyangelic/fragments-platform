import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useSession } from "@/hooks/use-session";
import { PALETTES, pickNextThemeIdx } from "@/lib/palettes";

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
// Nine colour worlds, a new one picked at random on every load
// and refresh, never the same one twice in a row. Adult, playful, for
// everyone: the colour comes from the notes, not a mascot.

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
  // before paint on the client, fresh on every load and refresh.
  const [themeIdx, setThemeIdx] = useState(2);
  const [popped, setPopped] = useState<number | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  // The pocket nudges itself sideways until the first drag, so
  // people see it moves without a label telling them.
  const [hinting, setHinting] = useState(true);
  const trackRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ startX: number; startOffset: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);

  useLayoutEffect(() => {
    try {
      setThemeIdx(pickNextThemeIdx());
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
    // No pointer capture yet: capturing on touch-down retargets the
    // click to the track and the note button never receives its tap.
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = e.clientX - drag.startX;
    if (Math.abs(dx) > 6 && !drag.moved) {
      drag.moved = true;
      setHinting(false);
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    }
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
    setHinting(false);
    setFlipped(false);
    setPopped(i);
  };

  const navPill =
    "rounded-full px-4 py-2 text-sm font-bold transition active:scale-95";

  return (
    <div
      className="flex h-[100dvh] max-h-[100dvh] flex-col overflow-hidden [overscroll-behavior:none] [touch-action:pan-x]"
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
        .pk-rise { animation: pk-fade .4s ease-out both; }
        .pk-note { transition: transform .35s cubic-bezier(.2,.9,.3,1.2); }
        @keyframes pk-nudge {
          0%, 52%, 100% { transform: translateX(0); }
          68% { transform: translateX(-34px); }
          84% { transform: translateX(-6px); }
        }
        .pk-hint { animation: pk-nudge 3s ease-in-out .9s infinite; }
        .pk-note:active { transform: rotate(0deg) translateY(-16px) !important; }
        @media (hover: hover) { .pk-note:hover { transform: rotate(0deg) translateY(-18px) !important; } }
        @media (prefers-reduced-motion: reduce) {
          .pk-rise, .pk-pop, .pk-fade, .pk-hint { animation: none !important; }
          .pk-note, .pk-track, .pk-flip-inner { transition: none !important; }
        }
      `}</style>

      <div className="mx-auto w-full max-w-[1180px] shrink-0 px-5 sm:px-8">
        <header className="flex h-[56px] items-center justify-between pb-1 pt-4 sm:h-[68px] sm:pb-2 sm:pt-5">
          <span className="text-[22px] font-extrabold tracking-tight">
            fragments<span style={{ color: theme.accent }}>.</span>
          </span>
          <nav className="flex h-[40px] min-w-[104px] items-center justify-end gap-2">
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

        <section className="pk-rise max-w-[640px] pt-3 sm:pt-10 [contain:layout]">
          <h1 style={serif} className="h-[78px] text-[38px] font-normal leading-[1.02] sm:h-[131px] sm:text-[64px] lg:h-[155px] lg:text-[76px]">
            People have things
            <br />
            to <em style={{ color: theme.accent }}>tell you.</em>
          </h1>
          <p
            className="mb-4 mt-2.5 h-[45px] max-w-[440px] text-[15.5px] font-medium leading-[1.45] sm:mb-5 sm:mt-3.5 sm:h-[24px] sm:text-[16.5px]"
            style={{ color: theme.muted }}
          >
            One link for notes, questions, polls and sealed notes.
          </p>
          <div className="flex h-[48px] gap-2.5 sm:h-[50px]">
            <Link
              to="/signup"
              className="flex-1 rounded-full px-4 py-3.5 text-center text-[15px] font-extrabold transition active:scale-95 sm:flex-none sm:px-6"
              style={{ background: theme.accent, color: theme.onAccent }}
            >
              Create my wall
            </Link>
            {/* The preview is a real wall wearing preview mode:
                it shows exactly what a wall looks like, but the
                send box is replaced with a claim invitation, so
                a curious visitor cannot leave a real fragment
                on Angelic's wall by accident. */}
            <a
              href="/angelic?preview=1"
              className="flex-1 rounded-full px-4 py-3.5 text-center text-[15px] font-extrabold transition active:scale-95 sm:flex-none sm:px-6"
              style={{ background: theme.card, color: "#2b2135", border: `1.5px solid ${theme.line}` }}
            >
              Preview wall
            </a>
          </div>
        </section>
      </div>

      {/* The pocket: notes tucked in, drag through them, tap to pop. */}
      <section className="relative mt-auto flex min-h-0 flex-1 flex-col pt-4 sm:pt-6">
        <div ref={stripRef} className="min-h-[140px] flex-1 overflow-hidden pt-3 sm:pt-4">
          <div
            ref={trackRef}
            role="list"
            aria-label="Notes in the pocket"
            className={`pk-track flex h-full touch-pan-x select-none items-end px-5 sm:px-8 ${hinting && !dragging ? "pk-hint" : ""}`}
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
                className="pk-note relative -mr-[18px] h-[min(288px,100%)] w-[172px] flex-none rounded-t-lg border border-b-0 border-black/10 px-4 pb-4 pt-[17px] text-left text-[#2b2135] shadow-[0_-12px_30px_rgba(0,0,0,0.18)] last:mr-5 sm:h-[min(300px,100%)] sm:w-[212px] sm:px-[18px] sm:pt-5"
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
          className="relative z-10 flex shrink-0 items-center justify-between gap-3 px-5 py-3.5 sm:flex-wrap sm:gap-4 sm:px-8 sm:py-6"
          style={{
            background: `linear-gradient(${theme.pocket}, ${theme.pocket2})`,
            color: theme.pocketInk,
            borderTop: `2px dashed ${theme.line}`,
          }}
        >
          <div>
            <p style={serif} className="text-[24px] leading-tight sm:text-[34px]">
              Your wall.{" "}
              <em style={{ textDecoration: `underline ${theme.accent} 3px`, textUnderlineOffset: "6px" }}>
                Your rules.
              </em>
            </p>
            <p className="mt-1.5 text-[13.5px] font-medium" style={{ color: theme.pocketMuted }}>
              Turn on approve-first and nothing goes public until you choose it.
            </p>
          </div>
          <Link
            to="/signup"
            className="shrink-0 rounded-full px-4 py-2.5 text-[14px] font-extrabold transition active:scale-95 sm:px-6 sm:py-3.5 sm:text-[15px]"
            style={{ background: theme.accent, color: theme.onAccent }}
          >
            Claim my link
          </Link>
        </div>

        <footer
          className="flex min-h-[42px] shrink-0 flex-wrap items-center justify-between gap-x-5 gap-y-1 px-5 py-2 text-[13px] font-bold sm:min-h-[49px] sm:px-8"
          style={{ background: theme.pocket2, color: theme.pocketMuted }}
        >
          <span>myfragment.link/you</span>
          <nav className="flex items-center gap-x-4" aria-label="Fragments pages">
            <Link to="/privacy" className="transition active:scale-95 hover:underline" style={{ color: theme.pocketInk }}>
              Privacy
            </Link>
            <Link to="/terms" className="transition active:scale-95 hover:underline" style={{ color: theme.pocketInk }}>
              Terms
            </Link>
            <Link to="/faq" className="transition active:scale-95 hover:underline" style={{ color: theme.pocketInk }}>
              FAQ
            </Link>
          </nav>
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
            className="pk-pop w-[min(360px,92vw)]"
            style={{ animation: "pk-pop .45s cubic-bezier(.2,.9,.3,1.25) both", perspective: "1400px" }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-label="Turn the note over"
              className="pk-flip-inner relative block w-full text-left"
              style={{
                transformStyle: "preserve-3d",
                transform: flipped ? "rotateY(180deg)" : "rotateY(0deg)",
                transition: "transform .6s cubic-bezier(.35,.7,.3,1)",
              }}
              onClick={() => setFlipped((f) => !f)}
            >
              <span
                className="relative flex max-h-[calc(100dvh-150px)] flex-col overflow-y-auto rounded-xl border border-black/10 px-7 py-7 text-[#2b2135] shadow-[0_40px_90px_rgba(0,0,0,0.35)]"
                style={{
                  background: theme.notes[popped % theme.notes.length],
                  backfaceVisibility: "hidden",
                  WebkitBackfaceVisibility: "hidden",
                  transform: "rotate(-1.2deg)",
                }}
              >
                <span
                  aria-hidden
                  className="absolute -top-1 left-1/2 z-10 h-6 w-[100px] -translate-x-1/2 -rotate-2 rounded-sm"
                  style={{ background: `${theme.accent}99` }}
                />
                <NoteFace note={NOTES[popped]} large />
                <span aria-hidden className="h-6 shrink-0" />
                <span className="mt-auto flex gap-2 border-t border-black/10 pt-4">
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
                className="absolute inset-0 flex flex-col items-center justify-center rounded-xl border border-black/10 px-7 py-7 text-center text-[#2b2135] shadow-[0_40px_90px_rgba(0,0,0,0.35)]"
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
