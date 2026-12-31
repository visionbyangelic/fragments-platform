import { createFileRoute, redirect } from "@tanstack/react-router";

// Same rescue for /<username>/qa/<id>: the real share link is
// /<username>?qa=<id>, landing on the wall's Q&A tab.
export const Route = createFileRoute("/$username/qa/$id")({
  beforeLoad: ({ params }) => {
    throw redirect({
      to: "/$username",
      params: { username: params.username },
      search: { qa: params.id },
      statusCode: 301,
    });
  },
});
