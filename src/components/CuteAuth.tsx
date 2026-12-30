import type { CSSProperties, ReactNode } from "react";
import { Link } from "@tanstack/react-router";

// Landing, signup and login wear the design file Angelic sent on
// 30 Dec 2026 (fragments-design.html), rebuilt at its exact
// coordinates: yellow paper, plum ink, handwritten notes, and the
// magenta pocket with dashed stitching. The canvas is 390 wide;
// signup and login are 844 tall with the pocket running off the
// bottom, the landing scrolls past its 740 hero into a second
// section. Fixed colours, same for everyone every time.

export const PAPER = "#FFE7A3";
export const POCKET = "#A91458";
export const INK = "#2A1430";
export const MINT = "#BFE8D4";
export const PINK = "#FFC4DA";

export const designFont: CSSProperties = {
  fontFamily: "'Bricolage Grotesque', sans-serif",
  fontWeight: 500,
};
export const designHeavy: CSSProperties = {
  fontFamily: "'Bricolage Grotesque', sans-serif",
  fontWeight: 800,
};
export const designHand: CSSProperties = {
  fontFamily: "'Gochi Hand', cursive",
};

// Self-hosted copies of the two families the design names, so the
// first paint already wears them. The nudge is the design's own:
// notes hop once every four seconds, staggered by delay, and sit
// still for anyone who asked their phone for less motion.
const DESIGN_CSS = `
@font-face{font-family:'Bricolage Grotesque';font-style:normal;font-weight:200 800;font-display:swap;src:url('/fonts/bricolage-grotesque.woff2') format('woff2')}
@font-face{font-family:'Gochi Hand';font-style:normal;font-weight:400;font-display:swap;src:url('/fonts/gochi-hand.woff2') format('woff2')}
@keyframes frag-nudge{0%,88%,100%{translate:0 0}94%{translate:0 -8px}}
.frag-nudge{animation:frag-nudge 4s ease-in-out infinite}
@media (prefers-reduced-motion:reduce){.frag-nudge{animation:none}}
.frag-auth input::placeholder{color:#6F5C74}
.frag-auth a{color:#fff}
.frag-auth a:hover{color:#FFE7A3}
`;

export function DesignStyle() {
  return <style>{DESIGN_CSS}</style>;
}

// One handwritten note card, placed exactly where the design puts
// it. Rotation uses the CSS rotate property, not transform, so
// the nudge translate never fights it.
export function DesignNote({
  children,
  bg = "#fff",
  left,
  top,
  width,
  rotate,
  nudgeDelay,
  paddingBottom = 34,
}: {
  children: ReactNode;
  bg?: string;
  left: number;
  top: number;
  width: number;
  rotate: number;
  nudgeDelay?: number;
  paddingBottom?: number;
}) {
  return (
    <div
      className={nudgeDelay !== undefined ? "frag-nudge" : undefined}
      style={{
        ...designHand,
        position: "absolute",
        left,
        top,
        width,
        boxSizing: "border-box",
        rotate: `${rotate}deg`,
        animationDelay:
          nudgeDelay !== undefined ? `${nudgeDelay}s` : undefined,
        background: bg,
        color: INK,
        padding: `12px 14px ${paddingBottom}px`,
        borderRadius: 6,
        boxShadow: "0 3px 0 rgba(42,20,48,.18)",
        fontSize: 20,
        lineHeight: 1.15,
      }}
    >
      {children}
    </div>
  );
}

export function CuteAuthShell({
  title,
  variant,
  previewName,
  children,
}: {
  title: string;
  variant: "signup" | "login";
  previewName?: string;
  children: ReactNode;
}) {
  return (
    <div
      className="frag-auth"
      style={{
        // The one and only scroller on this page. The canvas
        // below is 844 tall, so on a shorter screen (or with
        // the keyboard up) the whole design scrolls as one
        // piece, pocket included, instead of the pocket
        // trapping the drag in its own little scroll box.
        height: "100dvh",
        overflowY: "auto",
        overflowX: "clip",
        overscrollBehavior: "contain",
        background: PAPER,
      }}
    >
      <DesignStyle />
      <main
        style={{
          ...designFont,
          position: "relative",
          width: "min(390px, 100%)",
          height: "max(844px, 100dvh)",
          margin: "0 auto",
          // Visible, not hidden: when the forgot-password or
          // resend box opens, the pocket grows past the canvas
          // and the page scroller above must be able to reach
          // it. At 844 nothing moves; the pocket still runs
          // off the bottom exactly as drawn.
          overflow: "visible",
          lineHeight: "normal",
          background: PAPER,
          color: INK,
        }}
      >
        <Link
          to="/"
          style={{
            ...designHeavy,
            position: "absolute",
            left: 24,
            top: 20,
            fontSize: 18,
            color: INK,
            textDecoration: "none",
          }}
        >
          Fragments
        </Link>
        <h1
          style={{
            ...designHeavy,
            position: "absolute",
            left: 24,
            right: 24,
            top: 52,
            margin: 0,
            fontSize: 34,
            lineHeight: 1.02,
            letterSpacing: -1,
          }}
        >
          {title}
        </h1>

        {variant === "signup" ? (
          <DesignNote left={34} top={140} width={322} rotate={-4} paddingBottom={40}>
            myfragment.link/
            <br />
            <b>{previewName || "yourname"}</b>
          </DesignNote>
        ) : (
          <>
            <DesignNote left={22} top={200} width={160} rotate={-9} paddingBottom={40}>
              you still owe me that story
            </DesignNote>
            <DesignNote left={208} top={190} width={160} rotate={8} bg={MINT} paddingBottom={40}>
              okay but who is your favourite?
            </DesignNote>
            <DesignNote left={112} top={262} width={170} rotate={2} bg={PINK} paddingBottom={40}>
              proud of you. really.
            </DesignNote>
          </>
        )}

        {/* The pocket, running off the bottom edge exactly as
            drawn: at least tall enough to end 30px past the
            canvas, and taller when extra boxes (forgot
            password, resend) open below the form. It never
            scrolls on its own; dragging anywhere on it
            scrolls the page. */}
        <div
          style={{
            position: "absolute",
            left: 12,
            right: 12,
            top: variant === "signup" ? 212 : 360,
            minHeight: `calc(max(844px, 100dvh) - ${
              (variant === "signup" ? 212 : 360) - 30
            }px)`,
            background: POCKET,
            color: "#fff",
            borderRadius: "18px 18px 56px 56px",
            padding: 10,
            boxSizing: "border-box",
          }}
        >
          <div
            style={{
              minHeight: `calc(max(844px, 100dvh) - ${
                (variant === "signup" ? 212 : 360) - 10
              }px)`,
              boxSizing: "border-box",
              border: "2px dashed rgba(255,255,255,.6)",
              borderRadius: "12px 12px 48px 48px",
              padding: "16px 18px",
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}

const buttonBase: CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  height: 46,
  border: 0,
  borderRadius: 12,
  padding: "0 14px",
  fontFamily: "'Bricolage Grotesque', sans-serif",
  fontWeight: 500,
  fontSize: 16,
  background: "#fff",
  color: INK,
  flexShrink: 0,
};

export function CuteGoogleButton({
  onClick,
  disabled,
}: {
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      style={{
        ...buttonBase,
        ...designHeavy,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 10,
        minHeight: 48,
        cursor: "pointer",
        opacity: disabled ? 0.6 : 1,
      }}
    >
      Continue with Google
    </button>
  );
}

export function CuteDivider({ children }: { children: ReactNode }) {
  return (
    <div style={{ textAlign: "center", fontSize: 13, flexShrink: 0 }}>
      {children}
    </div>
  );
}

export function CuteField({
  id,
  label,
  status,
  children,
}: {
  id: string;
  label: string;
  status?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 4,
        flexShrink: 0,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
          gap: 8,
        }}
      >
        <label htmlFor={id} style={{ fontSize: 14 }}>
          {label}
        </label>
        {status ? (
          <span style={{ fontSize: 11, color: "rgba(255,255,255,.85)" }}>
            {status}
          </span>
        ) : null}
      </div>
      {children}
    </div>
  );
}

export const cuteInputStyle: CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  height: 46,
  border: 0,
  borderRadius: 12,
  padding: "0 14px",
  fontFamily: "'Bricolage Grotesque', sans-serif",
  fontWeight: 500,
  fontSize: 16,
  background: "#fff",
  color: INK,
  outline: "none",
};

export function CuteSubmit({
  children,
  disabled,
}: {
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="submit"
      disabled={disabled}
      style={{
        ...buttonBase,
        ...designHeavy,
        height: 52,
        background: INK,
        color: "#fff",
        fontSize: 18,
        cursor: "pointer",
        opacity: disabled ? 0.6 : 1,
      }}
    >
      {children}
    </button>
  );
}

export const cuteLinkStyle: CSSProperties = { color: "#fff" };
