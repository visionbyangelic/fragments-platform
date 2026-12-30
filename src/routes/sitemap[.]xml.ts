import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { SITE_URL } from "@/lib/seo";

// Public pages plus public walls. Walls are public by design;
// suspended walls stay out, and private account pages never
// appear here. If the wall read fails, the static pages still
// ship rather than the whole sitemap failing.

interface SitemapEntry {
  path: string;
  lastmod?: string;
  changefreq: "daily" | "weekly" | "monthly";
  priority: string;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
        const entries: SitemapEntry[] = [
          { path: "/", changefreq: "weekly", priority: "1.0" },
          // Ranking pages: sitemap and search only, never linked
          // from the landing page or walls.
          { path: "/anonymous-message-link", changefreq: "monthly", priority: "0.9" },
          { path: "/ask-me-anything-link", changefreq: "monthly", priority: "0.9" },
          { path: "/ngl-alternative", changefreq: "monthly", priority: "0.8" },
          { path: "/sealed-notes", changefreq: "monthly", priority: "0.8" },
          { path: "/message-wall", changefreq: "monthly", priority: "0.9" },
          { path: "/faq", changefreq: "monthly", priority: "0.7" },
          { path: "/privacy", changefreq: "monthly", priority: "0.4" },
          { path: "/terms", changefreq: "monthly", priority: "0.4" },
        ];
        try {
          const sb = supabase as unknown as {
            from: (table: string) => any;
          };
          const { data, error } = await sb
            .from("profiles")
            .select("username, created_at")
            .eq("suspended", false)
            .order("created_at", { ascending: true })
            .limit(10000);
          if (!error && Array.isArray(data)) {
            for (const row of data) {
              if (typeof row?.username !== "string") continue;
              entries.push({
                path: `/${row.username.toLowerCase()}`,
                lastmod:
                  typeof row.created_at === "string"
                    ? row.created_at.slice(0, 10)
                    : undefined,
                changefreq: "daily",
                priority: "0.8",
              });
            }
          }
        } catch {
          // Static sitemap is still useful.
        }
        const urls = entries.map((entry) =>
          [
            "  <url>",
            `    <loc>${escapeXml(`${SITE_URL}${entry.path}`)}</loc>`,
            entry.lastmod ? `    <lastmod>${entry.lastmod}</lastmod>` : null,
            `    <changefreq>${entry.changefreq}</changefreq>`,
            `    <priority>${entry.priority}</priority>`,
            "  </url>",
          ]
            .filter(Boolean)
            .join("\n"),
        );
        const xml = [
          '<?xml version="1.0" encoding="UTF-8"?>',
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
          ...urls,
          "</urlset>",
        ].join("\n");
        return new Response(xml, {
          headers: {
            "Content-Type": "application/xml; charset=utf-8",
            "Cache-Control": "public, max-age=3600, s-maxage=3600",
          },
        });
      },
    },
  },
});
