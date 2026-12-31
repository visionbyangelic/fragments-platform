import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { isInternalEmail } from "@/lib/auth-email";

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

        // One address, one account. Checked now so the person
        // hears it here, not after tapping a dead link. If the
        // scan itself fails, carry on: the swap on the tap
        // still refuses a taken address.
        for (let page = 1; page <= 20; page++) {
          const { data: list, error: listError } =
            await admin.auth.admin.listUsers({
              page,
              perPage: 200,
            }).catch((e: unknown) => ({ data: null, error: e }));
          if (listError) {
            console.error("[recovery-email] user scan failed", listError);
            break;
          }
          const users = list?.users ?? [];
          if (
            users.some(
              (u: any) =>
                u.id !== user.id &&
                typeof u.email === "string" &&
                u.email.toLowerCase() === address,
            )
          ) {
            return json(
              { error: "That email already belongs to another wall" },
              409,
            );
          }
          if (users.length < 200) break;
        }

        // Small allowance per account, tallied in the same
        // table the login throttle uses.
        const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
        const { count } = await admin
          .from("login_attempts")
          .select("id", { count: "exact", head: true })
          .eq("identifier", `recovery-email:${user.id}`)
          .gte("created_at", since);
        if ((count ?? 0) >= 5) {
          return json(
            { error: "Too many tries. Wait a bit and try again." },
            429,
          );
        }
        await admin
          .from("login_attempts")
          .insert({ identifier: `recovery-email:${user.id}`, success: true })
          .then(() => undefined, () => undefined);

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
            expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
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
            subject: "Confirm your Fragments recovery email",
            text: `Tap this link to make ${address} the recovery email for your Fragments wall. It works for 24 hours.\n\n${link}\n\nIf you did not ask for this, ignore this email. Nothing changes.`,
            html: `<p>Tap the button to make <strong>${address}</strong> the recovery email for your Fragments wall. It works for 24 hours.</p><p><a href="${link}" style="display:inline-block;background:#a91458;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:600">Confirm my email</a></p><p>If you did not ask for this, ignore this email. Nothing changes.</p>`,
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

        const { data: row } = await admin
          .from("recovery_email_tokens")
          .select("auth_user_id, email, expires_at")
          .eq("token_hash", await sha256(token))
          .maybeSingle();
        if (!row) return done("invalid");
        // One tap only, whatever happens next.
        await admin
          .from("recovery_email_tokens")
          .delete()
          .eq("token_hash", await sha256(token));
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
