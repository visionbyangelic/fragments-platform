// The nine rotating colour worlds. The landing picks a fresh one
// on every load and refresh, never the same twice in a row, and
// login and signup inherit whichever world was shown last, so the
// whole visit feels like one place.

export type Palette = {
  name: string;
  bg: string;
  bg2: string;
  ink: string;
  muted: string;
  accent: string;
  onAccent: string;
  pocket: string;
  pocket2: string;
  pocketInk: string;
  pocketMuted: string;
  card: string;
  line: string;
  notes: string[];
};

export const PALETTES: Palette[] = [
  {
    name: "rich neutral",
    bg: "#e8ded2", bg2: "#d8c8b4", ink: "#2b2119", muted: "#6d5c4d",
    accent: "#8a4b2a", onAccent: "#fff8ec",
    pocket: "#4a382a", pocket2: "#38291e", pocketInk: "#f5eadc", pocketMuted: "#cbb493",
    card: "#fffdf8", line: "rgba(43,33,25,0.18)",
    notes: ["#fff8ec", "#e7d3b8", "#d9c2a3", "#efe4d2", "#cbb493", "#f3e7d3"],
  },
  {
    name: "deep teal",
    bg: "#0f3d3e", bg2: "#145052", ink: "#f3ead8", muted: "#b8cdc7",
    accent: "#d9a441", onAccent: "#2a1e05",
    pocket: "#082b2c", pocket2: "#062122", pocketInk: "#f3ead8", pocketMuted: "#9db8b0",
    card: "#f7ecd4", line: "rgba(243,234,216,0.28)",
    notes: ["#f7ecd4", "#d8e6da", "#e9d8ae", "#cfe0dc", "#f0dfc2", "#e2ecdf"],
  },
  {
    name: "navy coral",
    bg: "#16233f", bg2: "#1d3157", ink: "#f4efe6", muted: "#b7c2d6",
    accent: "#ff6b57", onAccent: "#33120a",
    pocket: "#0d1628", pocket2: "#0a1120", pocketInk: "#f4efe6", pocketMuted: "#93a5c4",
    card: "#fff6e8", line: "rgba(244,239,230,0.28)",
    notes: ["#fff6e8", "#ffd9cf", "#dbe6f5", "#f3e2c7", "#d7e8e2", "#f6e3da"],
  },
  {
    name: "forest cream",
    bg: "#e9e4d4", bg2: "#dfe5d2", ink: "#1e3325", muted: "#5d6f5f",
    accent: "#245c3a", onAccent: "#f2ecd9",
    pocket: "#1e4630", pocket2: "#163625", pocketInk: "#f2ecd9", pocketMuted: "#aec4ae",
    card: "#fffaf0", line: "rgba(30,51,37,0.18)",
    notes: ["#fffaf0", "#e3ecd8", "#f0dfbd", "#d8e4cf", "#efe6d2", "#e9efdc"],
  },
  {
    name: "charcoal amber",
    bg: "#232323", bg2: "#2e2a26", ink: "#f5ead6", muted: "#c2b6a4",
    accent: "#e8a33d", onAccent: "#2a1a05",
    pocket: "#171717", pocket2: "#101010", pocketInk: "#f5ead6", pocketMuted: "#a89a85",
    card: "#fff6e3", line: "rgba(245,234,214,0.28)",
    notes: ["#fff6e3", "#f0d9ae", "#e8e0d0", "#d9c8a8", "#efe4cf", "#e5d5b8"],
  },
  {
    name: "burgundy cream",
    bg: "#f1e6da", bg2: "#e8d8ce", ink: "#3d1f26", muted: "#7a5c60",
    accent: "#7c2438", onAccent: "#f6eadc",
    pocket: "#571c2b", pocket2: "#431523", pocketInk: "#f6eadc", pocketMuted: "#c9a3a8",
    card: "#fff8ec", line: "rgba(61,31,38,0.18)",
    notes: ["#fff8ec", "#efd9d2", "#e6d3bd", "#f2e4da", "#ddc8b8", "#f0dfd3"],
  },
  {
    name: "slate mint",
    bg: "#e6ebe9", bg2: "#d7e2de", ink: "#22313a", muted: "#5f737d",
    accent: "#177e70", onAccent: "#eef5f1",
    pocket: "#33454f", pocket2: "#273842", pocketInk: "#eef5f1", pocketMuted: "#a7bcc4",
    card: "#fffdf4", line: "rgba(34,49,58,0.18)",
    notes: ["#fffdf4", "#d9ece5", "#e2e8ec", "#f0e6cf", "#d4e6df", "#e6efe9"],
  },
  {
    name: "dark pocket",
    bg: "#191423", bg2: "#241b33", ink: "#f7efe3", muted: "#b9aec4",
    accent: "#ff7a66", onAccent: "#33120a",
    pocket: "#2a1f3d", pocket2: "#211832", pocketInk: "#f7efe3", pocketMuted: "#a99bbd",
    card: "#fffdf4", line: "rgba(247,239,227,0.28)",
    notes: ["#fffdf4", "#ffd7e0", "#ffe89a", "#cdeedd", "#d3e4fb", "#e7dcfb"],
  },
  {
    name: "pink diary",
    bg: "#ffeef3", bg2: "#fff5f8", ink: "#33261d", muted: "#9a8578",
    accent: "#e75484", onAccent: "#ffffff",
    pocket: "#ffe45c", pocket2: "#ffd94d", pocketInk: "#33261d", pocketMuted: "#6b5426",
    card: "#ffffff", line: "rgba(51,38,29,0.18)",
    notes: ["#ffffff", "#fff5f8", "#fff8d6", "#eaf7f0", "#eeeaff", "#ffeef3"],
  },
];

export const LAST_THEME_KEY = "fragments-landing-last-theme";

export function forcedThemeIdx(): number {
  const forced = new URLSearchParams(window.location.search).get("theme");
  return PALETTES.findIndex((p) => p.name.replace(" ", "-") === forced);
}

// Fresh random world for a landing load, excluding the last shown.
export function pickNextThemeIdx(): number {
  const forcedIdx = forcedThemeIdx();
  if (forcedIdx >= 0) {
    localStorage.setItem(LAST_THEME_KEY, String(forcedIdx));
    return forcedIdx;
  }
  const saved = Number(localStorage.getItem(LAST_THEME_KEY));
  const last = PALETTES[saved] ? saved : 2;
  let pick = Math.floor(Math.random() * (PALETTES.length - 1));
  if (pick >= last) pick += 1;
  localStorage.setItem(LAST_THEME_KEY, String(pick));
  return pick;
}

// The world the landing last showed, for login and signup to wear.
// A direct visit with no landing first picks one the same way.
export function inheritedThemeIdx(): number {
  const forcedIdx = forcedThemeIdx();
  if (forcedIdx >= 0) {
    localStorage.setItem(LAST_THEME_KEY, String(forcedIdx));
    return forcedIdx;
  }
  const saved = Number(localStorage.getItem(LAST_THEME_KEY));
  if (PALETTES[saved]) return saved;
  return pickNextThemeIdx();
}
