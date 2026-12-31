import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { seoHead } from "@/lib/seo";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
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
import { carriedTheme, mergePendingProfile, settleCarriedTheme } from "@/lib/pending-wall";

export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>): { theme?: string } => ({
    theme: typeof search.theme === "string" ? search.theme : undefined,
  }),
  head: () =>
    seoHead({
      title: "Sign in · Fragments",
      description: "Sign in to your Fragments wall.",
      path: "/login",
      noindex: true,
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
  // Only an explicit ?theme= carries: that is a tap on a
  // wall's own "Create your wall", passed along when they
  // bounce between sign-up and sign-in. A plain visit to
  // /login carries nothing, so the Create link below cannot
  // dress a new wall in Profile Grid, the site default, or
  // any other look remembered from an earlier journey; that
  // wall starts in Simple Black instead. Read from the route
  // search, which the server sees too, so the first client
  // render matches the server paint.
  const { theme: themeParam } = Route.useSearch();
  const carried = carriedTheme(themeParam);
  useEffect(() => {
    settleCarriedTheme(themeParam);
  }, [themeParam]);
  const submitting = useRef(false);

  // Already signed in? This page has nothing to ask. Go
  // straight to the gate instead of showing a sign-in form
  // to a person whose account is already open, which reads
  // as "it forgot me". A sign-in submitted here verifies
  // itself below before navigating, so the listener stands
  // aside while one is in flight.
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

  // The session must be readable back, as the same account,
  // before the gate is asked to open. Navigating on trust is
  // how a fresh sign-in could land on a gate that still saw
  // nobody and bounced straight back here.
  async function verifySession(expectedUserId?: string) {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    if (!data.session) {
      throw new Error("Sign in did not stick. Try again.");
    }
    if (expectedUserId && data.session.user.id !== expectedUserId) {
      throw new Error("Sign in did not stick. Try again.");
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    submitting.current = true;
    setBusy(true);
    try {
      const value = login.trim();
      if (value.includes("@")) {
        // Email sign-in goes straight to Supabase, as before.
        const { data, error } = await supabase.auth.signInWithPassword({
          email: value,
          password,
        });
        if (error) throw error;
        await verifySession(data.user?.id);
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
        const { data: set, error } = await supabase.auth.setSession({
          access_token: data.access_token,
          refresh_token: data.refresh_token,
        });
        if (error) throw error;
        await verifySession(set.user?.id);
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
      submitting.current = false;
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
      // Our own reset: a short myfragment.link/reset link
      // by email, no Supabase project-address redirect.
      // The answer is the same whether or not that email
      // is on a wall, so the form gives nothing away.
      const res = await fetch("/api/password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: resetEmail.trim() }),
      });
      if (!res.ok) throw new Error("Could not send the reset email");
      toast.success("If that email is on a wall, the reset link is on its way");
      setForgot(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send the reset email");
    } finally {
      setBusy(false);
    }
  }

  return (
    <CuteAuthShell title="Your people left you something." variant="login">
      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <CuteGoogleButton onClick={handleGoogle} disabled={busy} />
        <CuteDivider>or with a password</CuteDivider>
        <CuteField id="login" label="Wall name or email">
          <input
            id="login"
            type="text"
            required
            value={login}
            onChange={(e) => setLogin(e.target.value)}
            placeholder="your wall name or email"
            style={cuteInputStyle}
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
            placeholder="Your password"
            style={cuteInputStyle}
            autoComplete="current-password"
          />
        </CuteField>
        <button
          type="button"
          onClick={() => setForgot(true)}
          style={{
            ...cuteLinkStyle,
            alignSelf: "flex-end",
            fontSize: 14,
            padding: "4px 0",
            background: "none",
            border: 0,
            cursor: "pointer",
            fontFamily: "inherit",
            textDecoration: "underline",
          }}
        >
          Forgot password?
        </button>
        <CuteSubmit disabled={busy}>{busy ? "Please wait…" : "Open my wall"}</CuteSubmit>
      </form>
      {unconfirmed && (
        <form
          onSubmit={handleResend}
          style={{ display: "flex", flexDirection: "column", gap: 10, flexShrink: 0 }}
        >
          <p className="text-sm text-white/90">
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
              style={cuteInputStyle}
              autoComplete="email"
            />
          </CuteField>
          <button
            type="submit"
            disabled={busy}
            className="h-[50px] w-full shrink-0 rounded-[12px] bg-white text-[15px] font-extrabold text-[#2A1430] transition disabled:opacity-60"
          >
            {busy ? "Please wait…" : "Resend confirmation email"}
          </button>
        </form>
      )}
      {forgot && (
        <form
          onSubmit={handleForgot}
          style={{ display: "flex", flexDirection: "column", gap: 10, flexShrink: 0 }}
        >
          <p className="text-center text-xs text-white/85">
            Signed up with a username only? Add an email in Manage wall first, then reset here.
          </p>
          <CuteField id="reset-email" label="Email for the reset link">
            <input
              id="reset-email"
              type="email"
              required
              value={resetEmail}
              onChange={(e) => setResetEmail(e.target.value)}
              placeholder="you@email.com"
              style={cuteInputStyle}
              autoComplete="email"
            />
          </CuteField>
          <button
            type="submit"
            disabled={busy}
            className="h-[50px] w-full shrink-0 rounded-[12px] bg-white text-[15px] font-extrabold text-[#2A1430] transition disabled:opacity-60"
          >
            {busy ? "Please wait…" : "Send reset link"}
          </button>
        </form>
      )}
      <p style={{ margin: 0, textAlign: "center", fontSize: 14, flexShrink: 0 }}>
        New here?{" "}
        <Link
          to="/signup"
          search={carried ? { theme: carried } : undefined}
          style={{
            ...cuteLinkStyle,
            display: "inline-block",
            padding: 4,
            textDecoration: "underline",
          }}
        >
          Create your wall
        </Link>
      </p>
    </CuteAuthShell>
  );
}
