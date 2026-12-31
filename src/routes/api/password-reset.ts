import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { isInternalEmail } from "@/lib/auth-email";
import {
  passwordResetHtml,
  passwordResetSubject,
  passwordResetText,
} from "@/lib/password-reset-email-template";

// Our own password reset, end to end on myfragment.link.
//
// Supabase's reset link first lands on the long project
// address, then redirects here, and its email wears
// Supabase's template unless the dashboard one is kept in
// sync by hand. Instead: POST asks for a link, we store
// only a hash of a one-time token (migration 025), email
// a short myfragment.link/reset?token=... through Resend
// in Angelic's design, and PUT from the reset page swaps
// the password with the admin API. Links live 1 hour and
// work once, including when the swap itself fails.
//
// POST always answers the same, account or no account, so
// the form cannot be used to learn whose email is on a
// wall. Asks are capped per address and per network.

const FROM = "Fragments <hello@myfragment.link>";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text),
  );
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// 18 random bytes, 24 characters in the link: short to look
// at, far too many possibilities to guess inside an hour.
function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

async function loadAdmin(): Promise<any | null> {
  try {
    const mod = await import("@/lib/supabase-server");
    const admin = mod.createAdminClient() as any;
    admin.from("profiles");
    return admin;
  } catch {
    return null;
  }
}

function guard(request: Request): Response | null {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return json({ error: "Bad request" }, 403);
  }
  if (Number(request.headers.get("content-length") ?? 0) > 4096) {
    return json({ error: "Bad request" }, 413);
  }
  return null;
}

function callerIp(request: Request): string {
  const real = request.headers.get("x-real-ip");
  if (real) return real.trim();
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded.split(",").map((p) => p.trim()).filter(Boolean);
    if (parts.length) return parts[parts.length - 1];
  }
  return "unknown";
}

async function overLimit(admin: any, identifier: string, cap: number) {
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count } = await admin
    .from("login_attempts")
    .select("id", { count: "exact", head: true })
    .eq("identifier", identifier)
    .gte("created_at", since);
  return (count ?? 0) >= cap;
}

async function tally(admin: any, identifier: string) {
  await admin
    .from("login_attempts")
    .insert({ identifier, success: true })
    .then(() => undefined, () => undefined);
}

export const Route = createFileRoute("/api/password-reset")({
  server: {
    handlers: {
      // Ask for a reset link.
      POST: async ({ request }) => {
        const refused = guard(request);
        if (refused) return refused;
        // Same answer whatever happens below.
        const sent = json({ ok: true });
        try {
          let body: unknown;
          try {
            body = await request.json();
          } catch {
            return json({ error: "Bad request" }, 400);
          }
          const email = (body as { email?: unknown })?.email;
          if (typeof email !== "string") {
            return json({ error: "Bad request" }, 400);
          }
          const address = email.trim().toLowerCase();
          if (!EMAIL_RE.test(address) || isInternalEmail(address)) return sent;

          const admin = await loadAdmin();
          const resendKey = process.env.RESEND_API_KEY;
          if (!admin || !resendKey) {
            console.error("[password-reset] not set up: admin or Resend key missing");
            return sent;
          }

          // Cap asks per address and per network, tallied in
          // the same table the login throttle uses. The
          // address is hashed so the tally holds no emails.
          const addressKey = `password-reset:${await sha256(address)}`;
          const ipKey = `password-reset-ip:${callerIp(request)}`;
          if (
            (await overLimit(admin, addressKey, 5)) ||
            (await overLimit(admin, ipKey, 20))
          ) {
            return sent;
          }
          await tally(admin, addressKey);
          await tally(admin, ipKey);

          // Find the account holding this address. Small
          // enough to scan; the address itself never leaves
          // the server.
          let user: any = null;
          for (let page = 1; page <= 20 && !user; page++) {
            const { data: list, error: listError } =
              await admin.auth.admin.listUsers({ page, perPage: 200 })
                .catch((e: unknown) => ({ data: null, error: e }));
            if (listError) {
              console.error("[password-reset] user scan failed", listError);
              return sent;
            }
            const users = list?.users ?? [];
            user = users.find(
              (u: any) =>
                typeof u.email === "string" &&
                u.email.toLowerCase() === address &&
                u.email_confirmed_at,
            );
            if (users.length < 200) break;
          }
          if (!user) return sent;

          // A fresh ask replaces any older pending link.
          await admin
            .from("password_reset_tokens")
            .delete()
            .eq("auth_user_id", user.id);
          const linkToken = randomToken();
          const { error: storeError } = await admin
            .from("password_reset_tokens")
            .insert({
              token_hash: await sha256(linkToken),
              auth_user_id: user.id,
              expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
            });
          if (storeError) {
            console.error("[password-reset] token store failed", storeError);
            return sent;
          }

          const link = `${new URL(request.url).origin}/reset?token=${linkToken}`;
          const res = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${resendKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              from: FROM,
              to: [address],
              subject: passwordResetSubject(),
              text: passwordResetText(link),
              html: passwordResetHtml(link),
            }),
          }).catch(() => null);
          if (!res?.ok) {
            const detail = res ? await res.text().catch(() => "") : "";
            console.error(
              `[password-reset] Resend answered ${res?.status ?? "no response"}: ${detail.slice(0, 300)}`,
            );
            await admin
              .from("password_reset_tokens")
              .delete()
              .eq("auth_user_id", user.id);
          }
          return sent;
        } catch (err) {
          console.error("[password-reset] POST failed", err);
          return sent;
        }
      },

      // Spend the link: set the new password.
      PUT: async ({ request }) => {
        const refused = guard(request);
        if (refused) return refused;
        try {
          let body: unknown;
          try {
            body = await request.json();
          } catch {
            return json({ error: "Bad request" }, 400);
          }
          const token = (body as { token?: unknown })?.token;
          const password = (body as { password?: unknown })?.password;
          if (typeof token !== "string" || token.length < 20) {
            return json(
              { error: "This reset link has expired or was already used. Ask for a new one from the sign-in page." },
              400,
            );
          }
          if (typeof password !== "string" || password.length < 6) {
            return json(
              { error: "Choose a password of at least 6 characters." },
              400,
            );
          }
          if (password.length > 200) {
            return json({ error: "That password is too long." }, 400);
          }

          const admin = await loadAdmin();
          if (!admin) {
            return json(
              { error: "Password reset is not set up yet. Try again soon." },
              503,
            );
          }

          const hash = await sha256(token);
          const { data: row } = await admin
            .from("password_reset_tokens")
            .select("auth_user_id, expires_at")
            .eq("token_hash", hash)
            .maybeSingle();
          if (!row) {
            return json(
              { error: "This reset link has expired or was already used. Ask for a new one from the sign-in page." },
              400,
            );
          }
          // One use only, whatever happens next.
          await admin
            .from("password_reset_tokens")
            .delete()
            .eq("token_hash", hash);
          if (new Date(row.expires_at).getTime() < Date.now()) {
            return json(
              { error: "This reset link has expired. Ask for a new one from the sign-in page." },
              400,
            );
          }

          const { error } = await admin.auth.admin.updateUserById(
            row.auth_user_id,
            { password },
          );
          if (error) {
            console.error("[password-reset] password swap failed", error);
            return json(
              { error: "Could not change the password. Ask for a new reset link and try again." },
              500,
            );
          }
          return json({ ok: true });
        } catch (err) {
          console.error("[password-reset] PUT failed", err);
          return json(
            { error: "Could not change the password. Ask for a new reset link and try again." },
            500,
          );
        }
      },
    },
  },
});
