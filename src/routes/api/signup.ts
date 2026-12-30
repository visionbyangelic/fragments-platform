import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { internalEmailFor } from "@/lib/auth-email";
import { isReservedUsername, USERNAME_RE } from "@/lib/platform";

// POST /api/signup — create a wall with just a username and
// password, no email (Angelic, 30 Dec 2026). Supabase Auth
// signs people in by email, so the account is created here
// with a hidden internal address and confirmed server-side.
// The owner adds a real email later in their gate for
// password recovery; until then the password is the only key.
//
// Why server-side: the browser signUp path would send a
// confirmation email to the internal address and leave the
// account unconfirmed forever. The admin API confirms at
// creation, so the person goes straight to claiming.
//
// Username uniqueness is held twice: the profiles table check
// here, and the internal address itself, which Auth keeps
// unique, so two people racing for one name cannot both win.
//
// Needs SUPABASE_SERVICE_ROLE_KEY in Vercel, same as
// /api/login. Without it this answers 503 and Google sign-up
// still works.

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export const Route = createFileRoute("/api/signup")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return json({ error: "Bad request" }, 400);
        }
        const username = (body as { username?: unknown })?.username;
        const password = (body as { password?: unknown })?.password;
        if (typeof username !== "string" || typeof password !== "string") {
          return json({ error: "Bad request" }, 400);
        }
        const name = username.trim().toLowerCase();
        if (!USERNAME_RE.test(name)) {
          return json(
            { error: "Pick a username with 3 to 20 letters, numbers or underscores" },
            400,
          );
        }
        if (isReservedUsername(name)) {
          return json(
            { error: "That name belongs to Fragments, pick another one" },
            400,
          );
        }
        if (password.length < 6 || password.length > 200) {
          return json({ error: "Password needs at least 6 characters" }, 400);
        }

        let admin: any;
        try {
          const mod = await import("@/integrations/supabase/client.server");
          admin = mod.supabaseAdmin;
          admin.from("profiles");
        } catch {
          return json(
            { error: "Username sign-up is not set up yet. Continue with Google for now." },
            503,
          );
        }

        // Account creation is the spam surface, so one address
        // gets a small hourly allowance. Tallies ride the same
        // login_attempts table the login throttle uses.
        const ip =
          request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
          request.headers.get("x-real-ip") ||
          "unknown";
        const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
        const { count } = await admin
          .from("login_attempts")
          .select("id", { count: "exact", head: true })
          .eq("identifier", "signup")
          .eq("ip", ip)
          .gte("created_at", since);
        if ((count ?? 0) >= 10) {
          return json(
            { error: "Too many sign-ups from here. Wait a bit and try again." },
            429,
          );
        }
        await admin
          .from("login_attempts")
          .insert({ identifier: "signup", success: true, ip })
          .then(() => undefined, () => undefined);

        const { data: existing } = await admin
          .from("profiles")
          .select("username")
          .eq("username", name)
          .maybeSingle();
        if (existing) {
          return json({ error: "That username is taken" }, 409);
        }

        const email = internalEmailFor(name);
        const { error: createError } = await admin.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: { username: name, username_only: true },
        });
        if (createError) {
          const taken = /already|exists|registered/i.test(createError.message);
          return json(
            { error: taken ? "That username is taken" : "Sign up failed. Try again." },
            taken ? 409 : 500,
          );
        }

        const { data, error } = await admin.auth.signInWithPassword({
          email,
          password,
        });
        if (error || !data.session) {
          return json(
            { error: "Account created. Sign in with your username and password." },
            500,
          );
        }
        return json({
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
        });
      },
    },
  },
});
