// One place for how Fragments describes itself to search
// engines and share previews, so every page agrees on the
// canonical domain, the share image and the wording.

export const SITE_URL = "https://www.myfragment.link";
export const SITE_NAME = "Fragments";
export const SITE_DESCRIPTION =
  "Create your own wall with one link. Friends leave messages signed or anonymous, ask questions, vote in polls, take quizzes and seal notes for later. No account needed to write.";
// Versioned so platforms holding the old purple thumbnail in
// cache fetch the new card instead of serving the stale one.
// Bump this whenever the share card design changes.
export const OG_IMAGE_VERSION = "20270101-1";
export const OG_IMAGE = `${SITE_URL}/og-image.png?v=${OG_IMAGE_VERSION}`;
export const OG_IMAGE_ALT = "Fragments, one link for everything people want to tell you";
// Share text is written for the tap, SEO text for the search
// result. They are allowed to differ, and now they do.
export const SHARE_TITLE = "People have things to tell you.";
export const SHARE_DESCRIPTION =
  "Create your wall and let them leave signed or anonymous fragments.";

export function canonical(path: string): string {
  return path === "/" ? `${SITE_URL}/` : `${SITE_URL}${path}`;
}

type Meta = Record<string, string>;
type LinkTag = Record<string, string>;
type ScriptTag = { type?: string; children: string };

export interface SeoHead {
  meta: Meta[];
  links: LinkTag[];
  scripts: ScriptTag[];
}

interface SeoOptions {
  title: string;
  description: string;
  path: string;
  type?: "website" | "profile" | "article";
  image?: string;
  imageAlt?: string;
  keywords?: string;
  ogTitle?: string;
  ogDescription?: string;
  /** Private and account pages: keep them out of search. */
  noindex?: boolean;
  jsonLd?: Record<string, unknown> | Record<string, unknown>[];
}

export function seoHead(options: SeoOptions): SeoHead {
  const url = canonical(options.path);
  const image = options.image ?? OG_IMAGE;
  const imageAlt = options.imageAlt ?? OG_IMAGE_ALT;
  const robots = options.noindex
    ? "noindex, nofollow, noarchive"
    : "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1";
  const meta: Meta[] = [
    { title: options.title },
    { name: "description", content: options.description },
    { name: "robots", content: robots },
    { name: "application-name", content: SITE_NAME },
    { property: "og:title", content: options.ogTitle ?? options.title },
    { property: "og:description", content: options.ogDescription ?? options.description },
    { property: "og:type", content: options.type ?? "website" },
    { property: "og:site_name", content: SITE_NAME },
    { property: "og:url", content: url },
    { property: "og:image", content: image },
    { property: "og:image:secure_url", content: image },
    { property: "og:image:type", content: "image/png" },
    { property: "og:image:width", content: "1200" },
    { property: "og:image:height", content: "630" },
    { property: "og:image:alt", content: imageAlt },
    { property: "og:locale", content: "en_US" },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: options.ogTitle ?? options.title },
    { name: "twitter:description", content: options.ogDescription ?? options.description },
    { name: "twitter:image", content: image },
    { name: "twitter:image:alt", content: imageAlt },
  ];
  if (options.keywords) meta.push({ name: "keywords", content: options.keywords });
  const scripts: ScriptTag[] = options.jsonLd
    ? [
        {
          type: "application/ld+json",
          // Escape < so wall text can never close the script tag.
          children: JSON.stringify(options.jsonLd).replace(/</g, "\\u003c"),
        },
      ]
    : [];
  return { meta, links: [{ rel: "canonical", href: url }], scripts };
}

export const websiteJsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: `${SITE_URL}/`,
      name: SITE_NAME,
      description: SITE_DESCRIPTION,
      inLanguage: "en",
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: SITE_NAME,
      url: `${SITE_URL}/`,
      logo: `${SITE_URL}/icon-512.png`,
      email: "hello@myfragment.link",
      sameAs: ["https://x.com/visionbyangelic"],
    },
    {
      "@type": "WebApplication",
      "@id": `${SITE_URL}/#app`,
      name: SITE_NAME,
      url: `${SITE_URL}/`,
      description: SITE_DESCRIPTION,
      applicationCategory: "SocialNetworkingApplication",
      operatingSystem: "Any",
      browserRequirements: "Requires JavaScript",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      featureList: [
        "Anonymous or signed messages",
        "Questions and answers",
        "Polls",
        "Quizzes",
        "Sealed notes and time capsules",
        "Custom wall themes",
      ],
    },
  ],
};

export function profileJsonLd(input: {
  name: string;
  username: string;
  description: string;
  image?: string | null;
  sameAs?: string[];
}) {
  const url = canonical(`/${input.username}`);
  return {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    "@id": `${url}#profile`,
    url,
    name: `${input.name} (@${input.username}) on Fragments`,
    description: input.description,
    isPartOf: { "@id": `${SITE_URL}/#website` },
    mainEntity: {
      "@type": "Person",
      "@id": `${url}#person`,
      name: input.name,
      alternateName: `@${input.username}`,
      url,
      description: input.description,
      ...(input.image ? { image: input.image } : {}),
      ...(input.sameAs?.length ? { sameAs: input.sameAs } : {}),
    },
  };
}

export function faqJsonLd(items: { question: string; answer: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  };
}
