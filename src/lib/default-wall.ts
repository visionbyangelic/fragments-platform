import type { CustomTheme } from "@/lib/custom-theme";
import type { ThemeOverrides } from "@/lib/theme-overrides";

// A new wall starts in Simple Black (30 Dec 2026): black
// and white, the shared glasses-cat profile picture and a
// short bio. No cover, no decorations and no pink accent.
// The picture is a reference to a file already in the repo,
// never a copy in per-user storage, so a thousand new walls
// store no more picture bytes than one. A theme carried in
// from another wall still wins over the default. Existing
// walls are never rewritten to this; it is only written at
// creation. Reactions start off (Angelic, 30 Dec 2026);
// the owner can turn them on in the gate whenever.
export const NEW_WALL_BIO =
  "A living archive of memories, questions and kind words. Leave something behind, signed or anonymous.";
export const DEFAULT_AVATAR_URL = "/avatars/default-cat.jpg";
export const NEW_WALL_BANNER: string | null = null;
export const NEW_WALL_AVATAR = DEFAULT_AVATAR_URL;
export const NEW_WALL_REACTIONS_ENABLED = false;
export const NEW_WALL_CUSTOM_THEME: CustomTheme | null = null;
export const NEW_WALL_OVERRIDES: ThemeOverrides = {
  decorations: [],
};

// Tapping Twitter in the gate applies Angelic's exact look
// as a preset: shared cat cover, shared glasses-cat picture,
// pink accent, animated hearts, stars and flowers, and
// floating cards. It previews first and only lands on Save
// theme. Name and bio are never part of the preset.
export const TWITTER_PRESET_BANNER = "preset:cat";
export const TWITTER_PRESET_AVATAR = DEFAULT_AVATAR_URL;
export const TWITTER_PRESET_OVERRIDES: ThemeOverrides = {
  colors: { accent: "#f11ed4" },
  cardStyle: "floating",
  decorations: ["hearts", "stars", "flowers"],
};
