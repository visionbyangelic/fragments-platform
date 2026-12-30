import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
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
  mergePendingProfile,
  rememberThemeFromUrl,
} from "@/lib/pending-wall";

export const Route = createFileRoute("/login")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { theme?: string } => ({
    theme: typeof search.theme === "string" ? search.theme : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Sign in · Fragments" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [resendEmail, setResendEmail] = useState("");
  // A visitor who tapped create on a wall but already has an
  // account lands here; the theme they loved is remembered in
  // case this account has not claimed its wall yet.
  const [carried] = useState<string | null>(() => rememberThemeFromUrl());

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const value = login.trim();
      if (value.includes("@")) {
        // Email sign-in goes straight to Supabase, as before.
        const { error } = await supabase.auth.signInWithPassword({
          email: value,
          password,
        });
        if (error) throw error;
      } else {
        // A wall name: the server finds the account's email and signs
        // in with it, so the email never reaches the browser.
        const res = await fetch("/api/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ login: value, password }),
        });
        const data = (await res.json()) as {
          error?: string;
          access_token?: string;
          refresh_token?: string;
        };
        if (!res.ok) throw new Error(data.error ?? "Sign in failed");
        if (!data.access_token || !data.refresh_token) {
          throw new Error("Sign in failed");
        }
        const { error } = await supabase.auth.setSession({
          access_token: data.access_token,
          refresh_token: data.refresh_token,
        });
        if (error) throw error;
      }
      navigate({ to: "/gate" });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Sign in failed";
      if (/not confirmed|confirm your email/i.test(message)) {
        // Signed up but never clicked the confirmation link. Show the
        // resend box instead of a dead-end error.
        setUnconfirmed(true);
        if (login.trim().includes("@")) setResendEmail(login.trim());
        toast.error("Your email is not confirmed yet. Resend the link below");
      } else {
        toast.error(message);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleResend(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: resendEmail.trim(),
        options: { emailRedirectTo: `${window.location.origin}/gate` },
      });
      if (error) throw error;
      toast.success("Confirmation email sent. Check your inbox and spam folder");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not resend the email");
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogle() {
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

  async function handleForgot(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(
        resetEmail.trim(),
        { redirectTo: `${window.location.origin}/reset-password` },
      );
      if (error) throw error;
      toast.success("Check your email for the reset link");
      setForgot(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send the reset email");
    } finally {
      setBusy(false);
    }
  }

  return (
    <CuteAuthShell
      title="Welcome"
      titleAccent="back"
      subtitle="Your fragments missed you."
      tape="your link"
    >
      <form onSubmit={handleSubmit}>
        <CuteGoogleButton onClick={handleGoogle} disabled={busy} />
        <CuteDivider>or with email or wall name</CuteDivider>
        <CuteField id="login" label="Email or wall name">
          <input
            id="login"
            type="text"
            required
            value={login}
            onChange={(e) => setLogin(e.target.value)}
            placeholder="you@email.com or yourname"
            className={cuteInputClass}
            autoComplete="username"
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
            autoComplete="current-password"
          />
        </CuteField>
        <CuteSubmit disabled={busy}>
          {busy ? "Please wait…" : "Sign in"}
        </CuteSubmit>
      </form>
      {unconfirmed && (
        <form onSubmit={handleResend} className="mt-4 rounded-[24px] bg-[var(--auth-input)] p-4">
          <p className="text-sm font-semibold text-[#8a7768]">
            Confirm your email first. Check spam, or resend it:
          </p>
          <CuteField id="resend-email" label="Your signup email">
            <input
              id="resend-email"
              type="email"
              required
              value={resendEmail}
              onChange={(e) => setResendEmail(e.target.value)}
              placeholder="you@email.com"
              className={`${cuteInputClass} bg-white`}
              autoComplete="email"
            />
          </CuteField>
          <button
            type="submit"
            disabled={busy}
            className="mt-3 h-[50px] w-full rounded-full border-2 border-[var(--auth-input)] bg-white text-[15px] font-extrabold shadow-[0_3px_0_rgba(0,0,0,0.06)] transition  disabled:opacity-60"
          >
            {busy ? "Please wait…" : "Resend confirmation email"}
          </button>
        </form>
      )}
      {forgot ? (
        <form onSubmit={handleForgot}>
          <p className="mb-2 text-center text-xs font-bold text-[#8a7768]">
            Signed up with a username only? Add an email in your
            gate first, then reset here.
          </p>
          <CuteField id="reset-email" label="Email for the reset link">
            <input
              id="reset-email"
              type="email"
              required
              value={resetEmail}
              onChange={(e) => setResetEmail(e.target.value)}
              placeholder="you@email.com"
              className={cuteInputClass}
              autoComplete="email"
            />
          </CuteField>
          <button
            type="submit"
            disabled={busy}
            className="mt-3 h-[50px] w-full rounded-full border-2 border-[var(--auth-input)] bg-white text-[15px] font-extrabold shadow-[0_3px_0_rgba(0,0,0,0.06)] transition  disabled:opacity-60"
          >
            {busy ? "Please wait…" : "Send reset link"}
          </button>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setForgot(true)}
          className="mt-3 block w-full text-center text-sm font-bold text-[#8a7768] hover:text-[var(--auth-accent)]"
        >
          Forgot your password?
        </button>
      )}
      <p className="mt-2 text-center text-sm font-bold text-[#8a7768]">
        New here?{" "}
        <Link
          to="/signup"
          search={carried ? { theme: carried } : undefined} className="font-extrabold text-[var(--auth-accent)] hover:underline">
          Claim your link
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
