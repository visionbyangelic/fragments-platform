import {
  CUSTOM_THEME_NAME,
  LEGACY_THEMES,
  THEMES,
  THEME_CATEGORIES,
  type ThemeDef,
  type ThemeName,
} from "@/lib/themes";
import { buildCustomThemeVars, type CustomTheme } from "@/lib/custom-theme";
import { Check, Paintbrush, Search } from "lucide-react";
import { useMemo, useState, type CSSProperties } from "react";

interface Props {
  value: ThemeName;
  onChange: (theme: ThemeName) => void;
  /** The owner's own colours, for the Custom tile's preview. */
  customTheme: CustomTheme;
}

// One miniature wall, compact: the theme's real CSS variables
// behind a small fragment card, name underneath. Three across on
// a phone, so the whole gallery is a short scroll, not a trek.
function TileShell({
  label,
  blurb,
  selected,
  onClick,
  children,
}: {
  label: string;
  blurb: string;
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      aria-label={selected ? `${label}, current theme` : label}
      className={`group relative overflow-hidden rounded-2xl text-left ring-2 transition ${
        selected ? "ring-primary" : "ring-transparent hover:ring-border"
      }`}
    >
      <div className="pointer-events-none">{children}</div>
      <div className="flex items-center justify-between gap-1 bg-card px-2 py-1.5">
        <p className="min-w-0 truncate text-xs font-medium leading-tight">
          {label}
        </p>
        {selected && (
          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Check className="h-2.5 w-2.5" />
          </span>
        )}
      </div>
      <span className="sr-only">{blurb}</span>
      {selected && (
        <span className="absolute left-1.5 top-1.5 rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold text-primary-foreground shadow">
          Current
        </span>
      )}
    </button>
  );
}

function Preview({ name, cardStyle, vars }: { name: string; cardStyle?: string; vars?: CSSProperties }) {
  return (
    <div data-theme={name} data-card-style={cardStyle} style={vars}>
      <div
        className="h-[76px] p-2 sm:h-[92px]"
        style={{
          backgroundImage: "var(--gradient-aura), var(--gradient-sanctuary)",
          backgroundSize: "var(--wall-pattern-size, auto), auto",
        }}
      >
        <p
          className="truncate font-serif text-[13px] leading-tight"
          style={{ color: "var(--foreground)" }}
        >
          Your wall
        </p>
        <div
          className="frag-card mt-1.5 p-1.5"
          style={{
            background: "var(--frag-blush)",
            color: "var(--frag-foreground)",
            borderRadius: "var(--card-radius)",
          }}
        >
          <p className="truncate font-serif text-[11px] leading-snug">
            A kind word lives here
          </p>
        </div>
        <div
          className="mt-1.5 inline-block rounded-full px-2 py-0.5 text-[9px] font-medium"
          style={{
            background: "var(--primary)",
            color: "var(--primary-foreground)",
          }}
        >
          Leave a fragment
        </div>
      </div>
    </div>
  );
}

function ThemeTile({
  t,
  selected,
  onChange,
}: {
  t: ThemeDef;
  selected: boolean;
  onChange: (theme: ThemeName) => void;
}) {
  return (
    <TileShell
      label={t.label}
      blurb={t.blurb}
      selected={selected}
      onClick={() => onChange(t.name)}
    >
      <Preview name={t.name} cardStyle={t.cardStyle} />
    </TileShell>
  );
}

function CustomTile({
  selected,
  onChange,
  customTheme,
}: {
  selected: boolean;
  onChange: (theme: ThemeName) => void;
  customTheme: CustomTheme;
}) {
  const customVars = buildCustomThemeVars(customTheme).vars as CSSProperties;
  return (
    <TileShell
      label="Custom"
      blurb="Your colours, your wall"
      selected={selected}
      onClick={() => onChange(CUSTOM_THEME_NAME)}
    >
      <Preview name={CUSTOM_THEME_NAME} vars={customVars} />
    </TileShell>
  );
}

// The theme gallery, mobile first. Most people pick a theme on a
// phone, and the old gallery was a long scroll of tall tiles.
// Now: a sticky bar with search and category chips (New first,
// as Angelic ruled), a compact three-across grid, and the
// current theme marked wherever it sits. Retired lookalikes stay
// hidden except the wall's own current theme.
const ALL_THEMES: ThemeDef[] = [...THEMES, ...LEGACY_THEMES];

export function ThemePicker({ value, onChange, customTheme }: Props) {
  const [category, setCategory] = useState<string>("All");
  const [query, setQuery] = useState("");
  const visibleThemes = ALL_THEMES.filter((t) => !t.retired || t.name === value);
  const categories = useMemo(
    () =>
      THEME_CATEGORIES.filter((c) =>
        visibleThemes.some((t) => t.category === c),
      ),
    [visibleThemes],
  );
  const q = query.trim().toLowerCase();
  const shown = visibleThemes.filter(
    (t) =>
      (category === "All" || t.category === category) &&
      (!q ||
        t.label.toLowerCase().includes(q) ||
        t.blurb.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q)),
  );
  const showCustom =
    (category === "All" || category === "Your colours") &&
    (!q || "custom your colours".includes(q));
  const current = visibleThemes.find((t) => t.name === value);

  return (
    <div>
      <div className="sticky top-0 z-20 -mx-1 bg-background/95 px-1 pb-2 pt-1 backdrop-blur">
        <div className="flex items-center gap-2 rounded-full border border-border bg-card px-3.5">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search themes…"
            aria-label="Search themes"
            className="min-h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
          />
          {current && (
            <span className="shrink-0 text-[11px] text-muted-foreground">
              Now: <span className="font-semibold text-foreground">{current.label}</span>
            </span>
          )}
          {value === CUSTOM_THEME_NAME && (
            <span className="shrink-0 text-[11px] text-muted-foreground">
              Now: <span className="font-semibold text-foreground">Custom</span>
            </span>
          )}
        </div>
        <div
          className="mt-2 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          role="tablist"
          aria-label="Theme categories"
        >
          {["All", ...categories, "Your colours"].map((c) => (
            <button
              key={c}
              type="button"
              role="tab"
              aria-selected={category === c}
              onClick={() => setCategory(c)}
              className={`min-h-9 shrink-0 rounded-full px-3.5 text-[13px] font-medium transition ${
                category === c
                  ? "bg-primary text-primary-foreground"
                  : "border border-border bg-card text-foreground/75 hover:bg-secondary"
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {shown.length === 0 && !showCustom ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          No themes match that. Try another word.
        </p>
      ) : (
        <div className="grid grid-cols-3 gap-2 pt-2 sm:grid-cols-4 sm:gap-3">
          {shown.map((t) => (
            <ThemeTile
              key={t.name}
              t={t}
              selected={value === t.name}
              onChange={onChange}
            />
          ))}
          {showCustom && (
            <CustomTile
              selected={value === CUSTOM_THEME_NAME}
              onChange={onChange}
              customTheme={customTheme}
            />
          )}
        </div>
      )}
      <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
        <Paintbrush className="h-3.5 w-3.5" aria-hidden />
        Custom keeps your own three colours, at the end of the grid.
      </p>
    </div>
  );
}
