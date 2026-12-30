import { Link } from "@tanstack/react-router";
import {
  DesignStyle,
  INK,
  PAPER,
  POCKET,
  designFont,
  designHand,
  designHeavy,
} from "@/components/CuteAuth";
import type { SeoPageContent } from "@/lib/seo-pages";

// Ranking pages wear the landing design family. They are reached
// from search and the sitemap, so nothing here links to another
// ranking page: only home, signup, preview and the legal pages.
export function SeoPage({ page }: { page: SeoPageContent }) {
  return (
    <div
      style={{
        ...designFont,
        height: "100dvh",
        overflowY: "auto",
        background: PAPER,
        color: INK,
      }}
    >
      <DesignStyle />
      <main style={{ maxWidth: 640, margin: "0 auto", padding: "28px 20px 0" }}>
        <Link
          to="/"
          style={{ ...designHeavy, fontSize: 22, color: INK, textDecoration: "none" }}
        >
          fragments.
        </Link>

        <div style={{ marginTop: 36 }}>
          <div
            style={{
              ...designHand,
              display: "inline-block",
              background: "#fff",
              padding: "10px 16px 22px",
              borderRadius: 6,
              rotate: "-3deg",
              boxShadow: "0 3px 0 rgba(42,20,48,.18)",
              fontSize: 20,
              marginBottom: 22,
            }}
          >
            {page.note}
          </div>
          <h1
            style={{
              ...designHeavy,
              fontSize: 40,
              lineHeight: 1.05,
              margin: "0 0 16px",
              maxWidth: 420,
            }}
          >
            {page.heading}
          </h1>
        </div>
        <p style={{ fontSize: 17, lineHeight: 1.55, margin: "0 0 24px" }}>{page.intro}</p>

        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 36 }}>
          <Link
            to="/signup"
            style={{
              background: POCKET,
              color: "#fff",
              padding: "14px 26px",
              borderRadius: 999,
              fontWeight: 700,
              textDecoration: "none",
            }}
          >
            Create my wall
          </Link>
          <a
            href="/angelic?preview=1"
            style={{
              border: `2px solid ${INK}`,
              color: INK,
              padding: "12px 24px",
              borderRadius: 999,
              fontWeight: 700,
              textDecoration: "none",
            }}
          >
            Preview a wall
          </a>
        </div>

        {page.sections.map((section) => (
          <section
            key={section.heading}
            style={{
              background: "#fff",
              borderRadius: 20,
              padding: "22px 24px",
              marginBottom: 16,
              boxShadow: "0 6px 18px rgba(42,20,48,.08)",
            }}
          >
            <h2 style={{ ...designHeavy, fontSize: 22, margin: "0 0 8px" }}>
              {section.heading}
            </h2>
            <p style={{ fontSize: 16, lineHeight: 1.6, margin: 0 }}>{section.body}</p>
          </section>
        ))}

        <h2 style={{ ...designHeavy, fontSize: 26, margin: "36px 0 16px" }}>
          Questions, answered plainly
        </h2>
        {page.faq.map((item) => (
          <section key={item.question} style={{ marginBottom: 20 }}>
            <h3 style={{ fontSize: 17, margin: "0 0 6px" }}>{item.question}</h3>
            <p style={{ fontSize: 16, lineHeight: 1.6, margin: 0 }}>{item.answer}</p>
          </section>
        ))}
      </main>

      <footer
        style={{
          background: POCKET,
          marginTop: 48,
          padding: "44px 20px 36px",
          textAlign: "center",
          color: "#fff",
        }}
      >
        <p style={{ ...designHand, fontSize: 26, margin: "0 0 18px" }}>
          people have things to tell you
        </p>
        <Link
          to="/signup"
          style={{
            display: "inline-block",
            background: "#fff",
            color: POCKET,
            padding: "14px 30px",
            borderRadius: 999,
            fontWeight: 800,
            textDecoration: "none",
          }}
        >
          Create my wall
        </Link>
        <p style={{ fontSize: 13, margin: "26px 0 0" }}>
          <Link to="/" style={{ color: "#fff" }}>
            Home
          </Link>
          {" · "}
          <Link to="/faq" style={{ color: "#fff" }}>
            FAQ
          </Link>
          {" · "}
          <Link to="/privacy" style={{ color: "#fff" }}>
            Privacy
          </Link>
          {" · "}
          <Link to="/terms" style={{ color: "#fff" }}>
            Terms
          </Link>
        </p>
      </footer>
    </div>
  );
}
