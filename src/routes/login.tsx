import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { GoogleMark } from "@/components/GoogleMark";
import { toast } from "sonner";
import { ShieldCheck } from "lucide-react";

export const Route = createFileRoute("/login")({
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
    <div className="flex min-h-screen items-center justify-center px-6">
      <div className="glass w-full max-w-sm rounded-4xl p-8">
        <div className="mb-6 text-center">
          <ShieldCheck className="mx-auto mb-3 h-8 w-8 text-primary" />
          <h1 className="font-serif text-3xl">Welcome back</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Sign in to open your gate: your fragments, your questions, your wall.
          </p>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Button
            type="button"
            onClick={handleGoogle}
            disabled={busy}
            className="h-14 w-full rounded-full text-base font-semibold shadow-lg"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white">
              <GoogleMark className="h-5 w-5" />
            </span>
            Continue with Google
          </Button>
          <p className="text-center text-xs text-muted-foreground">
            Fastest way in. No password to remember, no confirmation email
            to wait for.
          </p>
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="h-px flex-1 bg-border" />
            or slower, with your email or wall name
            <span className="h-px flex-1 bg-border" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="login">Email or wall name</Label>
            <Input
              id="login"
              type="text"
              required
              value={login}
              onChange={(e) => setLogin(e.target.value)}
              placeholder="you@example.com or yourname"
              className="bg-background/70"
              autoComplete="username"
            />
            <p className="text-xs text-muted-foreground">
              Your wall name works too, for example angelic.
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="bg-background/70"
              autoComplete="current-password"
            />
          </div>
          <Button type="submit" variant="outline" disabled={busy} className="w-full rounded-full">
            {busy ? "Please wait…" : "Sign in with email"}
          </Button>
        </form>
        {unconfirmed && (
          <form onSubmit={handleResend} className="mt-4 space-y-2 rounded-2xl border border-border p-4">
            <p className="text-sm text-muted-foreground">
              You signed up but have not confirmed your email yet. Check
              your spam or junk folder for the first link, or resend it:
            </p>
            <Label htmlFor="resend-email">Your signup email</Label>
            <Input
              id="resend-email"
              type="email"
              required
              value={resendEmail}
              onChange={(e) => setResendEmail(e.target.value)}
              placeholder="you@example.com"
              className="bg-background/70"
              autoComplete="email"
            />
            <Button type="submit" disabled={busy} variant="outline" className="w-full rounded-full">
              {busy ? "Please wait…" : "Resend confirmation email"}
            </Button>
          </form>
        )}
        {forgot ? (
          <form onSubmit={handleForgot} className="mt-4 space-y-2">
            <Label htmlFor="reset-email">Email for the reset link</Label>
            <Input
              id="reset-email"
              type="email"
              required
              value={resetEmail}
              onChange={(e) => setResetEmail(e.target.value)}
              placeholder="you@example.com"
              className="bg-background/70"
              autoComplete="email"
            />
            <Button
              type="submit"
              disabled={busy}
              variant="outline"
              className="w-full rounded-full"
            >
              {busy ? "Please wait…" : "Send reset link"}
            </Button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setForgot(true)}
            className="mt-4 block w-full text-center text-sm text-muted-foreground underline-offset-4 hover:underline"
          >
            Forgot your password?
          </button>
        )}
        <p className="mt-4 text-center text-sm text-muted-foreground">
          New here?{" "}
          <Link to="/signup" className="underline-offset-4 hover:underline">
            Claim your link
          </Link>
        </p>
      </div>
    </div>
  );
}
