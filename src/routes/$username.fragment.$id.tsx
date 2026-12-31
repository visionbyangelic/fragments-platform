import { createFileRoute, redirect } from "@tanstack/react-router";

// Old or hand-typed /<username>/fragment/<id> links used to 404.
// The real share link is /<username>?fragment=<id>: the owner's
// wall, with the note in the thumbnail. Send people there.
export const Route = createFileRoute("/$username/fragment/$id")({
  beforeLoad: ({ params }) => {
    throw redirect({
      to: "/$username",
      params: { username: params.username },
      search: { fragment: params.id },
      statusCode: 301,
    });
  },
});
