import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { callerIp, claimRateLimit } from "@/lib/server-rate-limit";

// POST /api/login — sign in with a wall name instead of an email.
// The sign-in box sends the name (or an email) and the password; this
// route finds the account's real email server-side, signs in with it,
// and returns the session tokens for the browser to keep.
//
// The email never leaves the server: wall names are public, but the
// address behind one is not, so the lookup has to happen here with
// the service role key, never in the browser. Email sign-ins do not
// come through this route at all — the login page signs those in
// directly, so email login keeps working even before this key exists.
//
// Wall names are public, so guessing passwords against a name is
// easy: 5 wrong passwords in 15 minutes from one address locks
// that address out of that name, and 20 wrong tries from one
// address locks it out of every name (login_attempts, migrations
// 002 and 017). Keyed by address, not name alone, so a stranger
// cannot lock the owner out; a good sign-in clears the tally.
// Every failure
// answers the same generic message, so a wrong name and a wrong
// password look identical from outside.
//
// Needs SUPABASE_SERVICE_ROLE_KEY in Vercel. Until it is set the
// route answers 503 and name sign-in waits; email sign-in is
// unaffected.

const USERNAME_RE = /^[a-z0-9_]{3,20}$/;
const MAX_FAILURES = 5;
const LOCK_MINUTES = 15;

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

const WRONG = { error: "Incorrect name or password" };

export const Route = createFileRoute("/api/login")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const origin = request.headers.get("origin");
        if (origin && origin !== new URL(request.url).origin) {
          return json({ error: "Bad request" }, 403);
        }
        if (Number(request.headers.get("content-length") ?? 0) > 4096) {
          return json({ error: "Bad request" }, 413);
        }
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return json({ error: "Bad request" }, 400);
        }
        const login = (body as { login?: unknown })?.login;
        const password = (body as { password?: unknown })?.password;
        if (
          typeof login !== "string" ||
          typeof password !== "string" ||
          !login.trim() ||
          password.length < 6 ||
          password.length > 200
        ) {
          return json({ error: "Bad request" }, 400);
        }
        // This route is only for wall names. Emails sign in directly
        // from the login page and never reach here.
        const name = login.trim().toLowerCase();
        if (!USERNAME_RE.test(name) || name.includes("@")) {
          return json(WRONG, 401);
        }

        let admin: {
          from: (table: string) => any;
          auth: {
            admin: {
              getUserById: (userId: string) => Promise<{
                data: { user: { email?: string } | null };
              }>;
            };
            signInWithPassword: (creds: {
              email: string;
              password: string;
            }) => Promise<{
              data: {
                session: {
                  access_token: string;
                  refresh_token: string;
                } | null;
              };
              error: { message: string } | null;
            }>;
          };
        };
        let createSignInClient: any;
        try {
          const mod = await import("@/lib/supabase-server");
          admin = mod.createAdminClient() as typeof admin;
          createSignInClient = mod.createSignInClient;
          admin.from("profiles");
        } catch {
          return json(
            { error: "Name sign-in is not set up yet. Sign in with your email for now." },
            503,
          );
        }

        const ip = callerIp(request);
        const since = new Date(Date.now() - LOCK_MINUTES * 60 * 1000).toISOString();
        async function countFailures(byIpOnly: boolean): Promise<number> {
          let q = admin
            .from("login_attempts")
            .select("id", { count: "exact", head: true })
            .eq("success", false)
            .gte("created_at", since)
            .eq("ip", ip);
          if (!byIpOnly) q = q.eq("identifier", name);
          const { count, error } = await q;
          // Before migration 017 there is no ip column; fall back
          // to the old name-only tally rather than no throttle.
          if (error) {
            const { count: legacy } = await admin
              .from("login_attempts")
              .select("id", { count: "exact", head: true })
              .eq("identifier", name)
              .eq("success", false)
              .gte("created_at", since);
            return legacy ?? 0;
          }
          return count ?? 0;
        }
        const [nameFailures, ipFailures] = await Promise.all([
          countFailures(false),
          countFailures(true),
        ]);
        // Atomic attempt claims on top of the failure tally:
        // parallel guesses each spend a slot before any of
        // them is checked, so racing cannot multiply tries.
        const attemptsOk =
          (await claimRateLimit(admin, `login:${name}:${ip}`, 10, LOCK_MINUTES * 60)) &&
          (await claimRateLimit(admin, `login-ip:${ip}`, 40, LOCK_MINUTES * 60));
        if (!attemptsOk || nameFailures >= MAX_FAILURES || ipFailures >= MAX_FAILURES * 4) {
          return json(
            { error: "Too many wrong tries. Wait a bit and try again." },
            429,
          );
        }

        async function record(success: boolean): Promise<void> {
          try {
            const { error } = await admin
              .from("login_attempts")
              .insert({ identifier: name, success, ip });
            if (error) {
              await admin
                .from("login_attempts")
                .insert({ identifier: name, success });
            }
            if (success) {
              // A good sign-in clears this address's tally for
              // the name, so old typos cannot lock the owner
              // out on the next one. Old rows go too.
              await admin
                .from("login_attempts")
                .delete()
                .eq("identifier", name)
                .eq("ip", ip)
                .eq("success", false);
              await admin
                .from("login_attempts")
                .delete()
                .lt(
                  "created_at",
                  new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
                );
            }
          } catch {
            /* a lost tally never blocks a sign-in */
          }
        }

        const { data: profile } = await admin
          .from("profiles")
          .select("auth_user_id")
          .eq("username", name)
          .maybeSingle();
        const authUserId = (profile as { auth_user_id?: unknown } | null)?.auth_user_id;
        if (typeof authUserId !== "string" || !authUserId) {
          await record(false);
          return json(WRONG, 401);
        }

        let email: string | undefined;
        try {
          const { data } = await admin.auth.admin.getUserById(authUserId);
          email = data?.user?.email ?? undefined;
        } catch {
          email = undefined;
        }
        if (!email) {
          await record(false);
          return json(WRONG, 401);
        }

        // Throwaway client: signing in on the admin client
        // would leave this person's session on it for the
        // next request.
        const { data, error } =
          await createSignInClient().auth.signInWithPassword({ email, password });
        if (error || !data.session) {
          await record(false);
          return json(WRONG, 401);
        }
        await record(true);
        return json({
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
        });
      },
    },
  },
});
