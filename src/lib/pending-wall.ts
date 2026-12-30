import { themeDef } from "@/lib/themes";

// The pending wall: what a visitor chose before they had an
// account, kept in localStorage so it survives every door into
// Fragments. A typed username rides through Google sign-in
// here, and so does the theme of the wall they fell for: tap
// "Create your own wall" on a Strawberry Lemonade wall and the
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
    const raw = JSON.parse(
      localStorage.getItem(PENDING_PROFILE_KEY) ?? "{}",
    ) as PendingProfile;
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

// A theme may only be carried if it is a real, currently
// offered theme. Retired legacy looks stay with the walls
// already wearing them, "custom" is somebody else's colours,
// and anything unknown in a hand-edited link is ignored
// quietly, never an error.
export function carriedTheme(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const def = themeDef(value);
  return def && !def.retired ? def.name : null;
}

// Read ?theme= off the current address, remember a valid one
// for the rest of the journey, and hand it back for display.
// Called on signup and login, whichever door they took.
export function rememberThemeFromUrl(): string | null {
  if (typeof window === "undefined") return null;
  const fromUrl = carriedTheme(
    new URLSearchParams(window.location.search).get("theme"),
  );
  if (fromUrl) mergePendingProfile({ theme: fromUrl });
  return fromUrl ?? carriedTheme(readPendingProfile().theme);
}
