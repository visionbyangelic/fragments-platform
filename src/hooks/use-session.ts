import { useCallback, useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import {
  claimAngelicProfile,
  createProfile,
  fetchProfileByAuthUserId,
  isReservedUsername,
  isUsernameAvailable,
  normalizeUsername,
  USERNAME_RE,
  type Profile,
} from "@/lib/platform";
import {
  carriedTheme,
  clearPendingProfile,
  clearPendingUsername,
  readPendingProfile,
} from "@/lib/pending-wall";

// A stalled token refresh or a held auth lock can leave these
// promises unsettled forever, which used to mean an endless
// "Opening your wall manager…". Every step gets a deadline now, and
// loading always ends, with an error the page can retry from.
const STEP_TIMEOUT_MS = 8000;

function withTimeout<T>(work: Promise<T>, label: string): Promise<T> {
  return Promise.race([
    work,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`${label} took too long`)), STEP_TIMEOUT_MS),
    ),
  ]);
}

// Where the wall lookup stands, said out loud instead of being
// guessed from "profile is null". Null used to mean three
// different things (not checked yet, checked and there is no
// wall, check failed), and the gate read all three as "show
// the claim form", which is how people who already had a wall
// got asked to pick a name again. Claim may only show on
// "none": checked, for this exact user, and there is no wall.
export type ProfileStatus = "unknown" | "loading" | "found" | "none" | "error";

// Coming back from Google, the address carries the sign-in
// code (or tokens) and Supabase is still exchanging it when
// the page first asks "who is signed in?". That first answer
// can be "nobody" a moment before the real session lands, so
// it must not count as settled, or the gate bounces a person
// who just signed in straight back to the sign-in page.
function authCallbackInUrl(): boolean {
  if (typeof window === "undefined") return false;
  const query = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  return query.has("code") || hash.has("access_token") || hash.has("refresh_token");
}

// Whose wall this browser last confirmed as its own. The
// server paint cannot know who is signed in, so a wall first
// paints as a visitor sees it; the owner then watched the
// visitor controls (Create your wall, Report, the leave
// pill) flash and vanish once the session landed. This hint
// is read before first paint by the boot script in __root,
// which holds the visitor-only controls back when the wall
// in the address is the remembered own wall, until the real
// session check settles it either way. It is a paint hint
// only: it grants nothing, and every owner action still
// waits for the confirmed profile.
export const OWN_WALL_HINT_KEY = "fragments-own-wall";

export interface OwnWallHint {
  id: string;
  username: string;
}

export function readOwnWallHint(): OwnWallHint | null {
  try {
    const raw = JSON.parse(localStorage.getItem(OWN_WALL_HINT_KEY) ?? "null") as OwnWallHint | null;
    return raw && typeof raw.id === "string" && typeof raw.username === "string" ? raw : null;
  } catch {
    return null;
  }
}

function rememberOwnWall(profile: Profile | null): void {
  try {
    if (profile) {
      localStorage.setItem(
        OWN_WALL_HINT_KEY,
        JSON.stringify({ id: profile.id, username: profile.username }),
      );
    } else {
      localStorage.removeItem(OWN_WALL_HINT_KEY);
    }
  } catch {
    /* storage is a convenience; the session still settles it */
  }
}

// Central auth state for the platform: the Supabase session plus the
// profile (wall) owned by the signed-in user, if they have claimed one.
export function useSession() {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileStatus, setProfileStatus] = useState<ProfileStatus>("unknown");
  // Whose wall the status above describes. A status earned by
  // one account must never be read as another account's answer.
  const [profileUserId, setProfileUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  // False until the first sign-in answer is trustworthy: the
  // stored session has been read, and any Google return code
  // in the address has finished exchanging. Pages that bounce
  // signed-out visitors to /login wait for this.
  const [initialised, setInitialised] = useState(false);
  const claimedFor = useRef<string | null>(null);
  // One automatic wall creation per account and picked name.
  // Auth events repeat; a name that was taken or a create
  // that failed must not be retried on every event. The
  // claim form is the recovery for those.
  const autoCreateTried = useRef<string | null>(null);
  // Every lookup takes a number. Only the newest lookup may
  // write state, so a slow answer for a previous account (or
  // a signed-out moment) can never land on top of the current
  // one and resurrect the claim form.
  const generation = useRef(0);
  const awaitingCallback = useRef(false);
  // Mirrors of the settled state, readable inside callbacks.
  // They decide whether a refresh is a first answer (show
  // loading) or a re-check of an answer already on screen
  // (stay silent). Re-checks used to flip loading on, which
  // unmounted the whole gate on every token refresh and
  // after every save, losing the owner's scroll place, and
  // flashed "Sign in" on the landing page.
  const settledRef = useRef<{
    userId: string | null;
    profile: Profile | null;
    status: ProfileStatus;
  }>({ userId: null, profile: null, status: "unknown" });
  // The lookup already running, so the duplicate answers
  // Supabase sends on load (INITIAL_SESSION beside our own
  // getSession) share one fetch instead of racing two.
  const inFlightRef = useRef<{ userId: string; work: Promise<void> } | null>(null);

  const refreshProfile = useCallback(async (s: Session | null, opts?: { dedupe?: boolean }) => {
    if (!s?.user) {
      generation.current++;
      inFlightRef.current = null;
      settledRef.current = { userId: null, profile: null, status: "unknown" };
      setProfile(null);
      setProfileStatus("unknown");
      setProfileUserId(null);
      setLoading(false);
      return;
    }
    const userId = s.user.id;
    if (opts?.dedupe && inFlightRef.current?.userId === userId) {
      return inFlightRef.current.work;
    }
    const work = (async () => {
      const gen = ++generation.current;
      const current = () => generation.current === gen;
      // Already showing this account's wall: re-check in
      // silence. The gate, the landing page and the wall
      // keep what they have until the fresh answer lands.
      const silent =
        settledRef.current.userId === userId &&
        settledRef.current.status === "found" &&
        settledRef.current.profile !== null;
      if (!silent) {
        setProfileStatus("loading");
        setProfileUserId(userId);
        setLoading(true);
      }
      let claimError: Error | null = null;
      try {
        // The platform owner's seeded profile links itself on
        // first sign-in. A failure here used to be swallowed,
        // and the wall then looked unclaimed. It is remembered
        // now and surfaced if no wall turns up; if the wall is
        // found anyway, the claim step clearly was not needed.
        if (claimedFor.current !== userId) {
          try {
            await withTimeout(claimAngelicProfile(), "Opening your wall manager");
            claimedFor.current = userId;
          } catch (err) {
            claimError = err instanceof Error ? err : new Error("Opening your wall manager failed");
          }
        }
        if (!current()) return;
        let found: Profile | null;
        try {
          found = await withTimeout(fetchProfileByAuthUserId(userId), "Opening your wall manager");
        } catch {
          // One fresh retry before calling it failed: a single
          // stalled read should not strand the owner.
          if (!current()) return;
          found = await withTimeout(fetchProfileByAuthUserId(userId), "Opening your wall manager");
        }
        if (!current()) return;
        if (!found && !claimError) {
          // They already picked a username before signing in
          // (typed on the sign-up page, then Continue with
          // Google). Asking them to pick it again on a claim
          // page is pointless (Angelic, 30 Dec 2026): if the
          // name is still free, their wall is created from it
          // right here and the gate opens on their account.
          // Taken, invalid, or a failed create falls through
          // to the claim form, which is recovery only now.
          const pending = readPendingProfile();
          const picked = normalizeUsername(pending.username ?? "");
          const attemptKey = `${userId}:${picked}`;
          if (
            picked &&
            USERNAME_RE.test(picked) &&
            !isReservedUsername(picked) &&
            autoCreateTried.current !== attemptKey
          ) {
            autoCreateTried.current = attemptKey;
            try {
              if (await withTimeout(isUsernameAvailable(picked), "Opening your wall manager")) {
                const carried = carriedTheme(pending.theme);
                const created = await withTimeout(
                  createProfile({
                    username: picked,
                    display_name: pending.display_name?.trim() || picked,
                    auth_user_id: userId,
                    ...(carried ? { theme: carried } : {}),
                  }),
                  "Opening your wall manager",
                );
                if (!current()) return;
                // Read the owner's own row back, so the gate
                // gets every owner-only field, not the public
                // shape the insert returned.
                found =
                  (await withTimeout(fetchProfileByAuthUserId(userId), "Opening your wall manager").catch(
                    () => null,
                  )) ?? created;
              }
            } catch {
              // Recovery below: claim form, prefilled.
              found = null;
            }
            if (!current()) return;
          }
        }
        if (found) {
          // Keep the very same object when nothing changed, so
          // effects keyed on the profile (the gate's form
          // drafts, the welcome dialog, theme application) do
          // not rerun and wipe unsaved typing on a re-check.
          const previous = settledRef.current.profile;
          const next =
            previous &&
            settledRef.current.userId === userId &&
            JSON.stringify(previous) === JSON.stringify(found)
              ? previous
              : found;
          settledRef.current = { userId, profile: next, status: "found" };
          rememberOwnWall(next);
          setProfile(next);
          setProfileStatus("found");
          setProfileUserId(userId);
          setLoadError(null);
          // The wall exists, so anything remembered from before
          // the account (a typed name, a carried theme) is done
          // with. Leaving it behind is what made the claim form
          // reappear prefilled with an already-taken name.
          clearPendingProfile();
        } else if (claimError) {
          // No wall and the linking step failed: that is an
          // error to retry, not proof there is no wall, so the
          // claim form stays shut.
          settledRef.current = { userId, profile: null, status: "error" };
          setProfile(null);
          setProfileStatus("error");
          setProfileUserId(userId);
          setLoadError(claimError.message);
        } else {
          settledRef.current = { userId, profile: null, status: "none" };
          rememberOwnWall(null);
          setProfile(null);
          setProfileStatus("none");
          setProfileUserId(userId);
          setLoadError(null);
        }
      } catch (err) {
        if (!current()) return;
        // A failed re-check must not tear down a gate that is
        // already open on a confirmed wall. Keep showing it;
        // the next re-check gets another chance.
        if (silent) return;
        settledRef.current = { userId, profile: null, status: "error" };
        setProfile(null);
        setProfileStatus("error");
        setProfileUserId(userId);
        setLoadError("Could not open your wall manager");
      } finally {
        if (current()) setLoading(false);
      }
    })();
    inFlightRef.current = { userId, work };
    try {
      await work;
    } finally {
      if (inFlightRef.current?.work === work) inFlightRef.current = null;
    }
  }, []);

  const load = useCallback(async () => {
    // Retrying from the error screen shows loading; retrying
    // with a wall already on screen must not blank it.
    if (settledRef.current.status !== "found") setLoading(true);
    setLoadError(null);
    try {
      const { data } = await withTimeout(supabase.auth.getSession(), "Checking your sign-in");
      if (data.session) {
        awaitingCallback.current = false;
        setSession(data.session);
        setInitialised(true);
        await refreshProfile(data.session, { dedupe: true });
      } else if (awaitingCallback.current) {
        // Google return still exchanging. Stay uninitialised
        // and loading; the auth event below settles it, and
        // the deadline in the effect turns a dead exchange
        // into a plain error instead of a bounce to sign in.
        return;
      } else {
        setSession(null);
        setInitialised(true);
        await refreshProfile(null);
      }
    } catch (err) {
      setInitialised(true);
      setLoadError(err instanceof Error ? err.message : "Could not check your sign-in");
      setLoading(false);
    }
  }, [refreshProfile]);

  useEffect(() => {
    awaitingCallback.current = authCallbackInUrl();
    let callbackDeadline: ReturnType<typeof setTimeout> | undefined;
    if (awaitingCallback.current) {
      callbackDeadline = setTimeout(() => {
        if (!awaitingCallback.current) return;
        awaitingCallback.current = false;
        setInitialised(true);
        setLoadError("Google sign-in did not finish. Try signing in again.");
        setLoading(false);
      }, STEP_TIMEOUT_MS);
    }
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (s) {
        awaitingCallback.current = false;
        if (callbackDeadline) clearTimeout(callbackDeadline);
        setInitialised(true);
      } else if (event === "SIGNED_OUT") {
        // However the sign-out happened, the remembered name
        // does not outlive it on a shared browser, and nor
        // does the own-wall paint hint.
        clearPendingUsername();
        rememberOwnWall(null);
        awaitingCallback.current = false;
        if (callbackDeadline) clearTimeout(callbackDeadline);
        setInitialised(true);
      } else if (awaitingCallback.current) {
        // A nobody answer while the Google code is still
        // exchanging settles nothing. Wait for the session.
        return;
      } else {
        setInitialised(true);
      }
      setSession(s);
      // A token refresh changes the session, not the wall.
      // Re-fetching the profile for it is what used to blank
      // the gate mid-scroll roughly every hour.
      if (event === "TOKEN_REFRESHED") return;
      // defer the profile lookup to avoid deadlocks inside the callback
      setTimeout(() => refreshProfile(s, { dedupe: true }), 0);
    });
    load();
    return () => {
      if (callbackDeadline) clearTimeout(callbackDeadline);
      sub.subscription.unsubscribe();
    };
  }, [refreshProfile, load]);

  const signOut = useCallback(async () => {
    generation.current++;
    claimedFor.current = null;
    autoCreateTried.current = null;
    // Before the network call, so the remembered username is
    // gone even if signing out itself stalls or fails.
    clearPendingUsername();
    rememberOwnWall(null);
    settledRef.current = { userId: null, profile: null, status: "unknown" };
    inFlightRef.current = null;
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
    setProfileStatus("unknown");
    setProfileUserId(null);
    setInitialised(true);
    setLoading(false);
  }, []);

  return {
    session,
    user: session?.user ?? null,
    profile,
    profileStatus,
    profileUserId,
    initialised,
    loading,
    loadError,
    retry: load,
    refreshProfile,
    signOut,
  };
}
