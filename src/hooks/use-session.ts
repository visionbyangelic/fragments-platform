import { useCallback, useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import {
  claimAngelicProfile,
  fetchProfileByAuthUserId,
  type Profile,
} from "@/lib/platform";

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

// Central auth state for the platform: the Supabase session plus the
// profile (wall) owned by the signed-in user, if they have claimed one.
export function useSession() {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const claimedFor = useRef<string | null>(null);

  const refreshProfile = useCallback(async (s: Session | null) => {
    if (!s?.user) {
      setProfile(null);
      setLoading(false);
      return;
    }
    try {
      // The platform owner's seeded profile links itself on first sign-in.
      if (claimedFor.current !== s.user.id) {
        claimedFor.current = s.user.id;
        await withTimeout(claimAngelicProfile(), "Opening your gate");
      }
      setProfile(
        await withTimeout(
          fetchProfileByAuthUserId(s.user.id),
          "Opening your gate",
        ),
      );
      setLoadError(null);
    } catch (err) {
      setProfile(null);
      setLoadError(
        err instanceof Error ? err.message : "Could not open your gate",
      );
    } finally {
      setLoading(false);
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
      setSession(data.session);
      await refreshProfile(data.session);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Could not check your sign-in",
      );
      setLoading(false);
    }
  }, [refreshProfile]);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      // defer the profile lookup to avoid deadlocks inside the callback
      setTimeout(() => refreshProfile(s), 0);
    });
    load();
    return () => sub.subscription.unsubscribe();
  }, [refreshProfile, load]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setProfile(null);
  }, []);

  return {
    session,
    user: session?.user ?? null,
    profile,
    loading,
    loadError,
    retry: load,
    refreshProfile,
    signOut,
  };
}
