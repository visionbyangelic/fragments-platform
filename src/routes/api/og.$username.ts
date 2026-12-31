import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { ogImageResponse, safeOgImageUrl } from "@/lib/og-card";

// GET /api/og/<username> — the per-wall share thumbnail.
// Public profile fields only. A missing or suspended wall gets
// the generic card, never an error a crawler would cache.

export const Route = createFileRoute("/api/og/$username")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const username = params.username.toLowerCase();
        try {
          const sb = supabase as unknown as {
            from: (table: string) => any;
          };
          const { data } = await sb
            .from("profiles")
            .select(
              "username, display_name, suspended, timeline_avatar_url, timeline_banner_url",
            )
            .eq("username", username)
            .maybeSingle();
          if (data && !data.suspended) {
            return ogImageResponse({
              name: data.display_name?.trim() || data.username,
              username: data.username,
              avatarUrl: safeOgImageUrl(data.timeline_avatar_url),
              coverUrl: safeOgImageUrl(data.timeline_banner_url),
            });
          }
        } catch {
          // Generic card below.
        }
        // Missing, suspended or malformed names all get the
        // one generic card, identical for every such name,
        // so inventing usernames cannot force fresh renders
        // or probe which names exist.
        return ogImageResponse(undefined, { genericCache: true });
      },
    },
  },
});
