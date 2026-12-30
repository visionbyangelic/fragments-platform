import type { CustomTheme } from "@/lib/custom-theme";
import type { ThemeOverrides } from "@/lib/theme-overrides";

// A new wall starts as Angelic's wall does (30 Dec 2026):
// Twitter, the shared cat cover, the shared glasses-cat
// profile picture, her pink accent, floating cards and her
// decorations. The pictures are references to files already
// in the repo, never copies in per-user storage, so a
// thousand new walls store no more picture bytes than one.
// Existing walls are never rewritten to this; it is only
// written at creation. Her reactions-off choice is personal
// and is not copied: a new wall starts with reactions on.
export const NEW_WALL_BIO =
  "A living archive of memories, questions and kind words. Leave something behind, signed or anonymous.";
export const DEFAULT_AVATAR_URL = "/avatars/default-cat.jpg";
export const NEW_WALL_BANNER = "preset:cat";
export const NEW_WALL_AVATAR = DEFAULT_AVATAR_URL;
export const NEW_WALL_CUSTOM_THEME: CustomTheme = {
  bg: "#2b1d16",
  accent: "#e8a87c",
  ink: "#f7ead9",
};
export const NEW_WALL_OVERRIDES: ThemeOverrides = {
  colors: { accent: "#f11ed4" },
  cardStyle: "floating",
  decorations: ["hearts", "stars", "flowers"],
};
