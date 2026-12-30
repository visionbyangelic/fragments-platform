import { createFileRoute, Link } from "@tanstack/react-router";
import { LegalPage, LegalSection } from "@/components/LegalPage";
import { faqJsonLd, seoHead } from "@/lib/seo";

export const Route = createFileRoute("/faq")({
  head: () =>
    seoHead({
      title: "FAQ · Fragments",
      description:
        "How a Fragments wall works: anonymous messages, approve-first, private and sealed notes, polls, quizzes and deleting your wall.",
      path: "/faq",
      keywords: "Fragments FAQ, anonymous messages, message wall, sealed notes",
      jsonLd: faqJsonLd([
        {
          question: "What is a wall?",
          answer:
            "One link, like myfragment.link/you. People leave notes, memories, questions, poll votes, quiz plays and sealed messages. Nobody needs an account to write on your wall.",
        },
        {
          question: "Is anonymous really anonymous?",
          answer:
            "Your name is hidden from the wall owner and every visitor when you choose to send anonymously.",
        },
        {
          question: "Can I change how my wall looks?",
          answer:
            "Yes. Pick a theme from your gate. Visitors see the look you chose and cannot change it.",
        },
      ]),
    }),
  component: FaqPage,
});

function FaqPage() {
  return (
    <LegalPage
      title="Questions"
      intro="The things people ask about Fragments, answered the way we would want them answered for us."
    >
      <LegalSection heading="What is a wall?">
        <p>
          One link, like myfragment.link/you. You share it, and people leave
          you fragments: notes, memories, questions, poll votes, quiz plays
          and sealed messages for a future day. Nobody needs an account to
          write on your wall. You need one only to claim your own.
        </p>
      </LegalSection>

      <LegalSection heading="Is anonymous really anonymous?">
        <p>
          Your name is hidden from the wall's owner and from every visitor.
          That is the promise, and it holds. What we also say out loud, on
          the send form and on the{" "}
          <Link to="/privacy" className="font-semibold underline">
            Privacy page
          </Link>
          : if you are signed in, your username is recorded privately for
          safety, so abuse can be traced. Visitors never see that record.
        </p>
      </LegalSection>

      <LegalSection heading="What is approve-first?">
        <p>
          A setting in your gate. With it on, a new fragment waits hidden in
          your inbox until you approve it. Nothing goes on your wall until
          you choose it. With it off, fragments appear as they arrive, and
          you can still hide or delete any of them.
        </p>
      </LegalSection>

      <LegalSection heading="What is a private fragment?">
        <p>
          A note marked "only for you". It lands in the owner's private
          inbox and never appears on the public wall. Other visitors never
          receive it. A sealed fragment is different: nobody, not even the
          owner, can read it until the day it opens.
        </p>
      </LegalSection>

      <LegalSection heading="How do people find my wall?">
        <p>
          You share your link: WhatsApp status, your bio, a story, wherever
          your people are. Your gate and your wall both have a share button.
        </p>
        <p>
          Email alerts need a real email address on your account. If you
          signed up with a username and password only, there is no inbox to
          send to, so no email arrives until you add an address in your
          gate. With an address added and notifications on, you get one
          email a day, only on days something lands: new fragments and
          questions, reactions, poll votes, quiz plays and capsule
          additions, gathered into a single morning digest. You can turn
          notifications off in your gate at any time.
        </p>
      </LegalSection>

      <LegalSection heading="Can I change how my wall looks?">
        <p>
          Yes. There are many themes, and some walls wear a picture behind
          everything. Pick from your gate. Your visitors see the look you
          chose; they cannot change it.
        </p>
      </LegalSection>

      <LegalSection heading="How do I delete something?">
        <p>
          Fragments and questions are deleted from your gate or your wall's
          edit view. There is a confirm step first. The fragment or
          question then disappears straight away, and an Undo button stays
          for about nine seconds. Tap it and the thing comes back exactly
          as it was. Let it run out, or dismiss it, and the delete is
          final: it cannot be brought back. If you close or reload the
          page during those few seconds, it stays hidden in your inbox
          instead of being deleted, so you can show it again or delete it
          properly.
        </p>
        <p>
          Time capsules are different: deleting one asks you to confirm,
          then deletes the capsule and everything sealed inside it for
          good. There is no undo for a capsule.
        </p>
        <p>
          To delete your whole wall and account, write to
          hello@myfragment.link from the email address on your account. If
          you signed up with a username only and have not added an email
          yet, add one in your gate first, then write from that address,
          so the request can be tied to your account.
        </p>
      </LegalSection>

      <LegalSection heading="Something is wrong. Who do I tell?">
        <p>
          For a harmful wall, use the Report button on it; the owner never
          sees the report. For everything else, hello@myfragment.link, and a
          person will read it.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
