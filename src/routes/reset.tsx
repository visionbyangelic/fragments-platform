import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { seoHead } from "@/lib/seo";
import { useState } from "react";
import {
  CuteAuthShell,
  CuteField,
  CuteSubmit,
  cuteInputStyle,
  cuteLinkStyle,
} from "@/components/CuteAuth";
import { toast } from "sonner";

// /reset?token=... — where our own reset email lands.
// The link is short and stays on myfragment.link the whole
// way: no Supabase project address, no redirect chain.
// The token is spent by /api/password-reset when the new
// password is submitted; it works once and lives 1 hour.
export const Route = createFileRoute("/reset")({
  validateSearch: (search: Record<string, unknown>): { token?: string } => ({
    token: typeof search.token === "string" ? search.token : undefined,
  }),
  head: () =>
    seoHead({
      title: "Choose a new password · Fragments",
      description: "Choose a new password for your Fragments wall.",
      path: "/reset",
      noindex: true,
    }),
  component: ResetPage,
});

function ResetPage() {
  const navigate = useNavigate();
  const { token } = Route.useSearch();
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [dead, setDead] = useState(!token);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== again) {
      toast.error("Those passwords do not match");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/password-reset", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: unknown;
      };
      if (!res.ok) {
        const message =
          typeof data.error === "string" && data.error
            ? data.error
            : "Could not change the password. Ask for a new reset link and try again.";
        if (/expired|already used/i.test(message)) setDead(true);
        throw new Error(message);
      }
      toast.success("Password changed. Sign in with your new one.");
      navigate({ to: "/login" });
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Could not change the password. Ask for a new reset link and try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <CuteAuthShell title="Let’s get you back in." variant="login">
      {dead ? (
        <>
          <p
            style={{
              margin: 0,
              textAlign: "center",
              fontSize: 15,
              lineHeight: 1.5,
              flexShrink: 0,
            }}
          >
            This reset link has expired or was already used. Ask for a new
            one from the sign-in page.
          </p>
          <Link
            to="/login"
            style={{
              ...cuteLinkStyle,
              display: "block",
              textAlign: "center",
              padding: 12,
              fontSize: 16,
              textDecoration: "underline",
              flexShrink: 0,
            }}
          >
            Back to sign in
          </Link>
        </>
      ) : (
        <form
          onSubmit={handleSubmit}
          style={{ display: "flex", flexDirection: "column", gap: 10 }}
        >
          <p
            style={{
              margin: 0,
              textAlign: "center",
              fontSize: 14,
              lineHeight: 1.5,
              flexShrink: 0,
            }}
          >
            Choose a new password for your wall.
          </p>
          <CuteField id="new-password" label="New password">
            <input
              id="new-password"
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="New password"
              style={cuteInputStyle}
              autoComplete="new-password"
            />
          </CuteField>
          <CuteField id="new-password-again" label="New password again">
            <input
              id="new-password-again"
              type="password"
              required
              minLength={8}
              value={again}
              onChange={(e) => setAgain(e.target.value)}
              placeholder="Same password again"
              style={cuteInputStyle}
              autoComplete="new-password"
            />
          </CuteField>
          <CuteSubmit disabled={busy}>
            {busy ? "Please wait…" : "Change password"}
          </CuteSubmit>
        </form>
      )}
    </CuteAuthShell>
  );
}
