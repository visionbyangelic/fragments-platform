import { createFileRoute } from "@tanstack/react-router";
import { SeoPage } from "@/components/SeoPage";
import { SEO_PAGES } from "@/lib/seo-pages";
import { SHARE_DESCRIPTION, SHARE_TITLE, SITE_URL, faqJsonLd, seoHead } from "@/lib/seo";

const page = SEO_PAGES["sealed-notes"];

export const Route = createFileRoute("/sealed-notes")({
  head: () =>
    seoHead({
      title: page.title,
      description: page.description,
      ogTitle: SHARE_TITLE,
      ogDescription: SHARE_DESCRIPTION,
      path: "/sealed-notes",
      keywords: page.keywords,
      jsonLd: [
        faqJsonLd(page.faq),
        {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Fragments", item: `${SITE_URL}/` },
            { "@type": "ListItem", position: 2, name: page.heading, item: `${SITE_URL}/sealed-notes` },
          ],
        },
      ],
    }),
  component: () => <SeoPage page={page} />,
});
