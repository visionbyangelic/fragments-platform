// Fragment colour palettes (Angelic, 31 Dec 2026): the wall
// owner picks the palette in Manage wall, visitors no longer
// pick a colour in the composer, and every fragment on the
// wall wears the owner's palette. A palette is six card
// colours plus the ink that reads on them, written over the
// theme's --frag-* variables, so existing fragments change
// with the palette too. The picker is small on purpose
// (Angelic, 31 Dec 2026): None plus three presets, Black,
// Pastel and Candy. No custom colour picker. None means the
// theme's own fragment colours stay, exactly as designed.
// Simple Black and Simple White start coloured with Pastel
// (Angelic, 31 Dec 2026): a new wall, or an owner switching
// to either theme without a palette choice already saved,
// gets Pastel as the draft. An owner who picks None saves
// that choice explicitly, so the default never overrides it.
// Walls already on either theme with no palette saved keep
// None until their owner changes it.

// Only the plain, feed-like themes offer this choice
// (Angelic, 31 Dec 2026). The designed themes keep their own
// fragment colours exactly as they are, with no colour option
// in Manage wall and no saved palette repainting them.

export interface FragmentPalette {
  name: string;
  label: string;
  /** Six card colours, mapped onto blush, lavender, lilac,
      sky, mint and peach in that order. */
  colors: [string, string, string, string, string, string];
  ink: string;
  border?: string;
}

export const FRAGMENT_PALETTES: FragmentPalette[] = [
  {
    // Black is the earlier Simple Black card: dark grey,
    // not pure black (Angelic, 31 Dec 2026).
    name: "black",
    label: "Black",
    colors: ["#1c1c1c", "#1c1c1c", "#1c1c1c", "#1c1c1c", "#1c1c1c", "#1c1c1c"],
    ink: "#f5f5f5",
    border: "#2e2e2e",
  },
  {
    name: "pastel",
    label: "Pastel",
    colors: ["#ffe3ee", "#e7e0ff", "#f3e2ff", "#dff1ff", "#dcf7e8", "#ffe9d6"],
    ink: "#3d2b35",
  },
  {
    name: "candy",
    label: "Candy",
    colors: ["#ffb3d1", "#c4a6ff", "#f0a6ff", "#8fd8ff", "#8ff0c0", "#ffc38f"],
    ink: "#3a1f33",
  },
];

/** The only themes with a Fragment colours option. */
export const FRAGMENT_PALETTE_THEMES = [
  "simplicity",
  "simple-white",
  "timeline",
  "profile-grid",
  "alien",
  "ufo",
] as const;

export type FragmentPaletteTheme = (typeof FRAGMENT_PALETTE_THEMES)[number];

/** The coloured starting palette for Simple Black/White. */
export const DEFAULT_FRAGMENT_PALETTE = "pastel";

/** Saved when the owner deliberately picks None. Keeping it
    explicit separates that choice from an older wall that
    simply has no palette saved yet. */
export const NO_FRAGMENT_PALETTE = "none";

export function themeDefaultsToPastelFragments(
  theme: string | null | undefined,
): boolean {
  return theme === "simplicity" || theme === "simple-white";
}

export function themeAllowsFragmentPalette(
  theme: string | null | undefined,
): theme is FragmentPaletteTheme {
  return (FRAGMENT_PALETTE_THEMES as readonly string[]).includes(theme ?? "");
}

export function fragmentPalette(name: string | undefined): FragmentPalette | null {
  return FRAGMENT_PALETTES.find((p) => p.name === name) ?? null;
}

/** The --frag-* variables a palette writes. Accent, muted and
    plain fragments follow the palette's edges so no card keeps
    a colour from outside it. */
export function fragmentPaletteVars(palette: FragmentPalette): Record<string, string> {
  const [blush, lavender, lilac, sky, mint, peach] = palette.colors;
  return {
    "--frag-blush": blush,
    "--frag-lavender": lavender,
    "--frag-lilac": lilac,
    "--frag-sky": sky,
    "--frag-mint": mint,
    "--frag-peach": peach,
    "--frag-accent": lavender,
    "--frag-muted": sky,
    "--frag-plain": blush,
    "--frag-border": palette.border ?? "transparent",
    "--frag-foreground": palette.ink,
  };
}
