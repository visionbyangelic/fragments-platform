import { Sparkle } from "lucide-react";

// The little circle beside a signature. A signed fragment gets
// the first letter of the name on a soft colour picked from the
// name itself, so the same person always wears the same colour.
// Anonymous gets a quiet sparkle on grey instead of a fake
// initial. This replaces the empty placeholder circles some
// themes used to draw.
const PALETTE = [
  ["#f7c8d8", "#8a2a4d"],
  ["#d9c8f7", "#4d2a8a"],
  ["#c8ddf7", "#2a4d8a"],
  ["#c8f0dd", "#1f6b4a"],
  ["#f7e3c8", "#8a5a1f"],
  ["#f7c8c8", "#8a2a2a"],
  ["#c8f0f0", "#1f6b6b"],
  ["#e8f0c8", "#5a6b1f"],
] as const;

export function SenderMark({ name }: { name?: string | null }) {
  const clean = name?.trim() ?? "";
  const letter = clean.match(/[\p{L}\p{N}]/u)?.[0]?.toUpperCase();
  if (!clean || !letter || /^anonymous/i.test(clean)) {
    return (
      <span
        aria-hidden
        className="sender-mark inline-grid h-7 w-7 shrink-0 place-items-center rounded-full"
        style={{ background: "rgb(127 127 127 / 0.18)", color: "inherit" }}
      >
        <Sparkle className="h-3.5 w-3.5 opacity-60" />
      </span>
    );
  }
  let hash = 0;
  for (const ch of clean.toLowerCase()) hash = (hash * 31 + ch.codePointAt(0)!) >>> 0;
  const [bg, ink] = PALETTE[hash % PALETTE.length];
  return (
    <span
      aria-hidden
      className="sender-mark inline-grid h-7 w-7 shrink-0 place-items-center rounded-full text-[13px] font-bold not-italic"
      style={{ background: bg, color: ink }}
    >
      {letter}
    </span>
  );
}
