import { isClassicPreset, isPickerHiddenTheme, themeDef } from "@/lib/themes";

// The pending wall: what a visitor chose before they had an
// account, kept in localStorage so it survives every door into
// Fragments. A typed username rides through Google sign-in
// here, and so does the theme of the wall they fell for: tap
// "Create your wall" on a Strawberry Lemonade wall and the
// wall you claim is born wearing Strawberry Lemonade (Angelic,
// 30 Dec 2026). localStorage is the carrier because the Google
// OAuth round trip leaves this site entirely and comes back to
// /gate; a query param alone would be dropped on that return,
// and the email confirmation link can be opened hours later in
// the same browser. The query param still starts the journey,
// so a shared create link works cold.

export const PENDING_PROFILE_KEY = "fragments-pending-profile";

export interface PendingProfile {
  username?: string;
  display_name?: string;
  theme?: string;
}

export function readPendingProfile(): PendingProfile {
  try {
    const raw = JSON.parse(localStorage.getItem(PENDING_PROFILE_KEY) ?? "{}") as PendingProfile;
    return raw && typeof raw === "object" ? raw : {};
  } catch {
    return {};
  }
}

export function mergePendingProfile(patch: PendingProfile): void {
  try {
    localStorage.setItem(
      PENDING_PROFILE_KEY,
      JSON.stringify({ ...readPendingProfile(), ...patch }),
    );
  } catch {
    /* storage is a convenience; the claim form still asks */
  }
}

export function clearPendingProfile(): void {
  try {
    localStorage.removeItem(PENDING_PROFILE_KEY);
  } catch {
    /* nothing to clear */
  }
}

// Signing out forgets the remembered name. The pending slot is
// read by whoever signs in next on this browser, and a name
// left behind would prefill their claim form, or worse, be
// auto-created as their wall. The carried theme is not
// identity and stays; only the name goes.
export function clearPendingUsername(): void {
  try {
    const pending = readPendingProfile();
    if (!pending.username && !pending.display_name) return;
    const { username: _username, display_name: _displayName, ...rest } = pending;
    if (Object.keys(rest).length === 0) {
      localStorage.removeItem(PENDING_PROFILE_KEY);
    } else {
      localStorage.setItem(PENDING_PROFILE_KEY, JSON.stringify(rest));
    }
  } catch {
    /* storage unavailable: nothing remembered to clear */
  }
}

// A theme may only be carried if it is a real, currently
// offered theme. Retired legacy looks stay with the walls
// already wearing them, "custom" is somebody else's colours,
// and anything unknown in a hand-edited link is ignored
// quietly, never an error.
export function carriedTheme(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const def = themeDef(value);
  return def && !def.retired && !isPickerHiddenTheme(def.name) && !isClassicPreset(def.name)
    ? def.name
    : null;
}

// Forget only the carried theme, keeping any typed name.
// A theme is a choice made on one wall, in one journey; it
// must not outlive that journey and dress a later, unrelated
// sign-up. That is how a generic visit to /login used to
// offer "Create your wall" still carrying Profile Grid (or
// the site default) from a wall seen days earlier, and how
// a plain sign-up could skip the Timeline default.
export function clearPendingTheme(): void {
  try {
    const pending = readPendingProfile();
    if (!pending.theme) return;
    const { theme: _theme, ...rest } = pending;
    if (Object.keys(rest).length === 0) {
      localStorage.removeItem(PENDING_PROFILE_KEY);
    } else {
      localStorage.setItem(PENDING_PROFILE_KEY, JSON.stringify(rest));
    }
  } catch {
    /* storage unavailable: nothing remembered to clear */
  }
}

// Settle the carried theme for an auth page arrival. Only an
// explicit ?theme= counts: that is the tap on a wall's own
// "Create your wall" (or bouncing between sign-in and
// sign-up inside that same journey, which passes the theme
// along in the address). Arriving with no theme is a fresh,
// generic journey, so any theme remembered from an earlier
// one is forgotten and the new wall will start in Timeline.
// The remembered copy still exists for the Google return,
// which lands on /gate with no query param to read.
export function settleCarriedTheme(explicit: unknown): string | null {
  const theme = carriedTheme(explicit);
  if (theme) mergePendingProfile({ theme });
  else clearPendingTheme();
  return theme;
}
