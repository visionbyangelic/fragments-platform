import { createFileRoute } from "@tanstack/react-router";
import { LegalPage, LegalSection } from "@/components/LegalPage";
import { seoHead } from "@/lib/seo";

export const Route = createFileRoute("/privacy")({
  head: () =>
    seoHead({
      title: "Privacy · Fragments",
      description:
        "What Fragments records, what anonymous really means here, and how to get your things deleted.",
      path: "/privacy",
      type: "article",
    }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy"
      intro="Fragments is a small place: one link, and the words people leave on it. This page says plainly what is recorded, who can see it, and how to get it removed. No legal fog."
    >
      <LegalSection heading="What we keep">
        <p>
          If you claim a wall, we keep your account email, your username, and
          what you put on your wall: your name, bio, theme, links and the
          rest of your profile. If you leave a fragment, ask a question, vote
          in a poll, play a quiz or seal a note, we keep that too, on the
          wall you sent it to.
        </p>
        <p>
          Fragments runs on Supabase, which hosts the database and the
          sign-in. Notification emails are sent through Resend from
          hello@myfragment.link. Those two services process the data above
          so the site can work. We do not sell your data, and there are no
          advertising trackers on Fragments.
        </p>
      </LegalSection>

      <LegalSection heading="What anonymous means here">
        <p>
          When you leave a fragment anonymously, your name is hidden from the
          wall's owner and from everyone who visits the wall. That part is
          real, and it is the whole point.
        </p>
        <p>
          It is not untraceable, and we will not pretend otherwise. If you
          are signed in, your username is recorded privately with what you
          send, for safety, so abuse can be traced. Your browser also
          carries a random visitor id, which is how reactions and poll
          votes remember you without an account. Other visitors never see
          either record, and neither does the wall's owner for an anonymous
          fragment. The send form says this out loud before you send.
        </p>
      </LegalSection>

      <LegalSection heading="Private, sealed and waiting fragments">
        <p>
          A private fragment ("only for you") goes to the owner's private
          inbox, hidden from the wall, unless the owner chooses to
          unhide it. Until then, other visitors never receive it. A sealed fragment stays unread, even by the owner,
          until its opening day. On a wall with approve-first turned on, a
          new fragment waits hidden until the owner approves it; nothing
          goes public until they choose it.
        </p>
      </LegalSection>

      <LegalSection heading="Emails">
        <p>
          If you own a wall, we email you when someone leaves a fragment,
          asks a question, adds to a time capsule, votes in your poll or
          plays your quiz. You can turn these off in Manage wall, under
          Profile. Separately, if you tick the newsletter box when you
          claim your wall, or turn it on in Manage wall, we may email you
          Fragments updates and the newsletter. It is off unless you
          choose it, you can turn it off any time in Manage wall, and
          only opted-in addresses are ever used for it.
        </p>
      </LegalSection>

      <LegalSection heading="Deleting your things">
        <p>
          A wall owner can hide or delete fragments and questions from their
          gate at any time. If you sent something to someone else's wall and
          want it gone, ask the owner first; they can delete it in seconds.
        </p>
        <p>
          To delete your whole wall and account, or anything else you cannot
          remove yourself, write to{" "}
          <a
            href="mailto:hello@myfragment.link"
            className="font-semibold underline"
          >
            hello@myfragment.link
          </a>{" "}
          from the email you signed up with, and it will be deleted. If
          something on a wall is harmful, use the Report button on that
          wall, or write to the same address.
        </p>
      </LegalSection>

      <LegalSection heading="Changes">
        <p>
          If this page changes in a way that matters, the change will be
          said plainly here, not buried. Questions about any of it:
          hello@myfragment.link.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
