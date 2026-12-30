import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { ogImageResponse, ogNoteImageResponse, safeOgImageUrl } from "@/lib/og-card";
import { fetchPublicFragment } from "@/lib/public-share";

// GET /api/og/fragment/<username>/<id> — the thumbnail for a
// shared fragment link: the note itself. Only a public fragment
// on that wall renders; anything private, hidden, sealed or
// missing falls back to the wall card, never an error.

export const Route = createFileRoute("/api/og/fragment/$username/$id")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const note = await fetchPublicFragment(params.username, params.id);
        if (note) {
          return ogNoteImageResponse({
            kind: note.kind,
            ownerName: note.ownerName,
            username: note.username,
            senderName: note.senderName,
            text: note.text,
            answer: note.answer,
            avatarUrl: safeOgImageUrl(note.avatarUrl),
          });
        }
        const username = params.username.toLowerCase();
        return ogImageResponse(
          /^[a-z0-9_]{3,20}$/.test(username)
            ? { name: `@${username}`, username }
            : undefined,
        );
      },
    },
  },
});
