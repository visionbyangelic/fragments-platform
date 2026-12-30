import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

// The plain pages: Privacy, Terms and FAQ. One quiet shell so
// the three read as one voice, in the site's cream and serif,
// with no theme. A wall wears its owner's theme; these pages
// belong to Fragments itself, so they stay neutral and legible
// for everyone, signed in or not.

export function LegalPage({
  title,
  intro,
  children,
}: {
  title: string;
  intro: string;
  children: ReactNode;
}) {
  return (
    <div className="h-[100dvh] overflow-y-auto overscroll-contain bg-[#fffaf3] text-[#1f1a1c]">
      <div className="mx-auto w-full max-w-2xl px-5 py-8 sm:py-12">
        <Link to="/" className="font-serif text-xl tracking-tight">
          Fragments
        </Link>
        <h1 className="mt-6 font-serif text-3xl leading-tight sm:text-4xl">
          {title}
        </h1>
        <p className="mt-4 text-[15px] leading-relaxed text-[#5c4f4a]">
          {intro}
        </p>
        <div className="mt-8 space-y-8">{children}</div>
        <footer className="mt-14 border-t border-[#e8d9c8] pt-6 text-sm text-[#5c4f4a]">
          <nav className="flex flex-wrap gap-x-5 gap-y-2" aria-label="Fragments pages">
            <Link to="/" className="font-semibold hover:underline">
              Home
            </Link>
            <Link to="/privacy" className="font-semibold hover:underline">
              Privacy
            </Link>
            <Link to="/terms" className="font-semibold hover:underline">
              Terms
            </Link>
            <Link to="/faq" className="font-semibold hover:underline">
              FAQ
            </Link>
            <a
              href="mailto:hello@myfragment.link"
              className="font-semibold hover:underline"
            >
              hello@myfragment.link
            </a>
          </nav>
          <p className="mt-4">Fragments, at myfragment.link. Made with care.</p>
        </footer>
      </div>
    </div>
  );
}

export function LegalSection({
  heading,
  children,
}: {
  heading: string;
  children: ReactNode;
}) {
  return (
    <section>
      <h2 className="font-serif text-2xl leading-snug">{heading}</h2>
      <div className="mt-2 space-y-3 text-[15px] leading-relaxed text-[#3d3230]">
        {children}
      </div>
    </section>
  );
}
