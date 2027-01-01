import { createFileRoute } from "@tanstack/react-router";
import { isInternalEmail } from "@/lib/auth-email";
import {
  digestHtml,
  digestSubject,
  digestText,
  digestTotal,
  type DailyDigest,
} from "@/lib/daily-digest-email";
import type {} from "@tanstack/react-start";

// GET /api/cron/daily-digest — the once-a-day owner email, run by
// Vercel Cron (see vercel.json, 18:00 UTC, 19:00 in Lagos).
//
// One email per owner per day, only when something landed since
// their last digest: new fragments, questions waiting, reactions,
// or a sealed fragment / Future Me letter becoming due. Due
// reminders are stamped once in migration 032, so they never
// repeat daily.
// This replaces the old per-event emails, which are switched off in
// /api/notify, so nobody ever gets both.
//
// Needs three environment variables in Vercel:
//   CRON_SECRET               Vercel sends it as a Bearer token;
//                             without it this route refuses everyone
//   RESEND_API_KEY            sends the mail from hello@myfragment.link
//   SUPABASE_SERVICE_ROLE_KEY reads across walls and writes the log
// And migration 021 (profiles.last_digest_at, digest_log). Until
// those exist the route answers a plain skipped report and sends
// nothing, so deploying early is safe.
//
// Privacy, same rules as the wall itself: excerpts only from public,
// unsealed, approved fragments and from questions. Sealed and
// private fragments are a count only, never quoted, sender never
// named. A due sealed fragment or Future Me letter is a safe
// ready notice with a Manage wall link, never its contents.
// Reactions are counts by kind; visitor ids are never selected.
// Sender recording columns are never selected either. Only owners
// with email notifications on and a real confirmed account or
// recovery email are emailed; internal username-only addresses
// never receive mail.

const FROM = "Fragments <hello@myfragment.link>";
const MAX_EXCERPTS = 3;
const EXCERPT_CHARS = 220;

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function excerpt(text: unknown): string {
  const clean = typeof text === "string" ? text.trim() : "";
  return clean.length > EXCERPT_CHARS
    ? `${clean.slice(0, EXCERPT_CHARS).trimEnd()}...`
    : clean;
}

function senderName(name: unknown): string {
  return typeof name === "string" && name.trim() ? name.trim() : "Anonymous";
}

export const Route = createFileRoute("/api/cron/daily-digest")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const secret = process.env.CRON_SECRET;
        const given = request.headers.get("authorization") ?? "";
        const expected = secret ? `Bearer ${secret}` : "";
        let same = given.length === expected.length;
        for (let i = 0; i < Math.max(given.length, expected.length); i++) {
          same = (given.charCodeAt(i) === expected.charCodeAt(i)) && same;
        }
        if (!secret || !same) {
          return json({ error: "Unauthorized" }, 401);
        }
        const resendKey = process.env.RESEND_API_KEY;
        if (!resendKey) {
          console.warn("[digest] RESEND_API_KEY is not set, no digest sent.");
          return json({ ok: true, skipped: "resend key missing" });
        }

        let admin: any;
        try {
          const mod = await import("@/lib/supabase-server");
          admin = mod.createAdminClient();
          admin.from("profiles");
        } catch {
          console.warn("[digest] Supabase service role is not configured.");
          return json({ ok: true, skipped: "service role missing" });
        }

        const windowEnd = new Date();
        const digestDate = windowEnd.toISOString().slice(0, 10);

        const { data: profiles, error: profilesError } = await admin
          .from("profiles")
          .select(
            "id, username, display_name, auth_user_id, last_digest_at",
          )
          .eq("email_notifications", true)
          .eq("suspended", false)
          .not("auth_user_id", "is", null);
        if (profilesError) {
          // Before migration 021, last_digest_at does not exist and
          // this select fails. Send nothing, say why, stay green.
          console.warn(
            "[digest] Could not read profiles (migration 021 applied?):",
            profilesError.message ?? profilesError,
          );
          return json({ ok: true, skipped: "profiles unreadable" });
        }

        let sent = 0;
        let quiet = 0;
        let failed = 0;

        for (const profile of profiles ?? []) {
          try {
            const windowStart = profile.last_digest_at
              ? new Date(profile.last_digest_at as string)
              : new Date(windowEnd.getTime() - 24 * 60 * 60 * 1000);
            const startIso = windowStart.toISOString();
            const endIso = windowEnd.toISOString();

            let entriesResult = await admin
              .from("entries")
              .select(
                "id, name, sender_hidden, message, is_visible, is_private, pending_approval, safety_flag, reveal_date, created_at",
              )
              .eq("profile_id", profile.id)
              .gt("created_at", startIso)
              .lte("created_at", endIso)
              .order("created_at", { ascending: false })
              .limit(200);
            if (entriesResult.error) {
              // Before migration 031 there is no safety_flag.
              entriesResult = await admin
                .from("entries")
                .select(
                  "id, name, sender_hidden, message, is_visible, is_private, pending_approval, reveal_date, created_at",
                )
                .eq("profile_id", profile.id)
                .gt("created_at", startIso)
                .lte("created_at", endIso)
                .order("created_at", { ascending: false })
                .limit(200);
            }
            const entries = entriesResult.data;
            let questionsResult = await admin
              .from("questions")
              .select("id, name, is_anonymous, question, pending_approval, safety_flag, created_at")
              .eq("profile_id", profile.id)
              .gt("created_at", startIso)
              .lte("created_at", endIso)
              .order("created_at", { ascending: false })
              .limit(200);
            if (questionsResult.error) {
              questionsResult = await admin
                .from("questions")
                .select("id, name, is_anonymous, question, created_at")
                .eq("profile_id", profile.id)
                .gt("created_at", startIso)
                .lte("created_at", endIso)
                .order("created_at", { ascending: false })
                .limit(200);
            }
            const questions = questionsResult.data;

            // Due sealed and Future Me reminders. Ids only: no
            // message, letter or sender is selected for email.
            // Before migration 032 these columns do not exist and
            // no reminder is claimed or sent.
            const sealedReadyResult = await admin
              .from("entries")
              .select("id")
              .eq("profile_id", profile.id)
              .not("reveal_date", "is", null)
              .lte("reveal_date", endIso)
              .is("sealed_opened_at", null)
              .is("sealed_reminder_sent_at", null)
              .eq("pending_approval", false)
              .is("safety_flag", null)
              .limit(200);
            const sealedReadyIds = sealedReadyResult.error
              ? []
              : (sealedReadyResult.data ?? []).map((e: any) => e.id);
            const lettersReadyResult = await admin
              .from("letters")
              .select("id")
              .eq("profile_id", profile.id)
              .lte("deliver_date", endIso)
              .eq("opened", false)
              .is("reminder_sent_at", null)
              .limit(200);
            const lettersReadyIds = lettersReadyResult.error
              ? []
              : (lettersReadyResult.data ?? []).map((l: any) => l.id);

            // Reactions land on fragments, so gather this wall's
            // fragment ids first, then the reactions in the window.
            // Only the kind is selected, never who reacted.
            const { data: wallEntries } = await admin
              .from("entries")
              .select("id")
              .eq("profile_id", profile.id)
              .limit(5000);
            const entryIds = (wallEntries ?? []).map((e: any) => e.id);
            const reactionCounts = { heart: 0, laugh: 0, warm: 0 };
            if (entryIds.length) {
              const { data: reactions } = await admin
                .from("reactions")
                .select("emoji")
                .in("entry_id", entryIds)
                .gt("created_at", startIso)
                .lte("created_at", endIso)
                .limit(5000);
              for (const r of reactions ?? []) {
                if (r.emoji === "heart") reactionCounts.heart += 1;
                else if (r.emoji === "laugh") reactionCounts.laugh += 1;
                else if (r.emoji === "warm") reactionCounts.warm += 1;
              }
            }

            // Safety-held content is excluded from the digest
            // entirely: no count, no excerpt, before approval.
            const entryRows = (entries ?? []).filter(
              (e: any) => !e.safety_flag,
            );
            const questionRows = (questions ?? []).filter(
              (q: any) => !q.safety_flag && q.pending_approval !== true,
            );
            const quotable = entryRows.filter(
              (e: any) =>
                e.is_visible === true &&
                e.is_private !== true &&
                e.pending_approval !== true &&
                !(e.reveal_date && new Date(e.reveal_date) > windowEnd),
            );
            const digest: DailyDigest = {
              ownerName:
                (profile.display_name as string)?.trim() ||
                (profile.username as string),
              username: profile.username as string,
              fragmentCount: entryRows.length,
              sealedOrPrivateCount: entryRows.length - quotable.length,
              sealedReadyCount: sealedReadyIds.length,
              futureMeReadyCount: lettersReadyIds.length,
              questionCount: questionRows.length,
              reactionCounts,
              fragmentExcerpts: quotable
                .slice(0, MAX_EXCERPTS)
                .map((e: any) => ({
                  name: senderName(e.sender_hidden ? null : e.name),
                  text: excerpt(e.message),
                })),
              questionExcerpts: questionRows
                .slice(0, MAX_EXCERPTS)
                .map((q: any) => ({
                  name: senderName(q.is_anonymous ? null : q.name),
                  text: excerpt(q.question),
                })),
            };
            if (digestTotal(digest) === 0) {
              quiet += 1;
              continue;
            }

            // Real, confirmed email only. Username-only accounts
            // carry a hidden internal address and get nothing.
            const { data: authData } = await admin.auth.admin.getUserById(
              profile.auth_user_id as string,
            );
            const ownerEmail = authData?.user?.email as string | undefined;
            if (
              !ownerEmail ||
              isInternalEmail(ownerEmail) ||
              !authData?.user?.email_confirmed_at
            ) {
              quiet += 1;
              continue;
            }

            // Claim today before sending: a retry conflicts here and
            // sends nothing twice. A failed send removes the claim.
            const { error: claimError } = await admin
              .from("digest_log")
              .insert({
                profile_id: profile.id,
                digest_date: digestDate,
                window_start: startIso,
                window_end: endIso,
                counts: {
                  fragments: digest.fragmentCount,
                  questions: digest.questionCount,
                  reactions: reactionCounts,
                  sealedReady: sealedReadyIds.length,
                  futureMeReady: lettersReadyIds.length,
                },
              });
            if (claimError) {
              if ((claimError as { code?: string }).code === "23505") {
                quiet += 1;
              } else {
                failed += 1;
                console.warn(
                  `[digest] Could not claim digest for ${profile.username}:`,
                  claimError.message ?? claimError,
                );
              }
              continue;
            }

            // Stamp reminders before sending, only where still
            // unstamped. A failed send clears exactly these
            // stamps below, so the next digest can retry once.
            let claimedSealedIds: string[] = [];
            let claimedLetterIds: string[] = [];
            if (sealedReadyIds.length) {
              const { data: claimed } = await admin
                .from("entries")
                .update({ sealed_reminder_sent_at: endIso })
                .in("id", sealedReadyIds)
                .is("sealed_reminder_sent_at", null)
                .is("sealed_opened_at", null)
                .select("id");
              claimedSealedIds = (claimed ?? []).map((e: any) => e.id);
            }
            if (lettersReadyIds.length) {
              const { data: claimed } = await admin
                .from("letters")
                .update({ reminder_sent_at: endIso })
                .in("id", lettersReadyIds)
                .is("reminder_sent_at", null)
                .eq("opened", false)
                .select("id");
              claimedLetterIds = (claimed ?? []).map((l: any) => l.id);
            }

            let sendOk = false;
            try {
              const res = await fetch("https://api.resend.com/emails", {
                method: "POST",
                headers: {
                  Authorization: `Bearer ${resendKey}`,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  from: FROM,
                  to: [ownerEmail],
                  subject: digestSubject(digest),
                  text: digestText(digest),
                  html: digestHtml(digest),
                }),
              });
              sendOk = res.ok;
              if (!res.ok) {
                const detail = await res.text().catch(() => "");
                console.error(
                  `[digest] Resend answered ${res.status} for ${profile.username}: ${detail.slice(0, 300)}`,
                );
              }
            } catch (err) {
              console.error(
                `[digest] Resend request failed for ${profile.username}:`,
                err,
              );
            }

            if (!sendOk) {
              if (claimedSealedIds.length) {
                await admin
                  .from("entries")
                  .update({ sealed_reminder_sent_at: null })
                  .in("id", claimedSealedIds)
                  .eq("sealed_reminder_sent_at", endIso);
              }
              if (claimedLetterIds.length) {
                await admin
                  .from("letters")
                  .update({ reminder_sent_at: null })
                  .in("id", claimedLetterIds)
                  .eq("reminder_sent_at", endIso);
              }
              await admin
                .from("digest_log")
                .delete()
                .eq("profile_id", profile.id)
                .eq("digest_date", digestDate);
              failed += 1;
              continue;
            }

            await admin
              .from("profiles")
              .update({ last_digest_at: endIso })
              .eq("id", profile.id);
            sent += 1;
          } catch (err) {
            failed += 1;
            console.error(
              `[digest] Failed for ${profile.username}:`,
              err,
            );
          }
        }

        return json({ ok: true, sent, quiet, failed });
      },
    },
  },
});
