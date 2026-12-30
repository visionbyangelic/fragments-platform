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
  readPendingProfile,
} from "@/lib/pending-wall";

// A stalled token refresh or a held auth lock can leave these
// promises unsettled forever, which used to mean an endless
// "Opening your gate…". Every step gets a deadline now, and
// loading always ends, with an error the page can retry from.
const STEP_TIMEOUT_MS = 8000;

function withTimeout<T>(work: Promise<T>, label: string): Promise<T> {
  return Promise.race([
    work,
    new Promise<never>((_, reject) =>
      setTimeout(
        () => reject(new Error(`${label} took too long`)),
        STEP_TIMEOUT_MS,
      ),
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
  return (
    query.has("code") ||
    hash.has("access_token") ||
    hash.has("refresh_token")
  );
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

  const refreshProfile = useCallback(async (s: Session | null) => {
    const gen = ++generation.current;
    const current = () => generation.current === gen;
    if (!s?.user) {
      setProfile(null);
      setProfileStatus("unknown");
      setProfileUserId(null);
      setLoading(false);
      return;
    }
    const userId = s.user.id;
    setProfileStatus("loading");
    setProfileUserId(userId);
    setLoading(true);
    let claimError: Error | null = null;
    try {
      // The platform owner's seeded profile links itself on
      // first sign-in. A failure here used to be swallowed,
      // and the wall then looked unclaimed. It is remembered
      // now and surfaced if no wall turns up; if the wall is
      // found anyway, the claim step clearly was not needed.
      if (claimedFor.current !== userId) {
        try {
          await withTimeout(claimAngelicProfile(), "Opening your gate");
          claimedFor.current = userId;
        } catch (err) {
          claimError =
            err instanceof Error ? err : new Error("Opening your gate failed");
        }
      }
      if (!current()) return;
      let found: Profile | null;
      try {
        found = await withTimeout(
          fetchProfileByAuthUserId(userId),
          "Opening your gate",
        );
      } catch {
        // One fresh retry before calling it failed: a single
        // stalled read should not strand the owner.
        if (!current()) return;
        found = await withTimeout(
          fetchProfileByAuthUserId(userId),
          "Opening your gate",
        );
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
            if (await withTimeout(isUsernameAvailable(picked), "Opening your gate")) {
              const carried = carriedTheme(pending.theme);
              const created = await withTimeout(
                createProfile({
                  username: picked,
                  display_name: pending.display_name?.trim() || picked,
                  auth_user_id: userId,
                  ...(carried ? { theme: carried } : {}),
                }),
                "Opening your gate",
              );
              if (!current()) return;
              // Read the owner's own row back, so the gate
              // gets every owner-only field, not the public
              // shape the insert returned.
              found =
                (await withTimeout(
                  fetchProfileByAuthUserId(userId),
                  "Opening your gate",
                ).catch(() => null)) ?? created;
            }
          } catch {
            // Recovery below: claim form, prefilled.
            found = null;
          }
          if (!current()) return;
        }
      }
      if (found) {
        setProfile(found);
        setProfileStatus("found");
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
        setProfile(null);
        setProfileStatus("error");
        setLoadError(claimError.message);
      } else {
        setProfile(null);
        setProfileStatus("none");
        setLoadError(null);
      }
    } catch (err) {
      if (!current()) return;
      setProfile(null);
      setProfileStatus("error");
      setLoadError(
        err instanceof Error ? err.message : "Could not open your gate",
      );
    } finally {
      if (current()) setLoading(false);
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const { data } = await withTimeout(
        supabase.auth.getSession(),
        "Checking your sign-in",
      );
      if (data.session) {
        awaitingCallback.current = false;
        setSession(data.session);
        setInitialised(true);
        await refreshProfile(data.session);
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
      setLoadError(
        err instanceof Error ? err.message : "Could not check your sign-in",
      );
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
      // defer the profile lookup to avoid deadlocks inside the callback
      setTimeout(() => refreshProfile(s), 0);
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
