import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { seoHead } from "@/lib/seo";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  isReservedUsername,
  isUsernameAvailable,
  normalizeUsername,
  USERNAME_RE,
} from "@/lib/platform";
import {
  CuteAuthShell,
  CuteDivider,
  CuteField,
  CuteGoogleButton,
  CuteSubmit,
  cuteInputStyle,
  cuteLinkStyle,
} from "@/components/CuteAuth";
import { toast } from "sonner";
import {
  PENDING_PROFILE_KEY,
  carriedTheme,
  clearPendingProfile,
  mergePendingProfile,
  settleCarriedTheme,
} from "@/lib/pending-wall";

export const Route = createFileRoute("/signup")({
  // ?theme= carries the look of the wall a visitor fell for,
  // so their own wall is born wearing it.
  validateSearch: (search: Record<string, unknown>): { theme?: string } => ({
    theme: typeof search.theme === "string" ? search.theme : undefined,
  }),
  head: () =>
    seoHead({
      title: "Create your wall · Fragments",
      description: "Create your Fragments wall with a username and password, or continue with Google.",
      path: "/signup",
      noindex: true,
    }),
  component: SignupPage,
});

export { PENDING_PROFILE_KEY };

function SignupPage() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [passwordAgain, setPasswordAgain] = useState("");
  const [username, setUsername] = useState("");
  const [usernameState, setUsernameState] = useState<
    "idle" | "checking" | "ok" | "taken" | "invalid" | "reserved"
  >("idle");
  const [busy, setBusy] = useState(false);
  // The theme from the wall they came from, if they tapped
  // create on one: it arrives as ?theme= and is remembered
  // in localStorage so the Google return keeps it. No
  // ?theme= means a generic sign-up, which starts in
  // Timeline; a theme remembered from an earlier journey is
  // forgotten rather than silently reused. Read from the
  // route search, which the server sees too, so the first
  // client render matches the server paint.
  const { theme: themeParam } = Route.useSearch();
  const carried = carriedTheme(themeParam);
  useEffect(() => {
    settleCarriedTheme(themeParam);
  }, [themeParam]);
  const submitting = useRef(false);

  // Already signed in? Account creation is done; their gate
  // is the next step. Showing this form again is what made
  // people ask why creating an account sent them back to
  // sign in. A sign-up submitted here verifies itself below
  // before navigating, so the listener stands aside while
  // one is in flight.
  useEffect(() => {
    let cancelled = false;
    supabase.auth.getSession().then(({ data }) => {
      if (!cancelled && data.session && !submitting.current) {
        navigate({ to: "/gate" });
      }
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      if (s && !submitting.current) navigate({ to: "/gate" });
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, [navigate]);

  useEffect(() => {
    const name = normalizeUsername(username);
    if (!name) {
      setUsernameState("idle");
      return;
    }
    if (!USERNAME_RE.test(name)) {
      setUsernameState("invalid");
      return;
    }
    if (isReservedUsername(name)) {
      setUsernameState("reserved");
      return;
    }
    setUsernameState("checking");
    const t = setTimeout(async () => {
      try {
        setUsernameState((await isUsernameAvailable(name)) ? "ok" : "taken");
      } catch {
        setUsernameState("idle");
      }
    }, 450);
    return () => clearTimeout(t);
  }, [username]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const name = normalizeUsername(username);
    if (!USERNAME_RE.test(name)) {
      toast.error("Pick a username with 3 to 20 letters, numbers or underscores");
      return;
    }
    if (usernameState === "taken") {
      toast.error("That username is taken");
      return;
    }
    if (usernameState === "reserved") {
      toast.error("That name belongs to Fragments — pick another one");
      return;
    }
    if (password !== passwordAgain) {
      toast.error("Those passwords do not match");
      return;
    }
    submitting.current = true;
    setBusy(true);
    try {
      mergePendingProfile({
        username: name,
        display_name: name,
        ...(carried ? { theme: carried } : {}),
      });
      // Username and password only. The server creates the
      // account; email can be added later in the gate.
      const res = await fetch("/api/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: name, password, theme: carried }),
      });
      const data = (await res.json()) as {
        error?: string;
        access_token?: string;
        refresh_token?: string;
        profile_created?: boolean;
      };
      if (!res.ok) throw new Error(data.error ?? "Sign up failed");
      if (!data.access_token || !data.refresh_token) {
        throw new Error("Sign up failed");
      }
      const { data: set, error } = await supabase.auth.setSession({
        access_token: data.access_token,
        refresh_token: data.refresh_token,
      });
      if (error) throw error;
      // Read the session back before moving: the gate must
      // open for this new account, not bounce to sign in
      // because the session had not landed yet.
      const { data: readBack, error: readError } = await supabase.auth.getSession();
      if (readError) throw readError;
      if (!readBack.session || (set.user && readBack.session.user.id !== set.user.id)) {
        throw new Error("Account created, but sign in did not stick. Sign in with your wall name.");
      }
      if (data.profile_created) {
        // The wall was created with the account, in the name
        // they just picked. Nothing is left to claim, so the
        // remembered name and theme have done their job.
        clearPendingProfile();
        toast.success("Your wall is live");
      } else {
        // Rare recovery: account made, wall not. The gate
        // claim form stays as the way back, prefilled.
        toast.error("Account created, but your wall needs one more step in Manage wall.");
      }
      navigate({ to: "/gate" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Sign up failed");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  async function handleGoogle() {
    // The typed username rides through the Google redirect in
    // the same pending-profile slot the password path uses.
    // On the return their wall is created from it at once if
    // it is still free, so Google people who picked a name
    // skip the claim form too. Before this, tapping Google
    // silently threw the name away.
    const name = normalizeUsername(username);
    if (name) {
      if (!USERNAME_RE.test(name)) {
        toast.error(
          "Pick a username with 3 to 20 letters, numbers or underscores, or clear it and choose after Google",
        );
        return;
      }
      if (usernameState === "taken") {
        toast.error("That username is taken");
        return;
      }
      if (usernameState === "reserved") {
        toast.error("That name belongs to Fragments, pick another one");
        return;
      }
      mergePendingProfile({
        username: name,
        display_name: name,
        ...(carried ? { theme: carried } : {}),
      });
    }
    if (carried) mergePendingProfile({ theme: carried });
    setBusy(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${window.location.origin}/gate` },
      });
      if (error) throw error;
      // Success leaves this page for Google; nothing left to do here.
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Google sign-in failed");
      setBusy(false);
    }
  }

  return (
    <CuteAuthShell
      title="Claim your corner of the internet."
      variant="signup"
      previewName={normalizeUsername(username)}
    >
      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <CuteField
          id="username"
          label="Pick your wall name"
          status={
            usernameState === "checking"
              ? "Checking…"
              : usernameState === "taken"
                ? "Taken"
                : usernameState === "reserved"
                  ? "Reserved"
                  : usernameState === "invalid"
                    ? "3-20 letters, numbers, _"
                    : undefined
          }
        >
          <input
            id="username"
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="yourname"
            style={cuteInputStyle}
            autoComplete="username"
          />
        </CuteField>
        <CuteGoogleButton onClick={handleGoogle} disabled={busy} />
        <CuteDivider>or with a password</CuteDivider>
        <CuteField id="password" label="Password">
          <input
            id="password"
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Make one up"
            style={cuteInputStyle}
            autoComplete="new-password"
          />
        </CuteField>
        <CuteField id="password-again" label="Password again">
          <input
            id="password-again"
            type="password"
            required
            minLength={6}
            value={passwordAgain}
            onChange={(e) => setPasswordAgain(e.target.value)}
            placeholder="Same one"
            style={cuteInputStyle}
            autoComplete="new-password"
          />
        </CuteField>
        <CuteSubmit disabled={busy}>{busy ? "Please wait…" : "Create my wall"}</CuteSubmit>
      </form>
      <p style={{ margin: 0, textAlign: "center", fontSize: 14, flexShrink: 0 }}>
        Already have a wall?{" "}
        <Link
          to="/login"
          search={carried ? { theme: carried } : undefined}
          style={{
            ...cuteLinkStyle,
            display: "inline-block",
            padding: 4,
            textDecoration: "underline",
          }}
        >
          Sign in
        </Link>
      </p>
    </CuteAuthShell>
  );
}
