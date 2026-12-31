// Fonts load per theme, not all eighteen on every page.
// A visitor on one wall needs that wall's faces plus the site
// base (Inter body, Cormorant serif, Caveat handwriting on the
// landing). The theme editor loads the full set when it opens,
// because its previews wear every face. Google Fonts CSS is
// small, but eighteen families of @font-face rules and the
// woff2 files browsers then fetch are not, especially on the
// phones and data plans most visitors arrive on.

const FAMILY_CSS: Record<string, string> = {
  Inter: "Inter:wght@400;500;600;700;800",
  "Cormorant Garamond": "Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400",
  Caveat: "Caveat:wght@400;600;700",
  "Baloo 2": "Baloo+2:wght@400;500;600;700;800",
  VT323: "VT323",
  "Great Vibes": "Great+Vibes",
  "Merriweather Sans": "Merriweather+Sans:wght@400;700",
  "Instrument Serif": "Instrument+Serif:ital@0;1",
  "DM Sans": "DM+Sans:wght@400;500;700",
  Fredoka: "Fredoka:wght@400;500;600;700",
  "Archivo Black": "Archivo+Black",
  "Space Grotesk": "Space+Grotesk:wght@400;500;700",
  "Zen Maru Gothic": "Zen+Maru+Gothic:wght@500;700;900",
  "Space Mono": "Space+Mono:wght@400;700",
  "Playfair Display": "Playfair+Display:ital,wght@0,500;0,700;0,900;1,500;1,700",
  "EB Garamond": "EB+Garamond:ital,wght@0,400;0,500;0,600;1,400;1,500",
  "Press Start 2P": "Press+Start+2P",
  Quicksand: "Quicksand:wght@400;500;600;700",
};

export const BASE_FONTS = ["Inter", "Cormorant Garamond", "Caveat"];

// Extra faces each theme's finish CSS names. Themes not listed
// wear only the base set and their heading font below.
const THEME_EXTRA_FONTS: Record<string, string[]> = {
  "phone-diary": ["Baloo 2", "Fredoka"],
  "strawberry-lemonade": ["Archivo Black", "Space Grotesk", "Baloo 2"],
  sakura: ["Zen Maru Gothic", "Quicksand"],
  "tech-terminal": ["VT323", "Space Mono"],
  library: ["Playfair Display", "EB Garamond"],
  "reading-room": ["Cormorant Garamond", "EB Garamond"],
  "study-panel": ["Caveat", "Quicksand", "Fredoka"],
  timeline: ["Inter"],
  "profile-grid": ["Inter"],
  simplicity: ["Inter"],
  "simple-white": ["Inter"],
  alien: ["Inter"],
  ufo: ["Inter"],
  "fragments-post": ["Inter", "Caveat"],
  "fragments-reef": ["Inter", "Caveat"],
  "fragments-garden": ["Inter", "Caveat"],
  "fragments-desk": ["Inter", "Caveat"],
  "fragments-bakery": ["Inter", "Caveat"],
  "fragments-camp": ["Inter", "Caveat"],
  "fragments-records": ["Inter"],
  "fragments-times": ["Playfair Display", "EB Garamond"],
  "retro-arcade": ["Press Start 2P", "VT323", "Space Grotesk"],
  aquarium: ["Quicksand", "Cormorant Garamond"],
  whimsi: ["Baloo 2", "Fredoka", "Caveat"],
  pixel: ["VT323", "Press Start 2P"],
  y2k: ["Space Grotesk", "Archivo Black"],
  coquette: ["Great Vibes", "Playfair Display"],
  "love-letter": ["Great Vibes", "EB Garamond"],
  "dark-academia": ["Playfair Display", "EB Garamond"],
  minimal: ["Inter", "DM Sans"],
  "match-day": ["Archivo Black", "Space Grotesk"],
  "money-moves": ["Space Grotesk", "Space Mono"],
};

const FONT_PICK_FAMILY: Record<string, string> = {
  cormorant: "Cormorant Garamond",
  inter: "Inter",
  baloo: "Baloo 2",
  caveat: "Caveat",
  vt323: "VT323",
  "great-vibes": "Great Vibes",
  "instrument-serif": "Instrument Serif",
  fredoka: "Fredoka",
  archivo: "Archivo Black",
  "zen-maru": "Zen Maru Gothic",
  playfair: "Playfair Display",
  "press-start": "Press Start 2P",
  quicksand: "Quicksand",
};

const loaded = new Set<string>(BASE_FONTS);

export function loadFontFamilies(families: string[]): void {
  if (typeof document === "undefined") return;
  const wanted = families.filter((f) => FAMILY_CSS[f] && !loaded.has(f));
  if (wanted.length === 0) return;
  wanted.forEach((f) => loaded.add(f));
  const href =
    "https://fonts.googleapis.com/css2?" +
    wanted.map((f) => `family=${FAMILY_CSS[f]}`).join("&") +
    "&display=swap";
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  document.head.appendChild(link);
}

export function loadThemeFonts(
  themeName: string,
  headingFont?: string | null,
  overrideFont?: string | null,
): void {
  const families = [...BASE_FONTS, ...(THEME_EXTRA_FONTS[themeName] ?? [])];
  if (headingFont && FONT_PICK_FAMILY[headingFont]) {
    families.push(FONT_PICK_FAMILY[headingFont]);
  }
  if (overrideFont && FONT_PICK_FAMILY[overrideFont]) {
    families.push(FONT_PICK_FAMILY[overrideFont]);
  }
  loadFontFamilies(families);
}

export function loadAllFonts(): void {
  loadFontFamilies(Object.keys(FAMILY_CSS));
}
