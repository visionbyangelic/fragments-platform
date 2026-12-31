import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { isInternalEmail } from "@/lib/auth-email";
import {
  callerIp,
  claimRateLimit,
  lookupAuthUserByEmail,
} from "@/lib/server-rate-limit";
import {
  recoveryEmailHtml,
  recoveryEmailSubject,
  recoveryEmailText,
} from "@/lib/recovery-email-template";

// Recovery email for username-only accounts.
//
// Supabase's built-in email change is the wrong tool here:
// the current address is a hidden internal one that receives
// no mail, so secure email change can demand a confirmation
// nobody can tap, and the built-in mailer rate-limits hard.
// Instead: the signed-in owner asks here, we store only a
// hash of a one-time token (migration 024), email the link
// through Resend from hello@myfragment.link, and on the tap
// swap the address with the admin API, already confirmed.
// The new address proves itself by receiving the link; the
// old internal address is never emailed.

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

function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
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

export const Route = createFileRoute("/api/recovery-email")({
  server: {
    handlers: {
      POST: async ({ request }) => {
       try {
        const origin = request.headers.get("origin");
        if (origin && origin !== new URL(request.url).origin) {
          return json({ error: "Bad request" }, 403);
        }
        if (Number(request.headers.get("content-length") ?? 0) > 4096) {
          return json({ error: "Bad request" }, 413);
        }
        const token = request.headers
          .get("authorization")
          ?.replace(/^Bearer\s+/i, "");
        if (!token) return json({ error: "Sign in first" }, 401);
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
        if (!EMAIL_RE.test(address) || isInternalEmail(address)) {
          return json({ error: "That email does not look right" }, 400);
        }

        const admin = await loadAdmin();
        if (!admin) {
          return json(
            { error: "Adding email is not set up yet. Try again soon." },
            503,
          );
        }
        const resendKey = process.env.RESEND_API_KEY;
        if (!resendKey) {
          return json(
            { error: "Adding email is not set up yet. Try again soon." },
            503,
          );
        }

        const { data: authData, error: authError } =
          await admin.auth.getUser(token);
        const user = authData?.user;
        if (authError || !user) {
          return json({ error: "Sign in first" }, 401);
        }
        if (!isInternalEmail(user.email)) {
          return json(
            { error: "This account already has a real email" },
            409,
          );
        }

        // Rate limit first, before any lookup: a small
        // allowance per account and per network, claimed
        // atomically so parallel asks cannot race past it.
        const ip = callerIp(request);
        const withinLimits =
          (await claimRateLimit(admin, `recovery-email:${user.id}`, 5, 3600)) &&
          (await claimRateLimit(admin, `recovery-email-ip:${ip}`, 20, 3600));
        if (!withinLimits) {
          return json(
            { error: "Too many tries. Wait a bit and try again." },
            429,
          );
        }

        // One address, one account, checked with one indexed
        // lookup. The answer is the same either way: if the
        // address already belongs to another wall, no email is
        // sent and nothing here says so. The confirmation
        // simply never arrives, and the swap on the tap still
        // refuses a taken address as the last word.
        const holder = await lookupAuthUserByEmail(admin, address);
        if (holder && holder.id !== user.id) {
          return json({ ok: true });
        }

        // A fresh ask replaces any older pending link.
        await admin
          .from("recovery_email_tokens")
          .delete()
          .eq("auth_user_id", user.id);
        const linkToken = randomToken();
        const { error: storeError } = await admin
          .from("recovery_email_tokens")
          .insert({
            token_hash: await sha256(linkToken),
            auth_user_id: user.id,
            email: address,
            expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
          });
        if (storeError) {
          console.error("[recovery-email] token store failed", storeError);
          return json(
            { error: "Could not add that email. Try again." },
            500,
          );
        }

        const link = `${new URL(request.url).origin}/api/recovery-email?token=${linkToken}`;
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: FROM,
            to: [address],
            subject: recoveryEmailSubject(),
            text: recoveryEmailText(link),
            html: recoveryEmailHtml(link),
          }),
        }).catch(() => null);
        if (!res?.ok) {
          const detail = res ? await res.text().catch(() => "") : "";
          console.error(
            `[recovery-email] Resend answered ${res?.status ?? "no response"}: ${detail.slice(0, 300)}`,
          );
          await admin
            .from("recovery_email_tokens")
            .delete()
            .eq("auth_user_id", user.id);
          return json(
            { error: "The confirmation email could not be sent. Try again." },
            502,
          );
        }
        return json({ ok: true });
       } catch (err) {
        // Never let a throw reach the person as an empty
        // error object in a toast.
        console.error("[recovery-email] POST failed", err);
        return json(
          { error: "Could not add that email. Try again." },
          500,
        );
       }
      },

      GET: async ({ request }) => {
       try {
        const url = new URL(request.url);
        const done = (state: string) =>
          new Response(null, {
            status: 303,
            headers: { Location: `${url.origin}/gate?email=${state}` },
          });
        const token = url.searchParams.get("token") ?? "";
        if (token.length < 20) return done("invalid");

        const admin = await loadAdmin();
        if (!admin) return done("failed");

        // Claim the token atomically: delete and return in
        // one step, so two parallel taps cannot both spend
        // the same link. Only the request that deleted the
        // row proceeds, whatever happens next.
        const { data: claimed } = await admin
          .from("recovery_email_tokens")
          .delete()
          .eq("token_hash", await sha256(token))
          .select("auth_user_id, email, expires_at");
        const row = claimed?.[0];
        if (!row) return done("invalid");
        if (new Date(row.expires_at).getTime() < Date.now()) {
          return done("expired");
        }

        const { data: current } = await admin.auth.admin.getUserById(
          row.auth_user_id,
        );
        if (!current?.user || !isInternalEmail(current.user.email)) {
          return done("invalid");
        }
        const { error } = await admin.auth.admin.updateUserById(
          row.auth_user_id,
          { email: row.email, email_confirm: true },
        );
        if (error) {
          console.error("[recovery-email] email swap failed", error);
          const taken = /already|exists|registered/i.test(error.message ?? "");
          return done(taken ? "taken" : "failed");
        }
        return done("added");
       } catch (err) {
        console.error("[recovery-email] GET failed", err);
        const origin = new URL(request.url).origin;
        return new Response(null, {
          status: 303,
          headers: { Location: `${origin}/gate?email=failed` },
        });
       }
      },
    },
  },
});
