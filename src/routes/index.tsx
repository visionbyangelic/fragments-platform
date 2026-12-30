import { createFileRoute, Link } from "@tanstack/react-router";
import { useLayoutEffect, useState, type CSSProperties } from "react";
import { readOwnWallHint, useSession } from "@/hooks/use-session";
import { seoHead, SHARE_DESCRIPTION, SHARE_TITLE, SITE_DESCRIPTION, websiteJsonLd } from "@/lib/seo";
import {
  DesignNote,
  DesignStyle,
  INK,
  MINT,
  PAPER,
  PINK,
  POCKET,
  designFont,
  designHand,
  designHeavy,
} from "@/components/CuteAuth";

export const Route = createFileRoute("/")({
  head: () =>
    seoHead({
      title: "Fragments: one link for everything people want to tell you",
      description: SITE_DESCRIPTION,
      ogTitle: SHARE_TITLE,
      ogDescription: SHARE_DESCRIPTION,
      path: "/",
      keywords:
        "anonymous messages, message wall, ask me anything, anonymous questions, polls, quizzes, sealed notes, personal link",
      jsonLd: websiteJsonLd,
    }),
  component: Landing,
});

// The front page wears the design file Angelic sent on 30 Dec
// 2026 at its exact coordinates: yellow paper, three handwritten
// notes nudging once every four seconds, the magenta pocket with
// dashed stitching, then a second section below the scroll.

const bigButton: CSSProperties = {
  ...designHeavy,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  height: 52,
  borderRadius: 14,
  fontSize: 18,
  textDecoration: "none",
};

function Landing() {
  const { profile, user, initialised, profileStatus } = useSession();
  // The remembered own wall, read after mount so the first
  // client render matches the server paint. It lets the
  // corner link say "Your wall" before the profile fetch
  // lands, instead of flashing "Sign in" at a signed-in
  // owner and then swapping. The session check still has
  // the last word: a settled signed-out answer wins.
  const [hintUsername, setHintUsername] = useState<string | null>(null);
  useLayoutEffect(() => {
    setHintUsername(readOwnWallHint()?.username ?? null);
  }, []);
  const settledSignedOut = initialised && !user;
  const hintDead =
    settledSignedOut ||
    (user && (profileStatus === "none" || profileStatus === "error"));
  const wallUsername = profile?.username ?? (hintDead ? null : hintUsername);
  // Unknown is not signed out. Until the session answer is
  // trustworthy, the corner holds its space empty and the
  // big button is not yet a link, so neither can flash the
  // wrong destination at the person looking at it.
  const authKnown = initialised;
  const createTo = user ? "/gate" : "/signup";

  return (
    <div
      style={{
        height: "100dvh",
        overflowY: "auto",
        overscrollBehavior: "contain",
        background: PAPER,
      }}
    >
      <DesignStyle />
      <main
        style={{
          ...designFont,
          width: "min(390px, 100%)",
          margin: "0 auto",
          overflowX: "hidden",
          lineHeight: "normal",
          background: PAPER,
          color: INK,
        }}
      >
        <section style={{ position: "relative", height: 740 }}>
          <div
            style={{
              ...designHeavy,
              position: "absolute",
              left: 24,
              right: 24,
              top: 12,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              fontSize: 18,
            }}
          >
            Fragments
            {wallUsername ? (
              <Link
                to="/$username"
                params={{ username: wallUsername }}
                style={{ fontSize: 15, padding: "12px 0", color: INK, textDecoration: "underline" }}
              >
                Your wall
              </Link>
            ) : user && profileStatus === "none" ? (
              <Link
                to="/gate"
                style={{ fontSize: 15, padding: "12px 0", color: INK, textDecoration: "underline" }}
              >
                Finish setting up
              </Link>
            ) : settledSignedOut ? (
              <Link
                to="/login"
                style={{ fontSize: 15, padding: "12px 0", color: INK, textDecoration: "underline" }}
              >
                Sign in
              </Link>
            ) : (
              <span aria-hidden style={{ fontSize: 15, padding: "12px 0", minWidth: 58 }} />
            )}
          </div>
          <h1
            style={{
              ...designHeavy,
              position: "absolute",
              left: 24,
              right: 24,
              top: 70,
              margin: 0,
              fontSize: 46,
              lineHeight: 1,
              letterSpacing: -1.5,
            }}
          >
            People have things to tell you.
          </h1>
          <DesignNote left={22} top={218} width={164} rotate={-9} nudgeDelay={0}>
            you still owe me that story
          </DesignNote>
          <DesignNote left={206} top={208} width={164} rotate={8} bg={MINT} nudgeDelay={0.3}>
            okay but who is your favourite?
          </DesignNote>
          <DesignNote left={92} top={292} width={200} rotate={-2} bg={PINK} nudgeDelay={0.6}>
            proud of you. really.
          </DesignNote>
          <div
            style={{
              position: "absolute",
              left: 12,
              right: 12,
              top: 370,
              height: 350,
              background: POCKET,
              color: "#fff",
              borderRadius: "18px 18px 64px 64px",
              padding: 10,
            }}
          >
            <div
              style={{
                height: "100%",
                boxSizing: "border-box",
                border: "2px dashed rgba(255,255,255,.6)",
                borderRadius: "12px 12px 56px 56px",
                padding: "26px 22px",
                display: "flex",
                flexDirection: "column",
                gap: 14,
              }}
            >
              <p style={{ margin: "0 0 6px", fontSize: 18, lineHeight: 1.4 }}>
                One link, your wall. Friends leave kind words and questions. You read, answer and
                keep the ones you love.
              </p>
              {authKnown ? (
                <Link to={createTo} style={{ ...bigButton, background: PAPER, color: INK }}>
                  Create my wall
                </Link>
              ) : (
                <span aria-hidden style={{ ...bigButton, background: PAPER, color: INK }}>
                  Create my wall
                </span>
              )}
              {/* Preview mode, so a curious visitor cannot leave a
                  real fragment on Angelic's wall by accident. */}
              <a
                href="/angelic?preview=1"
                style={{
                  ...bigButton,
                  border: "2px solid #fff",
                  color: "#fff",
                  boxSizing: "border-box",
                }}
              >
                Preview a wall
              </a>
            </div>
          </div>
        </section>
        <section
          style={{
            padding: "8px 24px 48px",
            display: "flex",
            flexDirection: "column",
            gap: 14,
          }}
        >
          <h2 style={{ ...designHeavy, margin: 0, fontSize: 28, lineHeight: 1.1 }}>
            Your corner of the internet
          </h2>
          {[
            ["#fff", "Sign your name, or stay anonymous. Your choice."],
            [MINT, "Sealed notes that open on a date you pick."],
            [PINK, 'Polls, questions and a "how well do you know me?" quiz.'],
          ].map(([bg, text]) => (
            <div
              key={text}
              style={{
                ...designHand,
                background: bg,
                borderRadius: 6,
                padding: 18,
                fontSize: 22,
                lineHeight: 1.2,
              }}
            >
              {text}
            </div>
          ))}
          <a
            href="https://x.com/visionbyangelic"
            target="_blank"
            rel="noreferrer"
            style={{ ...bigButton, background: INK, color: "#fff" }}
          >
            Follow on X
          </a>
          <p
            style={{
              margin: "6px 0 0",
              textAlign: "center",
              fontSize: 13,
            }}
          >
            <Link to="/privacy" style={{ color: INK }}>
              Privacy
            </Link>
            {" · "}
            <Link to="/terms" style={{ color: INK }}>
              Terms
            </Link>
            {" · "}
            <Link to="/faq" style={{ color: INK }}>
              FAQ
            </Link>
          </p>
        </section>
      </main>
    </div>
  );
}
