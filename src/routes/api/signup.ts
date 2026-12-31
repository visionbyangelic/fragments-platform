import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { isReservedUsername, USERNAME_RE } from "@/lib/platform";
import { carriedTheme } from "@/lib/pending-wall";
import { NEW_WALL_THEME } from "@/lib/themes";
import {
  NEW_WALL_AVATAR,
  NEW_WALL_BANNER,
  NEW_WALL_BIO,
  NEW_WALL_CUSTOM_THEME,
  newWallOverrides,
  NEW_WALL_REACTIONS_ENABLED,
} from "@/lib/default-wall";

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
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

export const Route = createFileRoute("/api/signup")({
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
        const username = (body as { username?: unknown })?.username;
        const password = (body as { password?: unknown })?.password;
        // The look of the wall they came from, if they tapped
        // Create your wall on one. Only a real, currently
        // offered theme is honoured; anything else is ignored.
        const theme = carriedTheme((body as { theme?: unknown })?.theme);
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
        let createSignInClient: any;
        try {
          const mod = await import("@/lib/supabase-server");
          admin = mod.createAdminClient();
          createSignInClient = mod.createSignInClient;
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
        const forwarded = request.headers.get("x-forwarded-for")?.split(",");
        const ip =
          request.headers.get("x-real-ip") ||
          forwarded?.[forwarded.length - 1]?.trim() ||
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

        const email = `${crypto.randomUUID()}@no-email.myfragment.link`;
        const { data: created, error: createError } =
          await admin.auth.admin.createUser({
            email,
            password,
            email_confirm: true,
            user_metadata: { username: name, username_only: true },
          });
        if (createError || !created?.user) {
          const taken =
            !!createError &&
            /already|exists|registered/i.test(createError.message);
          return json(
            { error: taken ? "That username is taken" : "Sign up failed. Try again." },
            taken ? 409 : 500,
          );
        }
        const userId = created.user.id;

        // The wall is born with the account. Display name
        // starts as the username they picked. Fragment
        // updates and the newsletter start on (Angelic,
        // 31 Dec 2026); both turn off in the wall manager,
        // and a username-only wall has no real address
        // until its owner adds one. The username unique constraint
        // is the last word in a race: whoever inserts first
        // owns the name, and the loser's account is removed
        // again so no half-made sign-in is left behind.
        const { error: profileError } = await admin.from("profiles").insert({
          username: name,
          display_name: name,
          auth_user_id: userId,
          theme: theme ?? NEW_WALL_THEME,
          custom_theme: NEW_WALL_CUSTOM_THEME,
          theme_overrides: newWallOverrides(theme ?? NEW_WALL_THEME),
          bio: NEW_WALL_BIO,
          // Shared repo references, not per-user uploads:
          // every new wall points at the same two files.
          timeline_banner_url: NEW_WALL_BANNER,
          timeline_avatar_url: NEW_WALL_AVATAR,
          reactions_enabled: NEW_WALL_REACTIONS_ENABLED,
          email_notifications: true,
          newsletter_opt_in: true,
          newsletter_opt_in_at: new Date().toISOString(),
        });
        let profileCreated = !profileError;
        if (profileError) {
          console.error(
            "[signup] profile insert failed",
            profileError.code,
            profileError.message,
          );
          const { error: deleteError } =
            await admin.auth.admin.deleteUser(userId);
          if (!deleteError) {
            const taken = profileError.code === "23505";
            return json(
              {
                error: taken
                  ? "That username is taken"
                  : "Your wall could not be created. Try again.",
              },
              taken ? 409 : 500,
            );
          }
          // The account exists but its wall does not, and the
          // account could not be undone. Hand back a session
          // anyway: the gate's claim form is the recovery for
          // exactly this, prefilled with the name they picked.
          profileCreated = false;
        }

        // Sign in on a throwaway client, never the admin
        // one: a session stored on a shared client makes
        // later requests run as this person instead of
        // the service role.
        const { data, error } =
          await createSignInClient().auth.signInWithPassword({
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
          profile_created: profileCreated,
        });
      },
    },
  },
});
