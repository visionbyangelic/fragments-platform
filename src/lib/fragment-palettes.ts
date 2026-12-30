// Fragment colour palettes (Angelic, 31 Dec 2026): the wall
// owner picks the palette in Manage wall, visitors no longer
// pick a colour in the composer, and every fragment on the
// wall wears the owner's palette. A palette is six card
// colours plus the ink that reads on them, written over the
// theme's --frag-* variables, so existing fragments change
// with the palette too. "theme" means no palette: the theme's
// own fragment colours stay.

export interface FragmentPalette {
  name: string;
  label: string;
  /** Six card colours, mapped onto blush, lavender, lilac,
      sky, mint and peach in that order. */
  colors: [string, string, string, string, string, string];
  ink: string;
}

export const FRAGMENT_PALETTES: FragmentPalette[] = [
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
  {
    name: "sunset",
    label: "Sunset",
    colors: ["#ffd9c0", "#ffc4a3", "#ffb59e", "#ff9e9e", "#f7c8d8", "#ffe3b3"],
    ink: "#4a2a1e",
  },
  {
    name: "ocean",
    label: "Ocean",
    colors: ["#d6f0f7", "#c3e6f5", "#d9e8ff", "#c8f2e4", "#e2f6ef", "#fdf0d5"],
    ink: "#1e3a44",
  },
  {
    name: "forest",
    label: "Forest",
    colors: ["#e6f2df", "#d8ecd2", "#eef3d8", "#d3e8dd", "#cfe6cf", "#f3ead2"],
    ink: "#24382a",
  },
  {
    name: "mono",
    label: "Mono",
    colors: ["#ffffff", "#f4f4f5", "#ececef", "#e2e2e6", "#d8d8de", "#f8f8f9"],
    ink: "#1c1c20",
  },
  {
    name: "jewel",
    label: "Jewel",
    colors: ["#4a1530", "#2e1a52", "#3d1450", "#123a52", "#0f3d2e", "#52300f"],
    ink: "#f5ecf2",
  },
];

export function fragmentPalette(name: string | undefined): FragmentPalette | null {
  return FRAGMENT_PALETTES.find((p) => p.name === name) ?? null;
}

/** The --frag-* variables a palette writes. Accent, muted and
    plain fragments follow the palette's edges so no card keeps
    a colour from outside it. Fully black stays black. */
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
    "--frag-foreground": palette.ink,
  };
}
