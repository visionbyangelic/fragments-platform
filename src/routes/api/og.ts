import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { ogImageResponse } from "@/lib/og-card";

// GET /api/og — the generic Fragments share thumbnail, same
// yellow paper and magenta pocket as the landing page.

export const Route = createFileRoute("/api/og")({
  server: {
    handlers: {
      GET: async () => ogImageResponse(undefined, { genericCache: true }),
    },
  },
});
