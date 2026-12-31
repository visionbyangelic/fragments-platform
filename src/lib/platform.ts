import { supabase } from "@/integrations/supabase/client";
import { friendlyWriteError } from "@/lib/friendly-error";
import { isThemeName, NEW_WALL_THEME } from "@/lib/themes";
import {
  NEW_WALL_AVATAR,
  NEW_WALL_BANNER,
  NEW_WALL_BIO,
  NEW_WALL_CUSTOM_THEME,
  newWallOverrides,
  NEW_WALL_REACTIONS_ENABLED,
} from "@/lib/default-wall";
import type { CustomTheme } from "@/lib/custom-theme";
import type { ThemeOverrides } from "@/lib/theme-overrides";
import type { SocialLink, WallSections } from "@/lib/social";

// Platform-level data: profiles (one per wall), reports, account helpers.
// The generated Database type does not include our tables, so we use a
// loosely typed client for these queries.
const sb = supabase as unknown as {
  from: (table: string) => any;
  rpc: (fn: string, args?: Record<string, unknown>) => any;
};

export type Profile = {
  id: string;
  username: string;
  display_name: string;
  theme: string;
  custom_theme: CustomTheme | null;
  theme_overrides: ThemeOverrides | null;
  /** The owner's own picture behind the whole wall, or null for the
      theme's own background. */
  wallpaper_url: string | null;
  wallpaper_text_color: string | null;
  /** Timeline-only banner and profile picture (migration
      014), Angelic's one exception to no avatar on a wall.
      Rendered only while the wall wears Timeline; null
      before the migration and when unset, so the theme's
      own cover and circle stand. */
  timeline_banner_url: string | null;
  timeline_avatar_url: string | null;
  wall_open: boolean;
  /** Approve-first: new fragments wait hidden until the owner
      approves them. False when the column is not there yet
      (migration 010 not applied), so the wall behaves as before. */
  approve_mode: boolean;
  email_notifications: boolean;
  /** Owner switch (migration 016): false hides reaction
      buttons on the wall. Data is kept. True
      before the migration, exactly as walls behaved. */
  reactions_enabled: boolean;
  /** Newsletter consent (migration 015): explicit opt-in,
      default off, with the moment it was given. Owner-only;
      never in the public profile columns. False/null before
      the migration. */
  newsletter_opt_in: boolean;
  newsletter_opt_in_at: string | null;
  custom_prompt: string | null;
  bio: string | null;
  /** Profile richness (migration 012). Tagline, about and rules
      are kept in the database but no longer shown or edited;
      the introduction is enough. Currently remains visible. */
  tagline: string | null;
  about: string | null;
  rules: string | null;
  currently_label: string | null;
  currently_text: string | null;
  social_links: SocialLink[];
  sections: WallSections;
  qotd: string | null;
  featured_entry_id: string | null;
  /** Up to five featured fragments, in the order picked. */
  featured_entry_ids: string[];
  suspended: boolean;
  is_platform_admin: boolean;
  auth_user_id: string | null;
  created_at: string;
};

export const USERNAME_RE = /^[a-z0-9_]{3,20}$/;

// Names that would collide with routes or platform functions, look
// like they belong to the site, or impersonate a well-known platform.
// A username is one word, 3 to 20 characters (USERNAME_RE), so "less
// than 3" means characters, not words.
export const RESERVED_USERNAMES = new Set([
  "owner",
  "admin",
  "administrator",
  "moderator",
  "mod",
  "staff",
  "root",
  "webmaster",
  "contact",
  "info",
  "system",
  "support",
  "fragments",
  "login",
  "logout",
  "signup",
  "privacy",
  "terms",
  "faq",
  "signin",
  "reset",
  "gate",
  "heavenly-gate",
  "api",
  "app",
  "www",
  "mail",
  "help",
  "about",
  "index",
  "home",
  "settings",
  "platform",
  "official",
  "team",
  "beta",
  "test",
  "null",
  "undefined",
  // Popular platforms: nobody registers as one of them.
  "facebook",
  "instagram",
  "twitter",
  "tiktok",
  "youtube",
  "snapchat",
  "whatsapp",
  "telegram",
  "linkedin",
  "pinterest",
  "spotify",
  "twitch",
  "discord",
  "reddit",
  "threads",
  "meta",
  "google",
  "apple",
  "netflix",
]);

export function isReservedUsername(raw: string): boolean {
  return RESERVED_USERNAMES.has(normalizeUsername(raw));
}

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

// What a visitor's browser may receive about a wall. Auth id,
// notification switch and admin flag are owner-only and come
// through my_profile / all_profiles_admin instead.
const PUBLIC_PROFILE_COLUMNS =
  "id, username, display_name, theme, wall_open, suspended, created_at, custom_prompt, custom_theme, theme_overrides, bio, social_links, sections, qotd, featured_entry_id, wallpaper_url, wallpaper_text_color";

// approve_mode arrives with migration 010 and the profile
// richness fields with migration 012. Until a migration is
// applied, naming its columns fails the whole select, so the
// public fetch tries the full list first and quietly steps
// down: richness reads as unset and approve-first as off,
// exactly how walls behaved before each migration.
const PUBLIC_PROFILE_COLUMNS_WITH_APPROVE = `${PUBLIC_PROFILE_COLUMNS}, approve_mode`;
const PUBLIC_PROFILE_COLUMNS_FULL = `${PUBLIC_PROFILE_COLUMNS_WITH_APPROVE}, currently_label, currently_text`;
const PUBLIC_PROFILE_COLUMNS_TIMELINE = `${PUBLIC_PROFILE_COLUMNS_FULL}, timeline_banner_url, timeline_avatar_url`;
const PUBLIC_PROFILE_COLUMNS_REACTIONS = `${PUBLIC_PROFILE_COLUMNS_TIMELINE}, reactions_enabled`;
const PUBLIC_PROFILE_COLUMNS_FEATURED = `${PUBLIC_PROFILE_COLUMNS_REACTIONS}, featured_entry_ids`;

function asProfile(row: Record<string, unknown> | null): Profile | null {
  if (!row) return null;
  return {
    email_notifications: true,
    reactions_enabled: true,
    newsletter_opt_in: false,
    newsletter_opt_in_at: null,
    approve_mode: false,
    tagline: null,
    about: null,
    rules: null,
    currently_label: null,
    currently_text: null,
    timeline_banner_url: null,
    timeline_avatar_url: null,
    is_platform_admin: false,
    auth_user_id: null,
    ...row,
    featured_entry_ids: Array.isArray(row.featured_entry_ids)
      ? (row.featured_entry_ids as string[]).slice(0, 5)
      : row.featured_entry_id
        ? [row.featured_entry_id as string]
        : [],
  } as Profile;
}

export async function fetchProfileByUsername(username: string): Promise<Profile | null> {
  // Fullest column list first, stepping down past whichever
  // migration has not been applied yet. The last retry reads
  // the columns that have always existed, and its error, if it
  // still fails, is the real one and surfaces honestly.
  for (const columns of [
    PUBLIC_PROFILE_COLUMNS_FEATURED,
    PUBLIC_PROFILE_COLUMNS_REACTIONS,
    PUBLIC_PROFILE_COLUMNS_TIMELINE,
    PUBLIC_PROFILE_COLUMNS_FULL,
    PUBLIC_PROFILE_COLUMNS_WITH_APPROVE,
  ]) {
    const attempt = await sb
      .from("profiles")
      .select(columns)
      .eq("username", normalizeUsername(username))
      .maybeSingle();
    if (!attempt.error) {
      return asProfile(attempt.data as Record<string, unknown> | null);
    }
  }
  const { data, error } = await sb
    .from("profiles")
    .select(PUBLIC_PROFILE_COLUMNS)
    .eq("username", normalizeUsername(username))
    .maybeSingle();
  if (error) throw error;
  return asProfile(data as Record<string, unknown> | null);
}

export async function fetchProfileByAuthUserId(userId: string): Promise<Profile | null> {
  // Own profile in full, through the function that only ever
  // returns the caller's row. The userId argument is kept for
  // callers; the database trusts the session, not the argument.
  void userId;
  const { data, error } = await sb.rpc("my_profile");
  if (error) throw error;
  const rows = (data ?? []) as Profile[];
  return rows[0] ?? null;
}

export async function fetchAllProfiles(): Promise<Profile[]> {
  // Platform admin only; the function returns nothing otherwise.
  const { data, error } = await sb.rpc("all_profiles_admin");
  if (error) throw error;
  return (data ?? []) as Profile[];
}

export async function isUsernameAvailable(username: string): Promise<boolean> {
  const name = normalizeUsername(username);
  if (!USERNAME_RE.test(name) || RESERVED_USERNAMES.has(name)) return false;
  const existing = await fetchProfileByUsername(name);
  return !existing;
}

export async function createProfile(input: {
  username: string;
  display_name: string;
  auth_user_id: string;
  theme?: string;
  custom_theme?: CustomTheme | null;
}): Promise<Profile> {
  const username = normalizeUsername(input.username);
  const theme = isThemeName(input.theme) ? input.theme : NEW_WALL_THEME;
  const { data, error } = await sb
    .from("profiles")
    .insert({
      username,
      display_name: input.display_name.trim(),
      auth_user_id: input.auth_user_id,
      theme,
      custom_theme: input.custom_theme ?? NEW_WALL_CUSTOM_THEME,
    })
    .select(PUBLIC_PROFILE_COLUMNS)
    .single();
  if (error) throw error;
  const profile = asProfile(data as Record<string, unknown>);
  if (!profile) throw new Error("Profile did not come back");
  profile.auth_user_id = input.auth_user_id;
  // Insert grants do not cover these columns, update grants
  // do, so Angelic's starting look lands in a second write.
  // The pictures are shared repo references, not uploads.
  // Best effort with one retry: the wall exists either way,
  // and a failed styling write must not strand the account
  // back on the claim form.
  const defaults = {
    bio: NEW_WALL_BIO,
    theme_overrides: newWallOverrides(theme),
    timeline_banner_url: NEW_WALL_BANNER,
    timeline_avatar_url: NEW_WALL_AVATAR,
    reactions_enabled: NEW_WALL_REACTIONS_ENABLED,
  };
  for (let attempt = 0; attempt < 2; attempt++) {
    const { error: defaultsError } = await sb
      .from("profiles")
      .update(defaults)
      .eq("id", profile.id);
    if (!defaultsError) {
      Object.assign(profile, defaults);
      break;
    }
    if (attempt === 1) {
      console.error("[fragments] new wall defaults not saved", defaultsError);
    }
  }
  return profile;
}

export async function updateProfile(
  id: string,
  patch: Partial<
    Pick<
      Profile,
      "display_name" | "tagline" | "about" | "rules" | "currently_label" | "currently_text" | "theme" | "custom_theme" | "theme_overrides" | "wallpaper_url" | "wallpaper_text_color" | "timeline_banner_url" | "timeline_avatar_url" | "wall_open" | "approve_mode" | "email_notifications" | "newsletter_opt_in" | "newsletter_opt_in_at" | "custom_prompt" | "reactions_enabled" | "suspended" | "bio" | "social_links" | "sections" | "qotd" | "featured_entry_id" | "featured_entry_ids"
    >
  >, // custom_prompt is the owner's ask line, shown to every visitor.
): Promise<void> {
  const { error } = await sb.from("profiles").update(patch).eq("id", id);
  if (error) throw error;
}

// Links the seeded "angelic" profile to the platform owner's account.
// A no-op for every other signed-in user (the database function checks
// the caller's email).
export async function claimAngelicProfile(): Promise<void> {
  // The database function is a no-op for everyone but the
  // owner, so a real error here means the linking step
  // failed, not "not the owner". It used to be swallowed,
  // which made an existing wall look unclaimed and brought
  // the claim form back. Callers decide what a failure means.
  const { error } = await sb.rpc("claim_angelic_profile");
  if (error) throw error;
}

export async function reportWall(profileId: string, reason: string | null): Promise<void> {
  const { error } = await sb.from("reports").insert({ profile_id: profileId, reason });
  if (error) throw friendlyWriteError(error);
}

export type Report = {
  id: string;
  profile_id: string;
  reason: string | null;
  created_at: string;
};

export async function fetchReports(): Promise<Report[]> {
  const { data, error } = await sb
    .from("reports")
    .select("id, profile_id, reason, created_at")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as Report[];
}
