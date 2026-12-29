import type { ReactNode } from "react";
import { GoogleMark } from "@/components/GoogleMark";

// The cute auth look Angelic picked: sunshine bubble top, pink sticker
// diary card, envelope with a heart seal. Signup and login share this
// shell so the two pages feel like one little app, not two forms.

const cuteFont = { fontFamily: "'Baloo 2', 'Nunito', system-ui, sans-serif" } as const;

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
  return (
    <div
      className="min-h-screen px-5 pb-8 pt-6 text-[#33261d] sm:flex sm:items-center sm:justify-center"
      style={{
        ...cuteFont,
        backgroundColor: "#ffeef3",
        backgroundImage: "radial-gradient(#ffd3df 2.2px, transparent 2.3px)",
        backgroundSize: "24px 24px",
      }}
    >
      <div className="mx-auto w-full max-w-[390px]">
        <p style={cuteFont} className="text-center text-[19px] font-extrabold">
          fragments<span className="text-[#ff7aa2]">.</span>
        </p>

        {/* Sunshine top with the bubble mascot */}
        <div className="relative mt-3.5 overflow-hidden rounded-[34px] bg-[#ffe45c] px-6 pb-10 pt-6">
          <h1 style={cuteFont} className="max-w-[190px] text-[33px] font-extrabold leading-[1.08] tracking-tight">
            {title} <span className="text-[#e75484]">{titleAccent}</span>
          </h1>
          <p className="mt-2 max-w-[175px] text-[14.5px] font-bold leading-snug text-[#6b5426]">
            {subtitle}
          </p>
          <span className="absolute bottom-5 left-6 h-3 w-3 rounded-full bg-white/55" />
          <span className="absolute bottom-9 left-12 h-[7px] w-[7px] rounded-full bg-white/55" />

          {/* Speech bubble mascot, original to Fragments */}
          <div className="absolute right-[22px] top-[30px] h-[92px] w-[104px] rotate-[5deg] rounded-[36px] rounded-bl-[10px] bg-white shadow-[0_7px_0_rgba(180,130,0,0.16)]">
            <span className="absolute left-3.5 top-[56%] h-[9px] w-[15px] rounded-full bg-[#ffb3c2]" />
            <span className="absolute right-3.5 top-[56%] h-[9px] w-[15px] rounded-full bg-[#ffb3c2]" />
            <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-center leading-none">
              <span className="flex justify-center gap-5">
                <span className="block h-[7px] w-[7px] rounded-full bg-[#33261d]" />
                <span className="block h-[7px] w-[7px] rounded-full bg-[#33261d]" />
              </span>
              <span className="mt-0.5 block text-[15px]">◡</span>
            </span>
          </div>

          {/* Envelope with heart seal, tucked at the bubble's corner */}
          <div className="absolute bottom-4 right-3.5 h-[46px] w-16 -rotate-[7deg] rounded-[14px] border-[3px] border-[#cdeef2] bg-white shadow-[0_6px_14px_rgba(120,80,0,0.14)]">
            <span
              className="absolute inset-0 rounded-[11px]"
              style={{
                background:
                  "linear-gradient(to bottom right, transparent 49%, #cdeef2 50%, transparent 51%), linear-gradient(to bottom left, transparent 49%, #cdeef2 50%, transparent 51%)",
              }}
            />
            <span className="absolute -right-[11px] -top-[13px] grid h-[30px] w-[30px] rotate-[10deg] place-items-center rounded-full border-[3px] border-white bg-[#ff8fab] text-sm text-white">
              ♥
            </span>
          </div>
        </div>

        {/* Pink sticker diary card */}
        <div className="relative -mt-4 rounded-[34px] bg-white px-6 pb-5 pt-6 shadow-[0_10px_30px_rgba(220,120,150,0.18)]">
          <span className="absolute -top-[13px] left-[34px] -rotate-3 rounded bg-[#b8ead9] px-4 py-1.5 text-xs font-extrabold text-[#23765d]">
            {tape}
          </span>
          {children}
        </div>

        {chips && (
          <div className="mt-4 flex justify-center gap-2">
            <span className="rounded-full bg-[#ffe3ec] px-3 py-[7px] text-xs font-extrabold text-[#c94f78]">
              signed notes
            </span>
            <span className="rounded-full bg-[#d9f3e7] px-3 py-[7px] text-xs font-extrabold text-[#23765d]">
              anonymous too
            </span>
            <span className="rounded-full bg-[#e6e2ff] px-3 py-[7px] text-xs font-extrabold text-[#6558c9]">
              polls
            </span>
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
      className="flex h-[54px] w-full items-center justify-center gap-2.5 rounded-full border-2 border-[#ffe0e9] bg-white text-base font-extrabold text-[#33261d] shadow-[0_3px_0_rgba(0,0,0,0.06)] transition hover:bg-[#fff5f8] disabled:opacity-60"
    >
      <GoogleMark className="h-5 w-5" />
      Continue with Google
    </button>
  );
}

export function CuteDivider({ children }: { children: ReactNode }) {
  return (
    <div className="mx-1 mb-0.5 mt-[15px] flex items-center gap-3 text-xs font-bold text-[#c39aa8]">
      <span className="h-px flex-1 bg-[#ffe0e9]" />
      {children}
      <span className="h-px flex-1 bg-[#ffe0e9]" />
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
  "h-[50px] w-full rounded-[18px] border-2 border-transparent bg-[#fff5f8] px-4 text-[15px] font-semibold text-[#33261d] outline-none placeholder:text-[#b7a79a] focus:border-[#ffb3c2]";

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
      className="mt-[19px] h-14 w-full rounded-full bg-[#ff7aa2] text-base font-extrabold text-white shadow-[0_5px_0_#e75484] transition hover:bg-[#ff6f97] disabled:opacity-60"
    >
      {children}
    </button>
  );
}
