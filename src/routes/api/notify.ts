import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";

// POST /api/notify — retired. Owner emails used to go out per event
// from here; they are a once-a-day digest now, sent by
// /api/cron/daily-digest, so an active wall means one email a day
// instead of one per fragment. This route stays as a quiet no-op so
// any older cached page still calling it gets a clean answer and no
// owner ever receives both emails.

export const Route = createFileRoute("/api/notify")({
  server: {
    handlers: {
      POST: async () =>
        new Response(JSON.stringify({ ok: true }), {
          headers: { "Content-Type": "application/json" },
        }),
    },
  },
});
