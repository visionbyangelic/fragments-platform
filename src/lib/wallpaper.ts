// Pictures already uploaded before 30 Dec 2026 still show:
// wallpaper, banner and profile picture URLs saved on the
// profile keep rendering from Supabase Storage. No new picture
// uploads exist anywhere in the app (Angelic, to save storage):
// shared default picture, shared cat cover and written text
// covers only, so the upload code itself is gone.
import { supabase } from "@/integrations/supabase/client";
import { LEGACY_THEMES, THEMES } from "@/lib/themes";
import { DEFAULT_AVATAR_URL } from "@/lib/default-wall";

const BUCKET = "wallpapers";
const AVATAR_BUCKET = "avatars";

/** Only our own storage URLs ever become a background. Parsed,
    not substring-matched: exact Supabase project origin, exact
    public-bucket path, picture extension, no quotes or spaces
    that could break out of the CSS url("...") it lands in. */
export function isWallpaperUrl(url: string): boolean {
  if (/["'\\\s]/.test(url)) return false;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  const projectUrl =
    import.meta.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  if (!projectUrl) return false;
  let project: URL;
  try {
    project = new URL(projectUrl);
  } catch {
    return false;
  }
  return (
    parsed.protocol === "https:" &&
    parsed.origin === project.origin &&
    (parsed.pathname.startsWith(`/storage/v1/object/public/${BUCKET}/`) ||
      parsed.pathname.startsWith(`/storage/v1/object/public/${AVATAR_BUCKET}/`)) &&
    /\.(jpe?g|png|webp|gif)$/i.test(parsed.pathname)
  );
}

/** A profile picture is either the owner's own upload in our
    storage, or the one shared default picture in the repo.
    The exact shared path only; no other local path passes. */
export function isAvatarUrl(url: string): boolean {
  return url === DEFAULT_AVATAR_URL || isWallpaperUrl(url);
}

/** The dark scrim that sits between a wallpaper picture and the
    wall's text, so words stay readable no matter how bright the
    picture is: darkest behind the hero title, lighter toward the
    edges. ChatGPT's suggestion, applied as given. */
const WALLPAPER_OVERLAY =
  "linear-gradient(to bottom, rgba(20, 15, 25, 0.55), rgba(20, 15, 25, 0.68), rgba(20, 15, 25, 0.58))";

/** The words over a wallpaper picture can only ever be light: a
    dark colour would vanish into the darkened picture. Six light
    choices, white first — the default when nothing is picked. */
export const WALLPAPER_TEXT_COLORS = [
  { name: "white", label: "White", value: "#ffffff" },
  { name: "cream", label: "Cream", value: "#fff3d6" },
  { name: "gold", label: "Soft gold", value: "#efd9a0" },
  { name: "blush", label: "Blush", value: "#fbdce8" },
  { name: "lavender", label: "Pale lavender", value: "#e3d9f8" },
  { name: "sky", label: "Pale sky", value: "#d6e9f8" },
] as const;

export type WallpaperTextColor = (typeof WALLPAPER_TEXT_COLORS)[number]["value"];

/** Only our own six light colours ever become wallpaper text. */
export function isWallpaperTextColor(value: unknown): value is WallpaperTextColor {
  return (
    typeof value === "string" &&
    (WALLPAPER_TEXT_COLORS as readonly { value: string }[]).some(
      (c) => c.value.toLowerCase() === value.toLowerCase(),
    )
  );
}

/** Paints the wallpaper over the theme's background on this page.
    Pass null (or anything that is not one of our storage URLs) and
    the theme's own background comes back. The text colour rides
    along: the words over the picture wear it, white when nothing
    was picked. */
export function applyWallpaperImage(url: string | null, textColor?: string | null): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (!url || !isWallpaperUrl(url)) {
    clearWallpaperImage();
    return;
  }
  root.style.setProperty("--wallpaper-image", `url("${url}")`);
  root.style.setProperty("--wallpaper-size", "cover");
  root.style.setProperty("--wallpaper-overlay", WALLPAPER_OVERLAY);
  if (isWallpaperTextColor(textColor)) {
    root.style.setProperty("--wallpaper-text", textColor);
  } else {
    root.style.removeProperty("--wallpaper-text");
  }
  // The wall's bare text (hero, headings, footer) goes photo-safe
  // white while a picture is behind it — see styles.css.
  root.classList.add("has-wallpaper");
}

/** Themes that are a full look, wallpaper included. Phone Diary's
    pink dots and Strawberry Lemonade's green sunburst are the theme,
    so an owner's wallpaper picture steps aside while the wall wears
    one of them. The picture is never deleted: it stays saved on the
    profile and comes back the moment another theme is picked.
    Without this, picking a full theme previewed beautifully, then
    the picture painted back over it on save and the wall looked
    unchanged (29 Dec 2026). */
// Derived from the fullLook flag in themes.ts, never hand-listed
// here again: the hand-duplicated list is exactly how a new full
// theme would have repeated the 29 Dec wallpaper bug.
const FULL_LOOK_THEMES = new Set(
  [...THEMES, ...LEGACY_THEMES].filter((t) => t.fullLook).map((t) => t.name),
);

export function themeOwnsWallpaper(theme: string | null | undefined): boolean {
  return !!theme && FULL_LOOK_THEMES.has(theme);
}

/** The same ten themes, asked about differently. Their finish
    CSS paints colours, type and card shape itself; owner
    overrides still win over it through
    theme-overrides-finish.css (30 Dec 2026). */
export function isFullLookTheme(theme: string | null | undefined): boolean {
  return themeOwnsWallpaper(theme);
}

/** Paints the owner's picture unless the theme brings its own
    wallpaper, in which case the theme's background stands. */
export function applyWallpaperForTheme(
  theme: string | null | undefined,
  url: string | null,
  textColor?: string | null,
): void {
  if (themeOwnsWallpaper(theme)) {
    clearWallpaperImage();
    return;
  }
  applyWallpaperImage(url, textColor);
}

export function clearWallpaperImage(): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.style.removeProperty("--wallpaper-image");
  root.style.removeProperty("--wallpaper-size");
  root.style.removeProperty("--wallpaper-overlay");
  root.style.removeProperty("--wallpaper-text");
  root.classList.remove("has-wallpaper");
}

function wallpaperPathFromUrl(url: string): string | null {
  const marker = `/storage/v1/object/public/${BUCKET}/`;
  const i = url.indexOf(marker);
  if (i < 0) return null;
  const path = decodeURIComponent(url.slice(i + marker.length));
  // Older profile pictures live in this bucket too. They are
  // deliberately excluded: adding, replacing or removing a
  // profile picture never deletes the stored picture.
  if (path.includes("/timeline-avatar-")) return null;
  return path;
}

/** Deletes a wallpaper or banner file by its public URL. Best
    effort — a leftover file is harmless, the wall no longer
    points at it. Profile pictures are never deleted here. */
export async function deleteWallpaperByUrl(url: string): Promise<void> {
  const path = wallpaperPathFromUrl(url);
  if (!path) return;
  try {
    await supabase.storage.from(BUCKET).remove([path]);
  } catch {
    /* ignore */
  }
}
