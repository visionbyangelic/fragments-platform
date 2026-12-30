import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { ogImageResponse, ogNoteImageResponse, safeOgImageUrl } from "@/lib/og-card";
import { fetchPublicQuestion } from "@/lib/public-share";

// GET /api/og/qa/<username>/<id> — the thumbnail for a shared
// Q&A link: the question and the owner's answer. Only a
// published question on that wall renders; anything else falls
// back to the wall card, never an error.

export const Route = createFileRoute("/api/og/qa/$username/$id")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const note = await fetchPublicQuestion(params.username, params.id);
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
