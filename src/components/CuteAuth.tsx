import { useLayoutEffect, useState, type CSSProperties, type ReactNode } from "react";
import { GoogleMark } from "@/components/GoogleMark";
import { PALETTES, inheritedThemeIdx } from "@/lib/palettes";

// Signup and login wear whichever of the nine rotating colour
// worlds the landing last showed, so arriving here feels like the
// same place. The bubble mascot stays, smaller: adult and playful,
// no hearts, no kids copy.

const authFont = { fontFamily: "'Baloo 2', 'Nunito', system-ui, sans-serif" } as const;

export function CuteAuthShell({
  title,
  titleAccent,
  subtitle,
  tape,
  children,
  chips,
}: {
  title: string;
  titleAccent: string;
  subtitle: string;
  tape: string;
  children: ReactNode;
  chips?: boolean;
}) {
  // Navy coral until the inherited world is read before paint.
  const [themeIdx, setThemeIdx] = useState(2);
  useLayoutEffect(() => {
    try {
      setThemeIdx(inheritedThemeIdx());
    } catch {
      // Private mode storage can throw; the default world still works.
    }
  }, []);
  const theme = PALETTES[themeIdx];

  return (
    <div
      className="min-h-dvh px-5 pb-8 pt-6 transition-colors duration-500 sm:flex sm:items-center sm:justify-center"
      style={
        {
          ...authFont,
          background: `linear-gradient(160deg, ${theme.bg}, ${theme.bg2})`,
          color: theme.ink,
          "--auth-accent": theme.accent,
          "--auth-on-accent": theme.onAccent,
          "--auth-card": theme.card,
          "--auth-input": theme.notes[2],
          "--auth-line": theme.line,
        } as CSSProperties
      }
    >
      <div className="mx-auto w-full max-w-[390px]">
        <p style={authFont} className="text-center text-[19px] font-extrabold">
          fragments<span style={{ color: theme.accent }}>.</span>
        </p>

        {/* Pocket-colour top with the small bubble mascot */}
        <div
          className="relative mt-3.5 overflow-hidden rounded-[30px] px-6 pb-9 pt-6"
          style={{ background: `linear-gradient(${theme.pocket}, ${theme.pocket2})`, color: theme.pocketInk }}
        >
          <h1 style={authFont} className="max-w-[205px] text-[30px] font-extrabold leading-[1.08] tracking-tight">
            {title} <span style={{ color: theme.accent }}>{titleAccent}</span>
          </h1>
          <p className="mt-2 max-w-[190px] text-[14px] font-bold leading-snug" style={{ color: theme.pocketMuted }}>
            {subtitle}
          </p>
          <span className="absolute bottom-5 left-6 h-2.5 w-2.5 rounded-full bg-white/40" />
          <span className="absolute bottom-9 left-12 h-[6px] w-[6px] rounded-full bg-white/40" />

          {/* Speech bubble mascot, original to Fragments, kept small */}
          <div
            className="absolute right-[26px] top-[34px] h-[62px] w-[72px] rotate-[5deg] rounded-[26px] rounded-bl-[8px] shadow-[0_6px_0_rgba(0,0,0,0.14)]"
            style={{ background: theme.card }}
          >
            <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-center leading-none">
              <span className="flex justify-center gap-4">
                <span className="block h-[6px] w-[6px] rounded-full bg-[#33261d]" />
                <span className="block h-[6px] w-[6px] rounded-full bg-[#33261d]" />
              </span>
              <span className="mt-0.5 block text-[13px] text-[#33261d]">◡</span>
            </span>
          </div>

          {/* Envelope tucked at the bubble's corner, plain seal */}
          <div
            className="absolute bottom-4 right-4 h-[36px] w-[50px] -rotate-[7deg] rounded-[11px] border-[3px] shadow-[0_6px_14px_rgba(0,0,0,0.16)]"
            style={{ background: theme.notes[1], borderColor: theme.notes[3] }}
          >
            <span
              className="absolute inset-0 rounded-[8px]"
              style={{
                background: `linear-gradient(to bottom right, transparent 49%, ${theme.notes[3]} 50%, transparent 51%), linear-gradient(to bottom left, transparent 49%, ${theme.notes[3]} 50%, transparent 51%)`,
              }}
            />
            <span
              className="absolute -right-[9px] -top-[10px] grid h-[22px] w-[22px] rotate-[10deg] place-items-center rounded-full border-[3px] text-[10px] font-extrabold"
              style={{ background: theme.accent, color: theme.onAccent, borderColor: theme.pocket }}
            >
              F
            </span>
          </div>
        </div>

        {/* Form card in the theme's paper colour */}
        <div
          className="relative -mt-4 rounded-[30px] px-6 pb-5 pt-6 text-[#2b2135] shadow-[0_10px_30px_rgba(0,0,0,0.18)]"
          style={{ background: theme.card }}
        >
          <span
            className="absolute -top-[12px] left-[34px] -rotate-3 rounded px-3.5 py-1.5 text-xs font-extrabold"
            style={{ background: theme.notes[3], color: "#2b2135" }}
          >
            {tape}
          </span>
          {children}
        </div>

        {chips && (
          <div className="mt-4 flex justify-center gap-2">
            {["signed notes", "anonymous too", "polls"].map((label, i) => (
              <span
                key={label}
                className="rounded-full px-3 py-[7px] text-xs font-extrabold text-[#2b2135]"
                style={{ background: theme.notes[i + 1] }}
              >
                {label}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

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
      className="flex h-[54px] w-full items-center justify-center gap-2.5 rounded-full border-2 bg-white text-base font-extrabold text-[#33261d] shadow-[0_3px_0_rgba(0,0,0,0.06)] transition disabled:opacity-60"
      style={{ borderColor: "var(--auth-input)" }}
    >
      <GoogleMark className="h-5 w-5" />
      Continue with Google
    </button>
  );
}

export function CuteDivider({ children }: { children: ReactNode }) {
  return (
    <div className="mx-1 mb-0.5 mt-[15px] flex items-center gap-3 text-xs font-bold text-[#8a7a72]">
      <span className="h-px flex-1" style={{ background: "var(--auth-input)" }} />
      {children}
      <span className="h-px flex-1" style={{ background: "var(--auth-input)" }} />
    </div>
  );
}

export function CuteField({
  id,
  label,
  children,
}: {
  id: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="mx-1 mb-1.5 mt-3 block text-[13px] font-extrabold">
        {label}
      </label>
      {children}
    </div>
  );
}

export const cuteInputClass =
  "h-[50px] w-full rounded-[18px] border-2 border-transparent bg-[var(--auth-input)] px-4 text-[15px] font-semibold text-[#33261d] outline-none placeholder:text-[#9a8a7d] focus:border-[var(--auth-accent)]";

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
      className="mt-[19px] h-14 w-full rounded-full text-base font-extrabold shadow-[0_5px_0_rgba(0,0,0,0.18)] transition disabled:opacity-60"
      style={{ background: "var(--auth-accent)", color: "var(--auth-on-accent)" }}
    >
      {children}
    </button>
  );
}
