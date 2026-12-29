import { createFileRoute, Link } from "@tanstack/react-router";
import { LegalPage, LegalSection } from "@/components/LegalPage";

export const Route = createFileRoute("/faq")({
  head: () => ({
    meta: [
      { title: "FAQ · Fragments" },
      {
        name: "description",
        content:
          "Anonymous fragments, approve-first, private and sealed notes, and how a wall works.",
      },
    ],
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
          your people are. Your gate and your wall both have a share button,
          and you will get an email when something arrives, unless you turn
          notifications off.
        </p>
      </LegalSection>

      <LegalSection heading="Can I change how my wall looks?">
        <p>
          Yes. There are many themes, and some walls wear a picture behind
          everything. Pick from your gate or from the palette button on your
          own wall. Your visitors see the look you chose; they cannot change
          it.
        </p>
      </LegalSection>

      <LegalSection heading="How do I delete something?">
        <p>
          Fragments and questions can be deleted from your gate, with a
          confirm step and a few seconds of undo. To delete your whole wall
          and account, write to hello@myfragment.link from the email you
          signed up with.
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
