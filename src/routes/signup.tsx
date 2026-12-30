import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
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
  cuteInputClass,
} from "@/components/CuteAuth";
import { toast } from "sonner";
import {
  PENDING_PROFILE_KEY,
  mergePendingProfile,
  rememberThemeFromUrl,
} from "@/lib/pending-wall";
import { CarriedThemeCard } from "@/components/CarriedTheme";

export const Route = createFileRoute("/signup")({
  // ?theme= carries the look of the wall a visitor fell for,
  // so their own wall is born wearing it.
  validateSearch: (
    search: Record<string, unknown>,
  ): { theme?: string } => ({
    theme: typeof search.theme === "string" ? search.theme : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Claim your link · Fragments" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SignupPage,
});

export { PENDING_PROFILE_KEY };

function SignupPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [usernameState, setUsernameState] = useState<"idle" | "checking" | "ok" | "taken" | "invalid" | "reserved">("idle");
  const [busy, setBusy] = useState(false);
  const [confirmSent, setConfirmSent] = useState(false);
  const [resendBusy, setResendBusy] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  // The theme from the wall they came from, if any. Remembered
  // in localStorage at once, so Google and the confirmation
  // email both keep it.
  const [carried] = useState<string | null>(() => rememberThemeFromUrl());

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  async function handleResend() {
    setResendBusy(true);
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email,
        options: { emailRedirectTo: `${window.location.origin}/gate` },
      });
      if (error) throw error;
      toast.success("Confirmation email sent again. Check your inbox and spam folder");
      setResendCooldown(60);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not resend the email");
    } finally {
      setResendBusy(false);
    }
  }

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
    setBusy(true);
    try {
      mergePendingProfile({
        username: name,
        display_name: name,
        ...(carried ? { theme: carried } : {}),
      });
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: `${window.location.origin}/gate` },
      });
      if (error) throw error;
      if (data.session) {
        toast.success("Account created. One last step: claim your wall");
        navigate({ to: "/gate" });
      } else {
        setConfirmSent(true);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Sign up failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogle() {
    // The typed username rides through the Google redirect in
    // the same pending-profile slot the email path uses, so the
    // claim form after the return is already filled with it.
    // Before this, tapping Google silently threw the name away.
    const name = normalizeUsername(username);
    if (name) {
      if (!USERNAME_RE.test(name)) {
        toast.error("Pick a username with 3 to 20 letters, numbers or underscores, or clear it and choose after Google");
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

  if (confirmSent) {
    return (
      <CuteAuthShell
        title="Check your"
        titleAccent="email"
        subtitle="One tap in your inbox and your wall is yours."
        tape="almost there"
      >
        <p className="text-[15px] font-semibold leading-relaxed">
          We sent a confirmation link to {email}. Open it, then sign in and
          your wall @{normalizeUsername(username)} will be waiting to claim.
        </p>
        <p className="mt-3 text-sm font-semibold text-[#8a7768]">
          No email yet? Check your spam or junk folder first, it loves
          hiding there. Still nothing after a minute? Resend it below.
        </p>
        <button
          type="button"
          onClick={handleResend}
          disabled={resendBusy || resendCooldown > 0}
          className="mt-4 h-[50px] w-full rounded-full border-2 border-[var(--auth-input)] bg-white text-[15px] font-extrabold shadow-[0_3px_0_rgba(0,0,0,0.06)] transition  disabled:opacity-60"
        >
          {resendBusy
            ? "Sending…"
            : resendCooldown > 0
              ? `Resend in ${resendCooldown}s`
              : "Resend confirmation email"}
        </button>
        <Link
          to="/login"
          className="mt-3 flex h-14 w-full items-center justify-center rounded-full bg-[var(--auth-accent)] text-base font-extrabold text-[var(--auth-on-accent)] shadow-[0_5px_0_rgba(0,0,0,0.18)] transition"
        >
          Go to sign in
        </Link>
      </CuteAuthShell>
    );
  }

  return (
    <CuteAuthShell
      title="Claim your"
      titleAccent="link"
      subtitle="Notes from your people, all in one place."
      tape="my link"
    >
      <CarriedThemeCard theme={carried} />
      <form onSubmit={handleSubmit}>
        <CuteGoogleButton onClick={handleGoogle} disabled={busy} />
        <CuteDivider>or with email</CuteDivider>
        <CuteField id="username" label="Username">
          <input
            id="username"
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="@ yourname"
            className={cuteInputClass}
            autoComplete="username"
          />
          {usernameState !== "idle" && (
            <p className="mx-1 mt-1.5 text-xs font-bold text-[#8a7a72]">
              {usernameState === "checking" && "Checking…"}
              {usernameState === "ok" && `Your link will be /${normalizeUsername(username)}`}
              {usernameState === "taken" && "That username is taken."}
              {usernameState === "reserved" && "That name belongs to Fragments — pick another one."}
              {usernameState === "invalid" &&
                "3 to 20 characters: small letters, numbers, underscores."}
            </p>
          )}
        </CuteField>
        <CuteField id="email" label="Email">
          <input
            id="email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@email.com"
            className={cuteInputClass}
            autoComplete="email"
          />
        </CuteField>
        <CuteField id="password" label="Password">
          <input
            id="password"
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className={cuteInputClass}
            autoComplete="new-password"
          />
        </CuteField>
        <CuteSubmit disabled={busy}>
          {busy ? "Please wait…" : "Create my wall"}
        </CuteSubmit>
      </form>
      <p className="mt-[10px] text-center text-sm font-bold text-[#8a7768]">
        Already have a wall?{" "}
        <Link
          to="/login"
          search={carried ? { theme: carried } : undefined} className="font-extrabold text-[var(--auth-accent)] hover:underline">
          Sign in
        </Link>
      </p>
      <p className="mt-3 text-center text-xs font-bold text-[#8a7768]">
        <Link to="/privacy" className="hover:underline">Privacy</Link>
        {" · "}
        <Link to="/terms" className="hover:underline">Terms</Link>
        {" · "}
        <Link to="/faq" className="hover:underline">FAQ</Link>
      </p>
    </CuteAuthShell>
  );
}
