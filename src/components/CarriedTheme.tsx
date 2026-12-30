import { themeDef } from "@/lib/themes";

// The theme a visitor fell for on somebody else's wall, shown
// back to them while they sign up and claim, so the promise is
// visible: your wall starts wearing this. A miniature wall in
// the theme's own CSS variables, same trick as the picker
// tiles. Renders nothing for an unknown theme.
export function CarriedThemeCard({ theme }: { theme: string | null }) {
  const def = theme ? themeDef(theme) : undefined;
  if (!def || def.retired) return null;
  return (
    <div className="mb-4 flex items-center gap-3 rounded-2xl border border-[#e0cdb2] bg-white p-3 text-left">
      <div
        data-theme={def.name}
        data-card-style={def.cardStyle}
        aria-hidden
        className="w-20 shrink-0 overflow-hidden rounded-xl"
      >
        <div
          className="h-16 p-1.5"
          style={{
            backgroundImage:
              "var(--gradient-aura), var(--gradient-sanctuary)",
            backgroundSize: "var(--wall-pattern-size, auto), auto",
          }}
        >
          <p
            className="truncate font-serif text-[11px] leading-tight"
            style={{ color: "var(--foreground)" }}
          >
            Your wall
          </p>
          <div
            className="frag-card mt-1 p-1"
            style={{
              background: "var(--frag-blush)",
              color: "var(--frag-foreground)",
              borderRadius: "var(--card-radius)",
            }}
          >
            <p className="truncate font-serif text-[9px] leading-snug">
              A kind word lives here
            </p>
          </div>
        </div>
      </div>
      <div className="min-w-0">
        <p className="text-sm font-bold leading-snug text-[#2b2135]">
          Your wall starts in {def.label}
        </p>
        <p className="mt-0.5 text-xs leading-snug text-[#8a6f62]">
          {def.blurb}. Change it any time in your gate.
        </p>
      </div>
    </div>
  );
}
