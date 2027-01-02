import { createFileRoute } from "@tanstack/react-router";
import { LegalPage, LegalSection } from "@/components/LegalPage";
import { seoHead } from "@/lib/seo";

export const Route = createFileRoute("/terms")({
  head: () =>
    seoHead({
      title: "Terms · Fragments",
      description:
        "The simple rules of Fragments: your wall, your words, and what is not welcome here.",
      path: "/terms",
      type: "article",
    }),
  component: TermsPage,
});

function TermsPage() {
  return (
    <LegalPage
      title="Terms"
      intro="Fragments is a place for people to leave kind, honest words for each other. These terms are short because the idea is simple: your wall is yours, your words are yours, and nobody gets to use either to hurt people."
    >
      <LegalSection heading="Your wall, your rules">
        <p>
          When you claim a username, the wall at that link is yours to shape:
          the theme, the words, who it is for. You choose what stays on it.
          You can hide or delete any fragment, turn on approve-first so
          nothing goes public until you choose it, close the wall to new
          fragments, or delete the whole wall by writing to
          hello@myfragment.link.
        </p>
        <p>
          Usernames that belong to Fragments itself, like privacy, terms,
          faq, gate, login and signup, cannot be claimed, and neither can
          names that pretend to be a well-known platform.
        </p>
      </LegalSection>

      <LegalSection heading="What you leave on a wall">
        <p>
          You can sign your fragment or leave it anonymous. Anonymous hides
          your name from the owner and from visitors; it does not make you
          untraceable if you abuse it, and the Privacy page explains exactly
          what is recorded. An only-for-you fragment arrives hidden from the wall; the owner can choose to unhide it.
          A sealed fragment opens on the day its sender picked.
        </p>
        <p>
          Whatever you send, send it like a person. No harassment, threats,
          hate, spam, scams, or anything illegal. No posting someone else's
          private information. If you would not say it to their face with
          your name on it, anonymity is not a licence to say it here.
        </p>
      </LegalSection>

      <LegalSection heading="When we step in">
        <p>
          A wall that breaks these terms, or a fragment that does, can be
          removed. A wall can be suspended if it is being used to harm
          people. Anyone can report a wall from the Report button on it, and
          reports go to the Fragments team, never to the wall's owner.
        </p>
      </LegalSection>

      <LegalSection heading="The service itself">
        <p>
          Fragments is offered as it is. It is built and run by a small
          team, so things can break, change or occasionally be unavailable.
          We will take reasonable care of your wall and your words, but we
          cannot promise the site will never go down or that nothing will
          ever be lost, so keep your own copy of anything irreplaceable.
        </p>
        <p>
          If these terms change in a way that matters, the change will be
          said plainly here. Questions, appeals and anything else:
          hello@myfragment.link.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
