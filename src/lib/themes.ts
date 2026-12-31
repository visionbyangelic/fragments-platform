// The platform's proper themes. Each one is a full look (palette,
// gradients, fragment surfaces, letter colours, heading font, card
// style, decorations), defined as CSS variables under
// [data-theme="..."] in styles.css.
//
// The presets: thirteen from the wall-themes brief (26 Nov 2026),
// Dreamy Pink Sky from her picture brief the same day, and nine more
// for every kind of wall — including the Stitch design as one option
// and two for the men she asked about (football, money). Two of
// the earlier presets already matched the brief and survived the
// rebuild: Matcha Garden and Cloud Nine.
//
// The gallery still grew lookalikes — an audit on 26 Nov 2026 found
// seven near-duplicate groups (pale pink x4, wine rose x2, dark
// purple x2, pale blue x2, peach x2, warm paper x2, dark green x3),
// so eight were retired from the gallery that day at her word
// (cherry, rosewood, ocean, pink-dream, dusk, peach, vintage,
// forest). A retired theme is not deleted: any wall already on one
// keeps it, and the pickers still show it to that wall's owner.
// Five fuller shelves, not twelve thin ones (30 Dec 2026):
// the old list (Dreamy, Romantic, Pastel, Nature, Y2K, Dark
// Academia, Kawaii, Minimalist, Dark, Bold, Classic) left
// several categories holding a single theme, which read as
// empty on a phone. Soft gathers the romantic/dreamy/pastel
// walls, Calm the nature and minimal ones, Dark the night
// walls including the older presets, Bold the loud and
// playful ones. No theme was removed, only re-shelved.
export type ThemeCategory = "New" | "Soft" | "Calm" | "Dark" | "Bold";

export type ThemeFont = "cormorant" | "inter" | "baloo" | "caveat" | "vt323" | "great-vibes" | "instrument-serif" | "fredoka" | "archivo" | "zen-maru" | "playfair" | "press-start" | "quicksand";

/** The heading/display font of a theme. The body font stays Inter. */
export const THEME_FONT_STACKS: Record<ThemeFont, string> = {
  cormorant: '"Cormorant Garamond", ui-serif, Georgia, serif',
  inter: '"Inter", ui-sans-serif, system-ui, sans-serif',
  baloo: '"Baloo 2", "Cormorant Garamond", ui-serif, Georgia, serif',
  caveat: '"Caveat", "Cormorant Garamond", cursive',
  vt323: '"VT323", "Courier New", monospace',
  "great-vibes": '"Great Vibes", "Cormorant Garamond", cursive',
  "instrument-serif": '"Instrument Serif", Georgia, "Times New Roman", serif',
  fredoka: '"Fredoka", "Baloo 2", ui-sans-serif, system-ui, sans-serif',
  archivo: '"Archivo Black", "Space Grotesk", ui-sans-serif, system-ui, sans-serif',
  "zen-maru": '"Zen Maru Gothic", "Fredoka", ui-sans-serif, system-ui, sans-serif',
  playfair: '"Playfair Display", "EB Garamond", ui-serif, Georgia, serif',
  "press-start": '"Press Start 2P", "VT323", monospace',
  quicksand: '"Quicksand", "Fredoka", ui-sans-serif, system-ui, sans-serif',
};

export const THEME_FONTS: { name: ThemeFont; label: string }[] = [
  { name: "cormorant", label: "Elegant serif" },
  { name: "inter", label: "Clean sans" },
  { name: "baloo", label: "Playful rounded" },
  { name: "caveat", label: "Handwritten" },
  { name: "vt323", label: "Pixel retro" },
  { name: "great-vibes", label: "Romantic script" },
  { name: "instrument-serif", label: "Playful serif" },
  { name: "fredoka", label: "Rounded diary" },
  { name: "archivo", label: "Poster bold" },
  { name: "zen-maru", label: "Rounded Japanese" },
  { name: "playfair", label: "Library serif" },
  { name: "press-start", label: "Arcade pixel" },
  { name: "quicksand", label: "Soft rounded" },
];

/** How a wall's message cards are shaped and finished. */
export type CardStyle = "rounded" | "paper" | "polaroid" | "minimal" | "floating";

export const CARD_STYLES: { name: CardStyle; label: string; blurb: string }[] = [
  { name: "rounded", label: "Rounded cards", blurb: "Soft corners, gentle shadow" },
  { name: "paper", label: "Paper notes", blurb: "Flat, warm, stationery" },
  { name: "polaroid", label: "Polaroid", blurb: "Square corners, photo frame" },
  { name: "minimal", label: "Minimal bordered", blurb: "Thin border, no shadow" },
  { name: "floating", label: "Soft floating", blurb: "Big corners, big soft shadow" },
];

/** Decorative motifs that can drift around a wall. Rendered as small
    local SVGs (see components/WallDecorations.tsx) — never emoji, never
    external images. */
export type Decoration =
  | "hearts"
  | "stars"
  | "flowers"
  | "clouds"
  | "sparkles"
  | "butterflies"
  | "bows"
  | "daisies"
  | "football"
  | "dollar";

export const DECORATIONS: { name: Decoration; label: string }[] = [
  { name: "hearts", label: "Hearts" },
  { name: "stars", label: "Stars" },
  { name: "flowers", label: "Flowers" },
  { name: "clouds", label: "Clouds" },
  { name: "sparkles", label: "Sparkles" },
  { name: "butterflies", label: "Butterflies" },
  { name: "bows", label: "Bows" },
  { name: "daisies", label: "Daisies" },
  { name: "football", label: "Football" },
  { name: "dollar", label: "Dollar sign" },
];

export interface ThemeDef {
  name: string;
  label: string;
  blurb: string;
  /** Gallery category: one of the five fuller shelves. */
  category: ThemeCategory;
  font: ThemeFont;
  cardStyle: CardStyle;
  decorations: Decoration[];
  /** Retired from the gallery: the theme still works for any wall
      already on it, it just stops being offered to new pickers.
      Eight lookalikes were retired 26 Nov 2026, at her call, after
      an audit found seven near-duplicate groups in the gallery. */
  retired?: boolean;
  /** A full look: the theme's finish CSS paints its own
      background, colours, type and card shape, and the
      owner's wallpaper picture steps aside for it. The
      customise editor still offers colours, type, cards and
      decorations on top: owner overrides win over the finish
      (theme-overrides-finish.css), and with no overrides the
      theme looks exactly as designed. This flag is the one
      list; wallpaper.ts derives its set from it, so a new
      full theme cannot repeat the 29 Dec bug where the
      picture painted back over the theme. */
  fullLook?: boolean;
  /** The five editor colours in hex, matching the theme's CSS.
      The customisation editor starts its pickers here, and only
      colours the owner changes are saved as overrides. */
  defaults: { bg: string; accent: string; secondary: string; card: string; ink: string };
  card: { bg: [string, string, string]; ink: string; muted: string; accent: string; letter: string; letterInk: string };
}

export const THEMES: ThemeDef[] = [
  // The newest themes sit at the top of the list, so every
  // picker shows them first.
  {
    // Phone Diary (29 Dec 2026): the girly profile-card look, built
    // as a general theme anyone can pick. Pink dot wallpaper, white
    // rounded cards, hot pink pills. The finish rules that make it
    // read as a diary instead of a colour swap live in
    // cute-themes-finish.css.
    name: "phone-diary",
    fullLook: true,
    label: "Phone Diary",
    blurb: "Pink dots, white cards, diary stickers",
    category: "New",
    font: "baloo",
    cardStyle: "rounded",
    decorations: ["hearts", "stars", "bows"],
    defaults: { bg: "#ffd7ea", accent: "#ff4f97", secondary: "#ffe3ef", card: "#ffffff", ink: "#8a2b57" },
    card: { bg: ["#ffffff", "#ffe3ef", "#fff0f6"], ink: "#8a2b57", muted: "#c25b86", accent: "#ff4f97", letter: "#fff0f6", letterInk: "#8a2b57" },
  },
  {
    // Strawberry Lemonade (29 Dec 2026): green sunburst, cream cards
    // with a dark green outline and a hard pink shadow, poster type.
    // Y2K rather than Bold because the sunburst and sticker energy
    // sit with the other Y2K walls, not the dark Bold ones.
    name: "strawberry-lemonade",
    fullLook: true,
    label: "Strawberry Lemonade",
    blurb: "Green sunburst, cream cards, poster type",
    category: "New",
    font: "archivo",
    cardStyle: "rounded",
    decorations: ["stars", "sparkles"],
    defaults: { bg: "#e9f7c9", accent: "#ff5f9e", secondary: "#cdeea0", card: "#fbfff2", ink: "#2c4a12" },
    card: { bg: ["#fbfff2", "#ffe3ef", "#e9f7c9"], ink: "#2c4a12", muted: "#5d7a3d", accent: "#e5488c", letter: "#fbfff2", letterInk: "#2c4a12" },
  },
  {
    // Sakura (29 Dec 2026): pale pink diary, blossom branch, washi
    // tape, stamp badges, apricot poll. Picked from the preview
    // batch the same evening Phone Diary and Strawberry Lemonade
    // landed; finish rules in full-themes-finish.css.
    name: "sakura",
    fullLook: true,
    label: "Sakura",
    blurb: "Blossom pink, washi tape, stamp badges",
    category: "New",
    font: "zen-maru",
    cardStyle: "rounded",
    decorations: ["flowers", "sparkles"],
    defaults: { bg: "#fff0f5", accent: "#e0457b", secondary: "#ffe3ee", card: "#ffffff", ink: "#7a2b4a" },
    card: { bg: ["#ffffff", "#fff5f8", "#fff8ec"], ink: "#7a2b4a", muted: "#b96a8a", accent: "#e0457b", letter: "#fff8ec", letterInk: "#7a2b4a" },
  },
  {
    // Tech Terminal (29 Dec 2026): black CRT, green phosphor,
    // scanlines, window chrome, shell prompts. Same preview batch;
    // finish rules in full-themes-finish.css.
    name: "tech-terminal",
    fullLook: true,
    label: "Tech Terminal",
    blurb: "Green phosphor, scanlines, shell prompts",
    category: "New",
    font: "vt323",
    cardStyle: "minimal",
    decorations: ["stars"],
    defaults: { bg: "#04140a", accent: "#2bff6a", secondary: "#0a2413", card: "#061a0d", ink: "#b8ffd0" },
    card: { bg: ["#061a0d", "#04140a", "#0a2413"], ink: "#b8ffd0", muted: "#5da873", accent: "#2bff6a", letter: "#0a2413", letterInk: "#b8ffd0" },
  },
  {
    // Library (29 Dec 2026): the dark academia reading room, dark
    // wood, cream paper cards, gold rules, wax seal. Previewed in
    // the first batch, picked in the second; finish rules in
    // full-themes-finish.css.
    name: "library",
    fullLook: true,
    label: "Library",
    blurb: "Dark wood, cream paper, gold and wax",
    category: "New",
    font: "playfair",
    cardStyle: "paper",
    decorations: ["sparkles"],
    defaults: { bg: "#241610", accent: "#8c2434", secondary: "#3a2418", card: "#f3e7cf", ink: "#3d2a1a" },
    card: { bg: ["#f3e7cf", "#efe0c2", "#f7edd8"], ink: "#3d2a1a", muted: "#8a6f4d", accent: "#8c2434", letter: "#f3e7cf", letterInk: "#3d2a1a" },
  },
  {
    // Reading Room (29 Dec 2026): autumn sunset banner, parchment
    // page, cream cards, wax-sealed note. Third preview batch;
    // finish rules in full-themes-batch3.css.
    name: "reading-room",
    fullLook: true,
    label: "Reading Room",
    blurb: "Autumn sunset, parchment, cream pages",
    category: "New",
    font: "cormorant",
    cardStyle: "rounded",
    decorations: ["sparkles"],
    defaults: { bg: "#f3dfba", accent: "#b8541f", secondary: "#f6ddc4", card: "#fdf6e7", ink: "#4a2c14" },
    card: { bg: ["#fdf6e7", "#f6ddc4", "#fffaf0"], ink: "#4a2c14", muted: "#9a6c3c", accent: "#b8541f", letter: "#fdf6e7", letterInk: "#4a2c14" },
  },
  {
    // Study Panel (29 Dec 2026): graph paper, brown side rail of
    // sewing buttons that really navigate, pink checked rows.
    // Third preview batch; finish in full-themes-batch3.css.
    name: "study-panel",
    fullLook: true,
    label: "Study Panel",
    blurb: "Graph paper, button rail, pink study rows",
    category: "New",
    font: "caveat",
    cardStyle: "rounded",
    decorations: ["stars"],
    defaults: { bg: "#f7f3ea", accent: "#e58aa8", secondary: "#f4c6d4", card: "#fdfaf2", ink: "#4a3b2c" },
    card: { bg: ["#f9d7e2", "#fbe3ec", "#fdfaf2"], ink: "#4a3b2c", muted: "#a05a7a", accent: "#c46a8a", letter: "#fdfaf2", letterInk: "#4a3b2c" },
  },
  {
    // Timeline (29 Dec 2026): clean white feed, blue cover, flat
    // posts with hairlines. No logos, just the feed shape.
    // Third preview batch; finish in full-themes-batch3.css.
    name: "timeline",
    fullLook: true,
    label: "Twitter",
    blurb: "White feed, blue cover, flat posts",
    category: "New",
    font: "inter",
    cardStyle: "minimal",
    decorations: [],
    defaults: { bg: "#ffffff", accent: "#1d9bf0", secondary: "#eff3f4", card: "#ffffff", ink: "#0f1419" },
    card: { bg: ["#ffffff", "#f7f9f9", "#eff3f4"], ink: "#0f1419", muted: "#536471", accent: "#1d9bf0", letter: "#ffffff", letterInk: "#0f1419" },
  },
  {
    // Profile Grid (30 Dec 2026): dark profile page, round
    // picture, real counts, one favourites highlight and the
    // wall as a three-across grid of tappable tiles. Approved
    // from preview v5; layout in components/ProfileGridWall.tsx,
    // finish in profile-grid.css. No platform logo or name.
    name: "profile-grid",
    fullLook: true,
    label: "Instagram",
    blurb: "Dark profile, picture, grid of fragments",
    category: "New",
    font: "inter",
    cardStyle: "minimal",
    decorations: [],
    defaults: { bg: "#000000", accent: "#0095f6", secondary: "#262626", card: "#121212", ink: "#f5f5f5" },
    card: { bg: ["#f7779b", "#6a4fd8", "#14967f"], ink: "#ffffff", muted: "#a8a8a8", accent: "#0095f6", letter: "#121212", letterInk: "#f5f5f5" },
  },
  {
    // Simplicity (30 Dec 2026): Angelic's black-and-white
    // profile idea. Avatar, name, handle, bio, two plain
    // pills, fragments underneath as dark rows. No colour,
    // no decorations. Header in components/SimplicityWall.tsx,
    // finish in simplicity.css.
    name: "simplicity",
    fullLook: true,
    label: "Simple Black",
    blurb: "Black and white, plain rows, nothing else",
    category: "New",
    font: "inter",
    cardStyle: "minimal",
    decorations: [],
    defaults: { bg: "#0a0a0a", accent: "#f5f5f5", secondary: "#1c1c1c", card: "#1c1c1c", ink: "#f5f5f5" },
    card: { bg: ["#1c1c1c", "#141414", "#262626"], ink: "#f5f5f5", muted: "#a8a8a8", accent: "#f5f5f5", letter: "#1c1c1c", letterInk: "#f5f5f5" },
  },
  {
    // Simple White (30 Dec 2026): Simple Black turned over.
    // White ground, black words, plain light rows, shared
    // glasses-cat picture, no colour and no decorations.
    name: "simple-white",
    fullLook: true,
    label: "Simple White",
    blurb: "White and black, plain rows, nothing else",
    category: "New",
    font: "inter",
    cardStyle: "minimal",
    decorations: [],
    defaults: { bg: "#ffffff", accent: "#0a0a0a", secondary: "#f0f0f0", card: "#f7f7f7", ink: "#0a0a0a" },
    card: { bg: ["#f7f7f7", "#ffffff", "#f0f0f0"], ink: "#0a0a0a", muted: "#5c5c5c", accent: "#0a0a0a", letter: "#f7f7f7", letterInk: "#0a0a0a" },
  },
  {
    // Alien (30 Dec 2026): the calmer first preview Angelic
    // approved. Deep green space, ringed planet, small saucer.
    // The little alien is the fixed profile picture for
    // everybody; it cannot be changed and costs no storage.
    // Header in components/AlienWall.tsx, finish in alien.css.
    name: "alien",
    fullLook: true,
    label: "Alien",
    blurb: "Deep green space, planet, little alien",
    category: "New",
    font: "inter",
    cardStyle: "rounded",
    decorations: [],
    defaults: { bg: "#03110d", accent: "#74ff9f", secondary: "#0d2b1e", card: "#102f22", ink: "#eaffef" },
    card: { bg: ["#102f22", "#081d15", "#0d2b1e"], ink: "#eaffef", muted: "#9fd8ae", accent: "#74ff9f", letter: "#102f22", letterInk: "#eaffef" },
  },
  {
    // UFO (30 Dec 2026): the detailed second preview, beam
    // lifting a note, nebula and planet horizon. Same fixed
    // alien profile picture as Alien, never changeable.
    name: "ufo",
    fullLook: true,
    label: "UFO",
    blurb: "Saucer beam, nebula, signal received",
    category: "New",
    font: "inter",
    cardStyle: "floating",
    decorations: [],
    defaults: { bg: "#03140f", accent: "#69ff9d", secondary: "#0a2b1e", card: "#0a2b1e", ink: "#f2fff5" },
    card: { bg: ["#0a2b1e", "#061812", "#123f2c"], ink: "#f2fff5", muted: "#a9d8b7", accent: "#69ff9d", letter: "#0a2b1e", letterInk: "#f2fff5" },
  },
  {
    // Fragments Post (31 Dec 2026): Angelic's reference built
    // exactly as drawn. Airmail stripe, pale sky, red mailbox
    // mascot with flying envelopes, cream letter section.
    // The mailbox is the fixed picture for everybody; header
    // in components/FragmentsPostWall.tsx, finish in
    // fragments-post.css.
    name: "fragments-post",
    fullLook: true,
    label: "Fragments Post",
    blurb: "Red mailbox, airmail stripes, letters",
    category: "New",
    font: "caveat",
    cardStyle: "rounded",
    decorations: [],
    defaults: { bg: "#f7ecd2", accent: "#d93a35", secondary: "#d7ecf9", card: "#fffdf4", ink: "#1d3461" },
    card: { bg: ["#fffdf4", "#f7ecd2", "#d7ecf9"], ink: "#1d3461", muted: "#5b6f96", accent: "#d93a35", letter: "#fffdf4", letterInk: "#1d3461" },
  },
  {
    // Fragments Reef (31 Dec 2026): pink jellyfish, orange
    // fish, deep teal water. Fixed scene, header in
    // components/MascotWall.tsx, finish in mascot-themes.css.
    name: "fragments-reef",
    fullLook: true,
    label: "Fragments Reef",
    blurb: "Pink jellyfish, deep teal water, drops",
    category: "New",
    font: "caveat",
    cardStyle: "rounded",
    decorations: [],
    defaults: { bg: "#123c55", accent: "#ff7fb0", secondary: "#1a5675", card: "#1a425f", ink: "#ffffff" },
    card: { bg: ["#1a425f", "#123c55", "#1a5675"], ink: "#ffffff", muted: "#b9d6e6", accent: "#ff7fb0", letter: "#1a425f", letterInk: "#ffffff" },
  },
  {
    // Fragments Garden (31 Dec 2026): white cat under a
    // blossom branch, green hill, petals.
    name: "fragments-garden",
    fullLook: true,
    label: "Fragments Garden",
    blurb: "Blossom cat, pink petals, green hill",
    category: "New",
    font: "caveat",
    cardStyle: "rounded",
    decorations: [],
    defaults: { bg: "#fdf0f4", accent: "#e2547e", secondary: "#fbd3e3", card: "#ffffff", ink: "#7a2e4a" },
    card: { bg: ["#ffffff", "#fdf0f4", "#fbd3e3"], ink: "#7a2e4a", muted: "#b06a86", accent: "#e2547e", letter: "#ffffff", letterInk: "#7a2e4a" },
  },
  {
    // Fragments Desk (31 Dec 2026): green mug, lamp, books,
    // sticky notes, study break.
    name: "fragments-desk",
    fullLook: true,
    label: "Fragments Desk",
    blurb: "Cosy mug, lamp and books, study notes",
    category: "New",
    font: "caveat",
    cardStyle: "rounded",
    decorations: [],
    defaults: { bg: "#faf1e0", accent: "#b8543f", secondary: "#f3e5cf", card: "#fffaf0", ink: "#3d2c22" },
    card: { bg: ["#fffaf0", "#faf1e0", "#f3e5cf"], ink: "#3d2c22", muted: "#8a6f5c", accent: "#b8543f", letter: "#fffaf0", letterInk: "#3d2c22" },
  },
  {
    // Fragments Bakery (31 Dec 2026): pink-iced cake under
    // a striped awning, cookies, treats.
    name: "fragments-bakery",
    fullLook: true,
    label: "Fragments Bakery",
    blurb: "Iced cake, awning, cookies, treats",
    category: "New",
    font: "caveat",
    cardStyle: "rounded",
    decorations: [],
    defaults: { bg: "#fdf0dd", accent: "#e2547e", secondary: "#fbe3c8", card: "#fffaf0", ink: "#5a3428" },
    card: { bg: ["#fffaf0", "#fdf0dd", "#fbe3c8"], ink: "#5a3428", muted: "#a0715c", accent: "#e2547e", letter: "#fffaf0", letterInk: "#5a3428" },
  },
  {
    // Fragments Camp (31 Dec 2026): campfire mascot, moon,
    // pines, stories by the fire.
    name: "fragments-camp",
    fullLook: true,
    label: "Fragments Camp",
    blurb: "Campfire, moon and pines, stories",
    category: "New",
    font: "caveat",
    cardStyle: "rounded",
    decorations: [],
    defaults: { bg: "#141a38", accent: "#f0762e", secondary: "#232c58", card: "#232c58", ink: "#f7ecd2" },
    card: { bg: ["#232c58", "#141a38", "#1b2348"], ink: "#f7ecd2", muted: "#b9bde0", accent: "#f0762e", letter: "#232c58", letterInk: "#f7ecd2" },
  },
  {
    // Records (31 Dec 2026): album cover, vinyl sliding
    // out, Side A lists real fragments as tracks. Header
    // in components/EditorialWall.tsx.
    name: "fragments-records",
    fullLook: true,
    label: "Records",
    blurb: "Album cover, vinyl, things left unsaid",
    category: "New",
    font: "inter",
    cardStyle: "minimal",
    decorations: [],
    defaults: { bg: "#16130f", accent: "#e8a33d", secondary: "#211c15", card: "#211c15", ink: "#f3e9d7" },
    card: { bg: ["#211c15", "#16130f", "#274b47"], ink: "#f3e9d7", muted: "#a89a83", accent: "#e8a33d", letter: "#211c15", letterInk: "#f3e9d7" },
  },
  {
    // Times (31 Dec 2026): newspaper front page, masthead
    // in the owner's name, Letters to the Editor holds a
    // real fragment. Header in components/EditorialWall.tsx.
    name: "fragments-times",
    fullLook: true,
    label: "Times",
    blurb: "Newspaper front page, letters to the editor",
    category: "New",
    font: "playfair",
    cardStyle: "paper",
    decorations: [],
    defaults: { bg: "#f4ecdc", accent: "#14110d", secondary: "#f9f3e6", card: "#f9f3e6", ink: "#1a1712" },
    card: { bg: ["#f9f3e6", "#f4ecdc", "#efe4cc"], ink: "#1a1712", muted: "#6b6252", accent: "#14110d", letter: "#f9f3e6", letterInk: "#1a1712" },
  },
  {
    // Retro Arcade (29 Dec 2026): neon cabinet, pixel type, high
    // score cards. Third preview batch; finish in
    // full-themes-batch3.css.
    name: "retro-arcade",
    fullLook: true,
    label: "Retro Arcade",
    blurb: "Neon cabinet, pixel type, high scores",
    category: "New",
    font: "press-start",
    cardStyle: "minimal",
    decorations: ["stars"],
    defaults: { bg: "#0b0618", accent: "#ff2d95", secondary: "#241055", card: "#180626", ink: "#e8f6ff" },
    card: { bg: ["#180626", "#12082e", "#04222e"], ink: "#e8f6ff", muted: "#b18cff", accent: "#ff2d95", letter: "#180626", letterInk: "#e8f6ff" },
  },
  {
    // Aquarium (29 Dec 2026): deep teal water, glass cards,
    // jellyfish glow, bubbles. Third preview batch; finish in
    // full-themes-batch3.css.
    name: "aquarium",
    fullLook: true,
    label: "Aquarium",
    blurb: "Deep teal water, glass cards, bubbles",
    category: "New",
    font: "quicksand",
    cardStyle: "floating",
    decorations: ["sparkles"],
    defaults: { bg: "#14708e", accent: "#ff6aa9", secondary: "#2a9db8", card: "#2a7d99", ink: "#eafaff" },
    card: { bg: ["#2a7d99", "#1d6a86", "#0f5a76"], ink: "#eafaff", muted: "#bdefff", accent: "#ff6aa9", letter: "#1d6a86", letterInk: "#eafaff" },
  },
  {
    name: "cherry",
    retired: true,
    label: "Cherry Blossom",
    blurb: "Blush pink, petals, delicate serif",
    category: "Soft",
    font: "cormorant",
    cardStyle: "paper",
    decorations: ["flowers"],
    defaults: { bg: "#f8e9ee", accent: "#d65a7e", secondary: "#f6dfe7", card: "#fdf3f5", ink: "#5c2a3d" },
    card: { bg: ["#fdf0f3", "#fbe4ea", "#f9dfe8"], ink: "#5a2a3a", muted: "#a86a80", accent: "#e0708f", letter: "#fbf3df", letterInk: "#3d2c22" },
  },
  {
    name: "coquette",
    label: "Coquette",
    blurb: "Bows, blush and script — the pretty pink wall",
    category: "Soft",
    font: "great-vibes",
    cardStyle: "rounded",
    decorations: ["bows", "hearts", "sparkles", "flowers"],
    defaults: { bg: "#fbeef3", accent: "#cf6f92", secondary: "#f6dde8", card: "#fff8fa", ink: "#4d2a3c" },
    card: { bg: ["#fff6f9", "#fdeef3", "#fce4ec"], ink: "#4d2a3c", muted: "#b0708a", accent: "#d67b9c", letter: "#fdf6e3", letterInk: "#3d2c22" },
  },
  {
    name: "cloud",
    label: "Cloud Nine",
    blurb: "Soft sky, drifting clouds",
    category: "Soft",
    font: "baloo",
    cardStyle: "floating",
    decorations: ["clouds"],
    defaults: { bg: "#dcecf8", accent: "#5a9bd4", secondary: "#dbeefb", card: "#f4f9fd", ink: "#23405c" },
    card: { bg: ["#e8f3fc", "#dceefb", "#eef6fd"], ink: "#23405c", muted: "#5f84a3", accent: "#5aa3d8", letter: "#fbf3df", letterInk: "#2c3a40" },
  },
  {
    name: "moonlight",
    label: "Moonlight",
    blurb: "Lavender night, tiny stars",
    category: "Dark",
    font: "cormorant",
    cardStyle: "rounded",
    decorations: ["stars", "sparkles"],
    defaults: { bg: "#1d1533", accent: "#b79ced", secondary: "#2c2145", card: "#241a3d", ink: "#ece8f7" },
    card: { bg: ["#241a3d", "#1c1430", "#2e2249"], ink: "#ece8f7", muted: "#a89ec9", accent: "#b79ced", letter: "#e6d9bd", letterInk: "#322c40" },
  },
  {
    name: "matcha",
    label: "Matcha Garden",
    blurb: "Soft green morning",
    category: "Calm",
    font: "cormorant",
    cardStyle: "minimal",
    decorations: [],
    defaults: { bg: "#eef4e4", accent: "#6f9e60", secondary: "#e2ecdc", card: "#f6f9ef", ink: "#2f4433" },
    card: { bg: ["#e7f0d8", "#d9ead0", "#f0efd3"], ink: "#2f4433", muted: "#6d8266", accent: "#6f9e60", letter: "#fbf3df", letterInk: "#37402a" },
  },
  {
    name: "love-letter",
    label: "Love Letter",
    blurb: "Cream paper, dusty rose, handwritten",
    category: "Soft",
    font: "caveat",
    cardStyle: "paper",
    decorations: ["hearts", "bows"],
    defaults: { bg: "#f3e9d8", accent: "#c2707f", secondary: "#efe0cc", card: "#faf3e6", ink: "#4a3226" },
    card: { bg: ["#f7ead9", "#f3e0c8", "#f9efe0"], ink: "#4a3226", muted: "#96755e", accent: "#c2707f", letter: "#fbf3df", letterInk: "#3d2c22" },
  },
  {
    name: "y2k",
    label: "Y2K Dream",
    blurb: "Glossy pink, purple, sparkles",
    category: "Bold",
    font: "baloo",
    cardStyle: "floating",
    decorations: ["stars", "sparkles"],
    defaults: { bg: "#f2dff2", accent: "#d65fb5", secondary: "#ecd9f0", card: "#f9eef9", ink: "#4a2350" },
    card: { bg: ["#f6e3f7", "#efd9f5", "#f9e6f2"], ink: "#4a2350", muted: "#96689e", accent: "#d65fb5", letter: "#fbf3df", letterInk: "#3d2c22" },
  },
  {
    name: "lavender",
    label: "Lavender Dream",
    blurb: "Soft lilac, gentle gradients",
    category: "Soft",
    font: "cormorant",
    cardStyle: "rounded",
    decorations: ["flowers"],
    defaults: { bg: "#f1e8f9", accent: "#9a76d6", secondary: "#ece0f7", card: "#faf6fd", ink: "#3f2a5c" },
    card: { bg: ["#f3eafb", "#ecdef8", "#f6effd"], ink: "#3f2a5c", muted: "#8a76a8", accent: "#9a76d6", letter: "#fbf3df", letterInk: "#3d2c22" },
  },
  {
    name: "sunshine",
    label: "Sunshine",
    blurb: "Butter yellow, daisies, warm orange",
    category: "Soft",
    font: "baloo",
    cardStyle: "rounded",
    decorations: ["daisies"],
    defaults: { bg: "#faf0d2", accent: "#e8a13c", secondary: "#f7e9c0", card: "#fdf8e6", ink: "#54401a" },
    card: { bg: ["#fdf3d7", "#fbeec2", "#fdf6e0"], ink: "#54401a", muted: "#a3854e", accent: "#e8a13c", letter: "#fbf3df", letterInk: "#3d2c22" },
  },
  {
    name: "dark-academia",
    label: "Dark Academia",
    blurb: "Espresso, burgundy, antique gold",
    category: "Dark",
    font: "cormorant",
    cardStyle: "paper",
    decorations: [],
    defaults: { bg: "#2e2318", accent: "#c9a227", secondary: "#3a2f22", card: "#3a2c20", ink: "#efe6d4" },
    card: { bg: ["#3a2c20", "#2e2318", "#463527"], ink: "#efe6d4", muted: "#b39d7f", accent: "#c9a227", letter: "#faf0d7", letterInk: "#40301c" },
  },
  {
    name: "ocean",
    retired: true,
    label: "Ocean Blue",
    blurb: "Muted blue, seafoam, calm waves",
    category: "Calm",
    font: "cormorant",
    cardStyle: "rounded",
    decorations: [],
    defaults: { bg: "#dde9f2", accent: "#5a9ec4", secondary: "#d5e5f0", card: "#f2f7fa", ink: "#23405c" },
    card: { bg: ["#e6f0f7", "#d8e9f2", "#eef5f9"], ink: "#23405c", muted: "#5f84a3", accent: "#5a9ec4", letter: "#fbf3df", letterInk: "#2c3a40" },
  },
  {
    name: "pixel",
    label: "Pixel Love",
    blurb: "Retro pixels, tiny hearts",
    category: "Bold",
    font: "vt323",
    cardStyle: "minimal",
    decorations: ["hearts", "stars"],
    defaults: { bg: "#ece7f7", accent: "#e05a9b", secondary: "#e6def6", card: "#f6f2fb", ink: "#33254d" },
    card: { bg: ["#f2eefc", "#e9e2f8", "#f6f0fd"], ink: "#33254d", muted: "#7d6a9e", accent: "#e05a9b", letter: "#fbf3df", letterInk: "#3d2c22" },
  },
  {
    name: "minimal",
    label: "Minimal",
    blurb: "Cream, charcoal, clean type",
    category: "Calm",
    font: "inter",
    cardStyle: "minimal",
    decorations: [],
    defaults: { bg: "#f5f1e8", accent: "#4a463e", secondary: "#eee9dd", card: "#ffffff", ink: "#2c2a26" },
    card: { bg: ["#faf7f0", "#f4efe4", "#fbf8f1"], ink: "#2c2a26", muted: "#8a8378", accent: "#6b6357", letter: "#fbf3df", letterInk: "#3d2c22" },
  },
  {
    name: "dreamy-pink-sky",
    label: "Dreamy Pink Sky",
    blurb: "Pastel pink sky, clouds, butterflies",
    category: "Soft",
    font: "cormorant",
    cardStyle: "rounded",
    decorations: ["flowers", "clouds", "butterflies", "bows", "stars", "sparkles"],
    defaults: { bg: "#fceaf4", accent: "#d96fa5", secondary: "#f8e8fa", card: "#fffafd", ink: "#542747" },
    card: { bg: ["#fffafd", "#fceaf4", "#f8e8fa"], ink: "#542747", muted: "#956d89", accent: "#d96fa5", letter: "#fdeef5", letterInk: "#542747" },
  },
  {
    name: "sunset-blaze",
    label: "Sunset Blaze",
    blurb: "Golden hour, warm and bold",
    category: "Soft",
    font: "cormorant",
    cardStyle: "rounded",
    decorations: ["clouds", "stars", "sparkles"],
    defaults: { bg: "#fff1e6", accent: "#e85d3d", secondary: "#ffe3d0", card: "#fffbf5", ink: "#4a2318" },
    card: { bg: ["#fff8f0", "#ffefe0", "#ffe9d6"], ink: "#4a2318", muted: "#9a6b52", accent: "#e85d3d", letter: "#fdebd7", letterInk: "#4a2318" },
  },
  {
    name: "noir-gold",
    label: "Noir Gold",
    blurb: "Charcoal and gold, quietly luxurious",
    category: "Dark",
    font: "cormorant",
    cardStyle: "minimal",
    decorations: ["stars", "sparkles"],
    defaults: { bg: "#1a1a1e", accent: "#d4af37", secondary: "#232329", card: "#26262c", ink: "#f5f1e8" },
    card: { bg: ["#26262c", "#1e1e24", "#2e2e36"], ink: "#f5f1e8", muted: "#a8a29a", accent: "#d4af37", letter: "#efe6c8", letterInk: "#2a2118" },
  },
  {
    name: "desert-dunes",
    label: "Desert Dunes",
    blurb: "Warm sand, terracotta, open sky",
    category: "Calm",
    font: "caveat",
    cardStyle: "paper",
    decorations: ["flowers", "sparkles"],
    defaults: { bg: "#f7efe3", accent: "#b4552d", secondary: "#f1e3ce", card: "#fdf8ef", ink: "#3d2c1e" },
    card: { bg: ["#faf3e6", "#f5e9d3", "#fbf6ea"], ink: "#3d2c1e", muted: "#8a7260", accent: "#b4552d", letter: "#f7ead0", letterInk: "#3d2c1e" },
  },
  {
    name: "mint-cloud",
    label: "Mint Cloud",
    blurb: "Fresh mint, soft and clean",
    category: "Soft",
    font: "baloo",
    cardStyle: "floating",
    decorations: ["daisies", "butterflies", "sparkles"],
    defaults: { bg: "#eaf7f0", accent: "#2e9e6b", secondary: "#ddf2e6", card: "#f7fcf9", ink: "#1f3d2e" },
    card: { bg: ["#f2faf5", "#e6f5ec", "#f7fcf9"], ink: "#1f3d2e", muted: "#6b8a7a", accent: "#2e9e6b", letter: "#eff7e8", letterInk: "#1f3d2e" },
  },
  {
    name: "rosewood",
    retired: true,
    label: "Rosewood",
    blurb: "Deep wine, soft romance",
    category: "Soft",
    font: "cormorant",
    cardStyle: "rounded",
    decorations: ["flowers", "hearts", "sparkles"],
    defaults: { bg: "#f9ecec", accent: "#9b2c3a", secondary: "#f5dfdf", card: "#fdfaf8", ink: "#3d1f24" },
    card: { bg: ["#fdf6f4", "#f9e9e6", "#fdefec"], ink: "#3d1f24", muted: "#96686e", accent: "#9b2c3a", letter: "#f9e8e0", letterInk: "#3d1f24" },
  },
  {
    name: "arctic",
    label: "Arctic",
    blurb: "Ice blue, crisp and calm",
    category: "Calm",
    font: "inter",
    cardStyle: "minimal",
    decorations: ["clouds", "stars", "sparkles"],
    defaults: { bg: "#edf4f8", accent: "#3a7ca5", secondary: "#e0edf3", card: "#ffffff", ink: "#1e2f3d" },
    card: { bg: ["#f4f9fb", "#e8f2f7", "#f8fbfd"], ink: "#1e2f3d", muted: "#6b8598", accent: "#3a7ca5", letter: "#eaf2f7", letterInk: "#1e2f3d" },
  },
  {
    name: "dreamy-rose",
    label: "Dreamy Rose",
    blurb: "Soft rose, deep plum, quiet romance",
    category: "Soft",
    font: "cormorant",
    cardStyle: "rounded",
    decorations: ["clouds", "stars", "sparkles", "flowers", "butterflies"],
    defaults: { bg: "#fff7fa", accent: "#92415b", secondary: "#fbe9f0", card: "#fff7fa", ink: "#2b122d" },
    card: { bg: ["#fff7fa", "#fbe9f0", "#f6dde8"], ink: "#2b122d", muted: "#8a5a6e", accent: "#92415b", letter: "#fdeef5", letterInk: "#2b122d" },
  },
  {
    name: "match-day",
    label: "Match Day",
    blurb: "Pitch green, match-night energy",
    category: "Bold",
    font: "inter",
    cardStyle: "rounded",
    decorations: ["football", "stars", "sparkles"],
    defaults: { bg: "#0e3b1e", accent: "#4ade80", secondary: "#14532a", card: "#123f22", ink: "#eaf7ec" },
    card: { bg: ["#123f22", "#0e3b1e", "#17512c"], ink: "#eaf7ec", muted: "#9cc8a6", accent: "#4ade80", letter: "#efe6c8", letterInk: "#2a2118" },
  },
  {
    name: "money-moves",
    label: "Money Moves",
    blurb: "Money green and gold, big plans",
    category: "Bold",
    font: "inter",
    cardStyle: "rounded",
    decorations: ["dollar", "stars", "sparkles"],
    defaults: { bg: "#0f2e1b", accent: "#c9a227", secondary: "#163d24", card: "#14301f", ink: "#f0f7e8" },
    card: { bg: ["#14301f", "#0f2e1b", "#1a3d27"], ink: "#f0f7e8", muted: "#a8c4a0", accent: "#d4af37", letter: "#f3f0d8", letterInk: "#14261a" },
  },
  {
    name: "whimsi",
    label: "Whimsi",
    blurb: "Pastel sky, cream cards, playful stickers",
    category: "Soft",
    font: "instrument-serif",
    cardStyle: "rounded",
    decorations: ["hearts", "stars", "sparkles"],
    defaults: { bg: "#bfe9ee", accent: "#ee6aa7", secondary: "#e3f5f6", card: "#fffaf3", ink: "#1f1a1c" },
    card: { bg: ["#fffaf3", "#ffeaf3", "#e3f5f6"], ink: "#1f1a1c", muted: "#5d5558", accent: "#ee6aa7", letter: "#fffaf3", letterInk: "#1f1a1c" },
  },
];


// The older presets (26 Nov 2026). They were never removed —
// the trial only hid the retired ones — and they sit in the
// gallery on the same shelves as everything else, so a wall
// that loved one keeps it.
// Matcha and Cloud Nine are not listed here: they survived the
// rebuild as new themes with the same names and the same CSS, so a
// wall on either resolves through THEMES and looks identical.
export const LEGACY_THEMES: ThemeDef[] = [
  {
    name: "dusk",
    retired: true,
    label: "Dusk",
    blurb: "Deep blue violet night",
    category: "Dark",
    font: "cormorant",
    cardStyle: "rounded",
    decorations: [],
    defaults: { bg: "#201b31", accent: "#b79ced", secondary: "#322b52", card: "#2b2444", ink: "#edeaf6" },
    card: { bg: ["#2b2444", "#231d38", "#352b52"], ink: "#edeaf6", muted: "#b6aed6", accent: "#b79ced", letter: "#e6d9bd", letterInk: "#322c40" },
  },
  {
    name: "pink-dream",
    retired: true,
    label: "Pink Dream",
    blurb: "Soft pink sanctuary",
    category: "Soft",
    font: "cormorant",
    cardStyle: "rounded",
    decorations: [],
    defaults: { bg: "#fbe9f3", accent: "#dd7fb2", secondary: "#f4e3f8", card: "#fdf3f7", ink: "#4a2b45" },
    card: { bg: ["#fbe9f3", "#f4e3f8", "#eae5fb"], ink: "#4a2b45", muted: "#96698c", accent: "#dd7fb2", letter: "#fbf3df", letterInk: "#3d2c22" },
  },
  {
    name: "midnight",
    label: "Midnight Ink",
    blurb: "Near black, silver moonlight",
    category: "Dark",
    font: "cormorant",
    cardStyle: "rounded",
    decorations: [],
    defaults: { bg: "#12131a", accent: "#c7ceda", secondary: "#1e1f29", card: "#17181f", ink: "#e8e9ee" },
    card: { bg: ["#17181f", "#0f1015", "#1e1f29"], ink: "#e8e9ee", muted: "#9aa0ae", accent: "#c7ceda", letter: "#d8d3c3", letterInk: "#22232b" },
  },
  {
    name: "vintage",
    retired: true,
    label: "Vintage Letter",
    blurb: "Warm paper and sepia ink",
    category: "Calm",
    font: "cormorant",
    cardStyle: "paper",
    decorations: [],
    defaults: { bg: "#f2e7ce", accent: "#b45a28", secondary: "#ead9b6", card: "#f6ecd4", ink: "#4a3520" },
    card: { bg: ["#f2e4c3", "#ead8b2", "#f5ead3"], ink: "#4a3520", muted: "#8a6b45", accent: "#b45a28", letter: "#faf0d7", letterInk: "#40301c" },
  },
  {
    name: "lagoon",
    label: "Lagoon",
    blurb: "Deep teal, sea glass light",
    category: "Dark",
    font: "cormorant",
    cardStyle: "rounded",
    decorations: [],
    defaults: { bg: "#142f38", accent: "#5fd3c6", secondary: "#1e3f4a", card: "#173f4a", ink: "#e6f4f1" },
    card: { bg: ["#173f4a", "#112e39", "#1b4a42"], ink: "#e6f4f1", muted: "#9fc6bd", accent: "#5fd3c6", letter: "#dedbc4", letterInk: "#1e3238" },
  },
  {
    name: "ember",
    label: "Ember",
    blurb: "Warm sunset, low light",
    category: "Dark",
    font: "cormorant",
    cardStyle: "rounded",
    decorations: [],
    defaults: { bg: "#2a1810", accent: "#e8863c", secondary: "#3d241a", card: "#3a2118", ink: "#f7e8d8" },
    card: { bg: ["#3a2118", "#2e1a12", "#4a2a1c"], ink: "#f7e8d8", muted: "#c9a586", accent: "#e8863c", letter: "#fbf3df", letterInk: "#3d2c22" },
  },
  {
    name: "forest",
    retired: true,
    label: "Forest Night",
    blurb: "Deep green, after rain",
    category: "Dark",
    font: "cormorant",
    cardStyle: "rounded",
    decorations: [],
    defaults: { bg: "#121f17", accent: "#6fbf7f", secondary: "#1b2f24", card: "#16261c", ink: "#e4f2e6" },
    card: { bg: ["#16261c", "#101f15", "#1d3226"], ink: "#e4f2e6", muted: "#8fae97", accent: "#6fbf7f", letter: "#fbf3df", letterInk: "#37402a" },
  },
  {
    name: "peach",
    retired: true,
    label: "Peach Soda",
    blurb: "Fizzy peach, polka dots",
    category: "Soft",
    font: "baloo",
    cardStyle: "floating",
    decorations: [],
    defaults: { bg: "#fcefe2", accent: "#ef8f3c", secondary: "#fce7d2", card: "#fdf6ec", ink: "#5a3418" },
    card: { bg: ["#fdf0e3", "#fce7d2", "#fbe3c8"], ink: "#5a3418", muted: "#a97a4e", accent: "#ef8f3c", letter: "#fbf3df", letterInk: "#3d2c22" },
  },
  {
    name: "starry",
    label: "Starry Night",
    blurb: "Deep blue, tiny stars",
    category: "Dark",
    font: "cormorant",
    cardStyle: "rounded",
    decorations: ["stars"],
    defaults: { bg: "#141a30", accent: "#a8b8f0", secondary: "#232c4d", card: "#1b2340", ink: "#e9ecf7" },
    card: { bg: ["#1b2340", "#141a30", "#232c4d"], ink: "#e9ecf7", muted: "#9aa5c9", accent: "#a8b8f0", letter: "#e6d9bd", letterInk: "#322c40" },
  },
];

export function themeDef(name: string): ThemeDef | undefined {
  return THEMES.find((t) => t.name === name) ?? LEGACY_THEMES.find((t) => t.name === name);
}

// The picker, compressed (30 Dec 2026 audit): about twelve
// LAYOUTS, not thirty-six flat themes. A layout is a wall shape.
// Eleven layouts are the full looks, each bringing its own
// colours with it. The twelfth, Classic Wall, is the original
// wall shape, and every theme that was only ever a colourway of
// it is now presented as a colour preset under Classic instead
// of as a rival theme in one long grid.
//
// Nothing is renamed or removed. Every theme id above still
// resolves through themeDef, every saved wall keeps its exact
// id and rendering, and picking a preset saves that preset's
// original id. The mapping is derived from fullLook/retired
// rather than hand-listed, so a theme added later lands in the
// picker by itself and cannot be silently dropped. Retired
// colourways stay out of the preset list; the picker adds the
// wall's own back when that wall is on one, exactly as before.
// "custom" is deliberately in no layout: it is an editor for
// the owner's own colours, not a theme.
export interface ThemeLayout {
  /** "classic", or the full-look theme's own id. */
  id: string;
  label: string;
  blurb: string;
  /** The theme this layout saves, or null for Classic, whose
      saved id is whichever colour preset is picked. */
  theme: string | null;
  /** Colour preset ids offered under this layout. A full look
      has just itself; Classic has every colourway. */
  presets: string[];
}

export const CLASSIC_LAYOUT_ID = "classic";

// Removed as separate picker themes at Angelic's approval
// (30 Dec 2026). Only names that match a real theme here are
// hidden: Reading Room, Ocean Blue (already retired), Starry
// Night and Minimal. The other approved names (Feed,
// Magazine, Guestbook, Blush Diary, Constellation, Mono Ink,
// Sticky Notes, Bulletin Board) have no theme with that name
// in this catalogue, so nothing maps to them. In particular
// Timeline, Profile Grid, Phone Diary and Study Panel are
// kept: Timeline is the new-wall default. Hidden, never
// deleted: a wall wearing one keeps rendering, owner keeps
// it pinned. Legacy Dusk is not listed and is untouched.
export const PICKER_HIDDEN_THEMES: string[] = [
  "reading-room",
  "ocean",
  "starry",
  "minimal",
  // Scrapped from the picker at Angelic's approval on
  // 31 Dec 2026 after the phone screenshot review: Alien
  // loses to UFO, Aquarium loses to Reef, Strawberry
  // Lemonade and Retro Arcade fought their own text.
  // Hidden only: walls already wearing one keep rendering
  // and their owner keeps it pinned in the picker.
  "alien",
  // Instagram deleted from the picker at Angelic's word on
  // 31 Dec 2026, reversing the earlier keep. Hidden only:
  // a wall already wearing it keeps rendering and its
  // owner keeps it pinned, like the other scrapped themes.
  "profile-grid",
  "aquarium",
  "strawberry-lemonade",
  "retro-arcade",
];

export function isPickerHiddenTheme(name: string): boolean {
  return PICKER_HIDDEN_THEMES.includes(name);
}

/** The Classic Wall colour presets, in gallery order. */
export const CLASSIC_PRESETS: string[] = [...THEMES, ...LEGACY_THEMES]
  .filter((t) => !t.fullLook && !t.retired && !isPickerHiddenTheme(t.name))
  .map((t) => t.name);

// Angelic's order (30 Dec 2026): Simple Black leads because
// it is the default new walls start in, Study Panel and the
// two layouts people recognise follow, Classic Wall sits near
// the end as the original shape, and the playful two close
// the grid. A layout added later and not listed here lands
// after these rather than vanishing.
const THEME_LAYOUT_ORDER: string[] = [
  "simplicity",
  "simple-white",
  "study-panel",
  "timeline",
  "ufo",
  "fragments-post",
  "fragments-reef",
  "fragments-garden",
  "fragments-desk",
  "fragments-bakery",
  "fragments-camp",
  "fragments-records",
  "fragments-times",
  "phone-diary",
  "sakura",
  "library",
  "tech-terminal",
];

// Classic Wall's pastel gradient layout was scrapped from
// the picker on 31 Dec 2026. Its colour presets are not
// deleted: every preset id still resolves and renders for
// walls already wearing one, and that owner keeps their
// exact preset pinned in the picker. New picks come from
// the full layouts below.
export const THEME_LAYOUTS: ThemeLayout[] = [
  ...THEMES.filter((t) => t.fullLook && !isPickerHiddenTheme(t.name)).map((t) => ({
    id: t.name,
    label: t.label,
    blurb: t.blurb,
    theme: t.name,
    presets: [t.name],
  })),
].sort((a, b) => {
  const rank = (id: string) => {
    const i = THEME_LAYOUT_ORDER.indexOf(id);
    return i === -1 ? THEME_LAYOUT_ORDER.length : i;
  };
  return rank(a.id) - rank(b.id);
});

/** Which layout a saved or previewed theme belongs to. Retired
    colourways belong to Classic; "custom" belongs to none,
    because it is the editor, not a layout. */
export function layoutForTheme(name: string): ThemeLayout | undefined {
  if (name === CUSTOM_THEME_NAME) return undefined;
  const def = themeDef(name);
  if (!def) return undefined;
  if (def.fullLook)
    return (
      THEME_LAYOUTS.find((l) => l.id === def.name) ?? {
        // Picker-hidden full look: no layout tile, but the
        // wall wearing it still resolves to its own layout.
        id: def.name,
        label: def.label,
        blurb: def.blurb,
        theme: def.name,
        presets: [def.name],
      }
    );
  return {
    id: CLASSIC_LAYOUT_ID,
    label: "Classic Wall",
    blurb: "The original wall, in your pick of colours",
    theme: null,
    presets: CLASSIC_PRESETS,
  };
}

export function isClassicPreset(name: string): boolean {
  const def = themeDef(name);
  return !!def && !def.fullLook;
}

/** A legacy theme: one of the older presets. A wall already
    wearing one keeps it exactly, and its owner keeps seeing
    it in the picker, pinned as their current look, even
    though the compressed picker no longer lists every legacy
    colourway in the main grid. Dusk on /deon is the standing
    example: leave it, and its owner's access to it, alone. */
export function isLegacyTheme(name: string): boolean {
  return LEGACY_THEMES.some((t) => t.name === name);
}

// A new wall starts in Simple Black unless the person
// arrived through a wall whose theme was carried into
// sign-up. That carried theme wins; this is only the
// no-choice default.
export const NEW_WALL_THEME: ThemeName = "simplicity";

// "custom" is not a preset: it means the owner picked their own three
// colours, stored on the profile as custom_theme. It is a valid theme
// name everywhere a preset is, but it has no entry in THEMES — its
// variables are derived at runtime (see lib/custom-theme.ts).
export const CUSTOM_THEME_NAME = "custom" as const;

export type CardPalette = ThemeDef["card"];

export function cardPalette(name: string): CardPalette {
  return themeDef(name)?.card ?? THEMES[0].card;
}

export type ThemeName = ThemeDef["name"] | (typeof LEGACY_THEMES)[number]["name"] | typeof CUSTOM_THEME_NAME;

export const DEFAULT_THEME: ThemeName = "moonlight";

export function isThemeName(value: unknown): value is ThemeName {
  return (
    typeof value === "string" &&
    (value === CUSTOM_THEME_NAME ||
      THEMES.some((t) => t.name === value) ||
      LEGACY_THEMES.some((t) => t.name === value))
  );
}

export function themeLabel(name: string): string {
  if (name === CUSTOM_THEME_NAME) return "Custom";
  return themeDef(name)?.label ?? "Moonlight";
}
