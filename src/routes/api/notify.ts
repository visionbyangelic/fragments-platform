import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";

// POST /api/notify — tells a wall owner by email that something new
// landed on their wall. Called by the visitor's browser right after a
// fragment, question, capsule contribution, poll vote or quiz play is
// saved, with keepalive so it still goes out if they close the tab
// straight away.
//
// Nothing here trusts the caller: the email only goes to the wall's
// owner (looked up server-side, never from the request), only for a
// row that really exists and was created in the last 10 minutes, only
// if the owner has notifications on, and only once per row — the
// notification_log insert below is the dedupe, and a failed send
// removes it so a retry can still go through.
//
// Sending is via Resend, the same service that already sends the
// auth mail from hello@myfragment.link (wired in Supabase as SMTP;
// this route uses Resend's HTTP API instead, because a server route
// cannot speak SMTP). It needs two environment variables on the
// server, both set in Vercel:
//   RESEND_API_KEY — a Resend API key for the myfragment.link domain
//   SUPABASE_SERVICE_ROLE_KEY — from the Supabase dashboard (API settings)
// Until the Resend key is set the route is a graceful no-op: it logs
// why, answers 200 with { skipped }, and the site works exactly as
// before, just without emails. It never answers an error the send
// flow could trip over, because the visitor's fragment already
// landed and must never look like it failed.
//
// Capsule, poll and quiz emails need migration 011, which widens
// notification_log's kind check. Before it is applied those three
// kinds skip quietly at the dedupe insert (no email, no error);
// fragment and question emails work either way.
//
// A sealed fragment and a capsule contribution are never quoted in
// the email: even the owner cannot read them before their day, so
// the email only says one is waiting. Sender recording columns
// (sender_username, sender_visitor_id) are never selected here, so
// they cannot reach an inbox any more than a visitor browser.

type NotifyKind = "fragment" | "question" | "capsule" | "poll" | "quiz";

const SITE = "https://myfragment.link";
const FROM = "Fragments <hello@myfragment.link>";

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function isRecent(createdAt: string): boolean {
  const ageMs = Date.now() - new Date(createdAt).getTime();
  return ageMs >= 0 && ageMs <= 10 * 60 * 1000;
}

function longDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

// One simple styled template for every kind: a cream page, a white
// card, the words in a soft quote block when there are words the
// owner may read, and one pink button into the gate. Inline styles
// only, because email clients strip everything else.
function emailHtml(input: {
  ownerName: string;
  line: string;
  quote?: string;
  buttonLabel: string;
  gateUrl: string;
  wallUrl: string;
}): string {
  const quote = input.quote
    ? `<blockquote style="margin:20px 0;padding:16px 20px;background:#fff5f8;border-left:4px solid #e75480;border-radius:12px;font-family:Georgia,serif;font-size:18px;line-height:1.5;color:#33272c;">${escapeHtml(input.quote)}</blockquote>`
    : "";
  return [
    `<div style="background:#fff9f5;padding:32px 16px;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">`,
    `<div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #f3dbe4;border-radius:24px;padding:32px 28px;">`,
    `<p style="margin:0 0 4px;font-size:12px;letter-spacing:3px;color:#c98aa4;font-weight:600;">F R A G M E N T S</p>`,
    `<p style="margin:16px 0 0;font-size:16px;line-height:1.6;color:#33272c;">Hi ${escapeHtml(input.ownerName)},</p>`,
    `<p style="margin:10px 0 0;font-size:16px;line-height:1.6;color:#33272c;">${input.line}</p>`,
    quote,
    `<p style="margin:24px 0 0;"><a href="${escapeHtml(input.gateUrl)}" style="display:inline-block;background:#e75480;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 24px;border-radius:999px;">${escapeHtml(input.buttonLabel)}</a></p>`,
    `<p style="margin:20px 0 0;font-size:13px;line-height:1.6;color:#8a7580;">Your wall: <a href="${escapeHtml(input.wallUrl)}" style="color:#e75480;">${escapeHtml(input.wallUrl.replace("https://", ""))}</a></p>`,
    `<p style="margin:6px 0 0;font-size:13px;line-height:1.6;color:#8a7580;">You are getting this because email notifications are on for your wall. Turn them off any time in your gate, under Profile.</p>`,
    `</div></div>`,
  ].join("");
}

export const Route = createFileRoute("/api/notify")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return json({ error: "Bad request" }, 400);
        }
        const kind = (body as { kind?: unknown })?.kind;
        const id = (body as { id?: unknown })?.id;
        if (
          (kind !== "fragment" &&
            kind !== "question" &&
            kind !== "capsule" &&
            kind !== "poll" &&
            kind !== "quiz") ||
          typeof id !== "string" ||
          !/^[0-9a-f-]{36}$/i.test(id)
        ) {
          return json({ error: "Bad request" }, 400);
        }
        const notifyKind = kind as NotifyKind;

        const resendKey = process.env.RESEND_API_KEY;
        if (!resendKey) {
          console.warn(
            "[notify] RESEND_API_KEY is not set in Vercel, so no email was sent. " +
              "Set it to turn owner notifications on.",
          );
          return json({ skipped: "email not configured" });
        }

        // Server-only Supabase client (service role). Imported lazily:
        // route files ship to the client bundle, so this must never be
        // a top-level import.
        let admin: {
          from: (table: string) => any;
          auth: {
            admin: {
              getUserById: (userId: string) => Promise<{
                data: { user: { email?: string } | null };
              }>;
            };
          };
        };
        try {
          const mod = await import("@/integrations/supabase/client.server");
          admin = mod.supabaseAdmin as typeof admin;
          // Touch it once so a missing SUPABASE_URL / service key fails
          // here, inside this try, instead of further down.
          admin.from("profiles");
        } catch {
          console.warn(
            "[notify] Supabase service role is not configured, so no email was sent.",
          );
          return json({ skipped: "email not configured" });
        }

        // Find the row and, through it, whose wall it landed on.
        // Only columns the owner may already see are selected.
        let profileId: string | null = null;
        let createdAt: string | null = null;
        let senderName = "Anonymous";
        let subject = "";
        let line = "";
        let quote: string | undefined;
        let buttonLabel = "Open your gate";

        if (notifyKind === "fragment") {
          const { data: row, error } = await admin
            .from("entries")
            .select("id, profile_id, name, message, is_private, reveal_date, created_at")
            .eq("id", id)
            .maybeSingle();
          if (error || !row) return json({ error: "Not found" }, 404);
          profileId = row.profile_id as string;
          createdAt = row.created_at as string;
          if (typeof row.name === "string" && row.name.trim()) {
            senderName = row.name.trim();
          }
          const sealed =
            typeof row.reveal_date === "string" &&
            new Date(row.reveal_date).getTime() > Date.now();
          const onlyForOwner = row.is_private === true;
          if (sealed) {
            subject = "Someone left you a sealed fragment on Fragments";
            line = `<strong>${escapeHtml(senderName)}</strong> left a sealed fragment${onlyForOwner ? " only for you" : " on your wall"}. It opens on ${escapeHtml(longDate(row.reveal_date as string))}, not even you can read it before then.${onlyForOwner ? " Even after that day it stays private, never on your public wall." : ""}`;
          } else if (onlyForOwner) {
            // Private means the owner is the only reader, so the
            // email may quote it to them, and says plainly that
            // it is not on the public wall.
            subject = "Someone left you a private fragment on Fragments";
            line = `<strong>${escapeHtml(senderName)}</strong> left this only for you. It never shows on your public wall:`;
            quote = row.message as string;
          } else {
            subject = "Someone left a fragment on your wall";
            line = `<strong>${escapeHtml(senderName)}</strong> left this on your wall:`;
            quote = row.message as string;
          }
        } else if (notifyKind === "question") {
          const { data: row, error } = await admin
            .from("questions")
            .select("id, profile_id, name, question, created_at")
            .eq("id", id)
            .maybeSingle();
          if (error || !row) return json({ error: "Not found" }, 404);
          profileId = row.profile_id as string;
          createdAt = row.created_at as string;
          if (typeof row.name === "string" && row.name.trim()) {
            senderName = row.name.trim();
          }
          subject = "Someone asked you a question on Fragments";
          line = `<strong>${escapeHtml(senderName)}</strong> asked you a question:`;
          quote = row.question as string;
          buttonLabel = "Answer it in your gate";
        } else if (notifyKind === "capsule") {
          // The message itself is never selected: a capsule stays
          // sealed until its day, owner included.
          const { data: row, error } = await admin
            .from("capsule_contributions")
            .select("id, capsule_id, name, created_at")
            .eq("id", id)
            .maybeSingle();
          if (error || !row) return json({ error: "Not found" }, 404);
          const { data: capsule, error: capsuleError } = await admin
            .from("capsules")
            .select("id, profile_id, title, reveal_date")
            .eq("id", row.capsule_id as string)
            .maybeSingle();
          if (capsuleError || !capsule) return json({ error: "Not found" }, 404);
          profileId = capsule.profile_id as string;
          createdAt = row.created_at as string;
          if (typeof row.name === "string" && row.name.trim()) {
            senderName = row.name.trim();
          }
          subject = "Someone added to your time capsule on Fragments";
          line = `<strong>${escapeHtml(senderName)}</strong> sealed something into your capsule “${escapeHtml(capsule.title as string)}”. It opens on ${escapeHtml(longDate(capsule.reveal_date as string))}, and nobody can read it before then.`;
        } else if (notifyKind === "poll") {
          const { data: row, error } = await admin
            .from("poll_votes")
            .select("id, poll_id, option_index, created_at")
            .eq("id", id)
            .maybeSingle();
          if (error || !row) return json({ error: "Not found" }, 404);
          const { data: poll, error: pollError } = await admin
            .from("polls")
            .select("id, profile_id, question, options")
            .eq("id", row.poll_id as string)
            .maybeSingle();
          if (pollError || !poll) return json({ error: "Not found" }, 404);
          profileId = poll.profile_id as string;
          createdAt = row.created_at as string;
          const options = Array.isArray(poll.options) ? poll.options : [];
          const picked = options[row.option_index as number];
          subject = "Someone voted in your poll on Fragments";
          line =
            typeof picked === "string" && picked.trim()
              ? `Someone voted in your poll “${escapeHtml(poll.question as string)}” and picked “${escapeHtml(picked)}”.`
              : `Someone voted in your poll “${escapeHtml(poll.question as string)}”.`;
        } else {
          const { data: row, error } = await admin
            .from("quiz_attempts")
            .select("id, quiz_id, player_name, score, total, created_at")
            .eq("id", id)
            .maybeSingle();
          if (error || !row) return json({ error: "Not found" }, 404);
          const { data: quiz, error: quizError } = await admin
            .from("quizzes")
            .select("id, profile_id, title")
            .eq("id", row.quiz_id as string)
            .maybeSingle();
          if (quizError || !quiz) return json({ error: "Not found" }, 404);
          profileId = quiz.profile_id as string;
          createdAt = row.created_at as string;
          if (typeof row.player_name === "string" && row.player_name.trim()) {
            senderName = row.player_name.trim();
          }
          subject = "Someone played your quiz on Fragments";
          line = `<strong>${escapeHtml(senderName)}</strong> played your quiz “${escapeHtml(quiz.title as string)}” and scored ${row.score as number}/${row.total as number}.`;
        }

        if (!profileId || !createdAt) return json({ error: "Not found" }, 404);
        if (!isRecent(createdAt)) {
          return json({ skipped: "stale" });
        }

        const { data: profile, error: profileError } = await admin
          .from("profiles")
          .select("id, username, display_name, email_notifications, auth_user_id")
          .eq("id", profileId)
          .maybeSingle();
        if (profileError || !profile) return json({ error: "Not found" }, 404);
        if (profile.email_notifications === false) {
          return json({ skipped: "owner opted out" });
        }

        // Dedupe: one email per row, ever.
        const { error: logError } = await admin.from("notification_log").insert({
          kind: notifyKind,
          row_id: id,
          profile_id: profile.id as string,
        });
        if (logError) {
          // 23505 = already logged, i.e. already sent.
          if ((logError as { code?: string }).code === "23505") {
            return json({ skipped: "already sent" });
          }
          // Anything else (for capsule/poll/quiz before migration
          // 011 widens the kind check, this is that): without the
          // dedupe row a retry could send twice, so send nothing
          // and say so in the log instead of failing the visitor.
          console.warn(
            `[notify] Could not record the ${notifyKind} notification, so no email was sent:`,
            (logError as { message?: string }).message ?? logError,
          );
          return json({ skipped: "could not record the notification" });
        }

        let ownerEmail: string | undefined;
        if (typeof profile.auth_user_id === "string" && profile.auth_user_id) {
          try {
            const { data } = await admin.auth.admin.getUserById(
              profile.auth_user_id,
            );
            ownerEmail = data?.user?.email ?? undefined;
          } catch {
            ownerEmail = undefined;
          }
        }
        if (!ownerEmail) {
          await admin
            .from("notification_log")
            .delete()
            .eq("kind", notifyKind)
            .eq("row_id", id);
          return json({ skipped: "owner has no email address" });
        }

        const wallUrl = `${SITE}/${profile.username as string}`;
        const gateUrl = `${SITE}/gate`;
        const ownerName =
          (profile.display_name as string)?.trim() ||
          (profile.username as string);

        // The plain-text twin of the styled card. Tags come out of
        // the line; the quote stands on its own lines.
        const plainLine = line
          .replace(/<[^>]+>/g, "")
          .replace(/&amp;/g, "&")
          .replace(/&lt;/g, "<")
          .replace(/&gt;/g, ">")
          .replace(/&quot;/g, '"');
        const text = [
          `Hi ${ownerName},`,
          ``,
          plainLine,
          ...(quote ? [``, `"${quote}"`] : []),
          ``,
          `${buttonLabel}: ${gateUrl}`,
          `Your wall: ${wallUrl}`,
          ``,
          `You are getting this because email notifications are on for your wall. Turn them off any time in your gate, under Profile.`,
        ].join("\n");

        const html = emailHtml({
          ownerName,
          line,
          quote,
          buttonLabel,
          gateUrl,
          wallUrl,
        });

        let sendRes: Response;
        try {
          sendRes = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${resendKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              from: FROM,
              to: [ownerEmail],
              subject,
              text,
              html,
            }),
          });
        } catch (err) {
          await admin
            .from("notification_log")
            .delete()
            .eq("kind", notifyKind)
            .eq("row_id", id);
          console.error("[notify] Resend request failed, no email sent:", err);
          return json({ skipped: "the email could not be sent" });
        }
        if (!sendRes.ok) {
          // Let a retry send it: drop the dedupe row.
          await admin
            .from("notification_log")
            .delete()
            .eq("kind", notifyKind)
            .eq("row_id", id);
          const detail = await sendRes.text().catch(() => "");
          console.error(
            `[notify] Resend answered ${sendRes.status}, no email sent: ${detail.slice(0, 300)}`,
          );
          return json({ skipped: "the email could not be sent" });
        }

        return json({ sent: true });
      },
    },
  },
});
