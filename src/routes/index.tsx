import { createFileRoute, Link } from "@tanstack/react-router";
import { useSession } from "@/hooks/use-session";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Fragments: one link for everything people want to tell you" },
      {
        name: "description",
        content:
          "Share one link. People leave messages signed or anonymous, ask questions, vote in polls, take quizzes and seal notes for later. No account needed to write. You choose what goes public.",
      },
    ],
  }),
  component: Landing,
});

// The pitch, in one breath: people already want to tell you things.
// DMs need an account and a name, story replies vanish in a day, and
// story replies vanish in a day. Fragments is one link that holds
// signed and anonymous notes alike, and the owner decides what
// the world sees. The sender chooses whether their name shows.
const USES = [
  ["Messages, signed or anonymous", "A compliment with a name on it, or the confession nobody says out loud. The sender chooses."],
  ["Questions you answer", "Ask-me-anything without the story timer. You pick which answers go public."],
  ["Polls", "Settle it properly. Your people vote, you watch it land."],
  ["Sealed notes", "Birthday letters and time capsules that stay shut until the day."],
  ["Quizzes", "How well do they actually know you? Scored for you."],
  ["Your look", "Themes and your own picture, so the wall looks like you, not like an app."],
] as const;

function WallPreview() {
  // A wall the way a visitor meets it. Illustrative copy, clearly a
  // preview, built from the same shapes the real wall uses.
  return (
    <div className="relative mx-auto w-full max-w-sm rotate-[1deg] rounded-2xl border-2 border-foreground bg-card p-5 shadow-[8px_8px_0_0_var(--foreground)]">
      <div className="flex items-center justify-between">
        <div>
          <p className="font-serif text-2xl leading-none">angelic</p>
          <p className="mt-1 text-xs text-muted-foreground">myfragment.link/angelic</p>
        </div>
        <span className="rounded-full border border-foreground bg-[#ffd9a0] px-3 py-1 text-xs font-semibold text-foreground">
          Leave a fragment
        </span>
      </div>
      <div className="mt-5 space-y-3 text-left">
        <div className="rounded-xl bg-[#f6e9e4] p-4">
          <p className="font-serif text-lg leading-snug">Happy birthday. I am proud of the woman you are becoming.</p>
          <p className="mt-2 text-xs font-semibold text-muted-foreground">from Faith</p>
        </div>
        <div className="rounded-xl bg-[#efe9f6] p-4">
          <p className="font-serif text-lg leading-snug">You made my whole week and you do not even know it.</p>
          <p className="mt-2 text-xs italic text-muted-foreground">anonymous, their choice</p>
        </div>
        <div className="rounded-xl bg-[#e8efe9] p-4">
          <p className="text-sm font-semibold">Best era so far?</p>
          <div className="mt-3 space-y-2 text-xs">
            <div>
              <div className="flex justify-between"><span>This one</span><span>68%</span></div>
              <div className="mt-1 h-2 rounded-full bg-white"><div className="h-2 w-[68%] rounded-full bg-[#2f6b4f]" /></div>
            </div>
            <div>
              <div className="flex justify-between"><span>Last year</span><span>32%</span></div>
              <div className="mt-1 h-2 rounded-full bg-white"><div className="h-2 w-[32%] rounded-full bg-[#2f6b4f]/50" /></div>
            </div>
          </div>
        </div>
        <div className="rounded-xl border border-dashed border-muted-foreground/50 p-4">
          <p className="text-sm">Sealed until your birthday</p>
          <p className="mt-1 text-xs text-muted-foreground">3 notes waiting inside</p>
        </div>
      </div>
      <p className="mt-4 text-center text-xs text-muted-foreground">
        Signed or anonymous. The sender chooses. No account needed.
      </p>
    </div>
  );
}

function Landing() {
  const { profile, user, loading } = useSession();

  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <span className="font-serif text-2xl">Fragments</span>
        <nav className="flex items-center gap-2 text-sm">
          {!loading && profile ? (
            <>
              <Link to="/$username" params={{ username: profile.username }} className="rounded-full border-2 border-foreground bg-card px-4 py-2 font-semibold">
                Your wall
              </Link>
              <Link to="/gate" className="rounded-full border-2 border-foreground bg-foreground px-4 py-2 font-semibold text-background">
                Your gate
              </Link>
            </>
          ) : !loading && user ? (
            <Link to="/gate" className="rounded-full border-2 border-foreground bg-foreground px-4 py-2 font-semibold text-background">
              Finish setting up
            </Link>
          ) : (
            <>
              <Link to="/login" className="px-3 py-2 font-semibold text-muted-foreground hover:text-foreground">
                Sign in
              </Link>
              <Link to="/signup" className="rounded-full border-2 border-foreground bg-[#ffd9a0] px-4 py-2 font-semibold text-foreground shadow-[3px_3px_0_0_var(--foreground)]">
                Claim your link
              </Link>
            </>
          )}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-6">
        <section className="grid items-center gap-12 pb-20 pt-8 sm:pt-14 lg:grid-cols-2">
          <div>
            <p className="inline-block rounded-full border border-foreground bg-card px-3 py-1 text-xs font-semibold uppercase tracking-wide">
              One link. Everything they want to tell you.
            </p>
            <h1 className="mt-6 font-serif text-5xl leading-[1.02] sm:text-7xl">
              People have things to tell you.{" "}
              <span className="text-accent">Give them one link.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted-foreground">
              Share your Fragments link anywhere. People leave messages
              with their name on them or anonymous, their choice, plus
              questions, poll votes, quizzes and sealed notes. They need
              no account. You read everything first and choose what
              goes public.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link to="/signup" className="rounded-full border-2 border-foreground bg-foreground px-7 py-3.5 font-semibold text-background shadow-[4px_4px_0_0_#a63d2a]">
                Claim your link, free
              </Link>
              <Link to="/$username" params={{ username: "angelic" }} className="rounded-full border-2 border-foreground bg-card px-7 py-3.5 font-semibold">
                See a real wall
              </Link>
            </div>
            <p className="mt-5 text-sm text-muted-foreground">
              Live in under a minute with Google. No app to install.
            </p>
          </div>
          <WallPreview />
        </section>

        <section className="border-t-2 border-foreground py-14">
          <h2 className="max-w-2xl font-serif text-3xl sm:text-5xl">
            Stories vanish in a day. A wall keeps it.
          </h2>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted-foreground">
            Birthday letters, kind words, questions, votes, inside jokes.
            A Fragments wall gives all of it one home instead of scattering
            it across chats and expiring stories, and every sender decides
            whether their name shows.
          </p>
          <dl className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {USES.map(([name, text]) => (
              <div key={name} className="rounded-2xl border border-border bg-card p-5">
                <dt className="font-serif text-xl">{name}</dt>
                <dd className="mt-1 leading-relaxed text-muted-foreground">{text}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="border-t border-border py-14">
          <h2 className="font-serif text-3xl sm:text-4xl">Three steps, then it is yours</h2>
          <ol className="mt-10 grid gap-8 sm:grid-cols-3">
            {[
              ["Claim your link", "Pick a name, sign in with Google, your wall is live."],
              ["Put it where people see you", "Bio, story, status. Anyone with the link can write, signed or anonymous, account or not."],
              ["Read, answer, keep", "Everything lands with you first. Publish the good stuff, close the rest."],
            ].map(([name, text], i) => (
              <li key={name} className="flex gap-4">
                <span className="font-serif text-3xl text-accent">{i + 1}</span>
                <div>
                  <h3 className="font-serif text-xl">{name}</h3>
                  <p className="mt-1 leading-relaxed text-muted-foreground">{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="mb-16 rounded-3xl border-2 border-foreground bg-[#1c1917] px-6 py-14 text-center text-[#faf8f4] shadow-[8px_8px_0_0_#a63d2a] sm:px-12">
          <h2 className="mx-auto max-w-2xl font-serif text-4xl sm:text-5xl">
            People have things to tell you. Some will sign it.
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-lg text-[#faf8f4]/70">
            Give them a place to leave it. Your name might still be free.
          </p>
          <Link to="/signup" className="mt-8 inline-block rounded-full border-2 border-[#faf8f4] bg-[#ffd9a0] px-8 py-4 font-semibold text-[#1c1917]">
            Claim your link
          </Link>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-8 text-sm text-muted-foreground">
          <p>
            <span className="font-serif text-base text-foreground">Fragments</span>
            {"  ·  "}Made with care by Angelic Charles
          </p>
          <p className="flex gap-5">
            <Link to="/$username" params={{ username: "angelic" }} className="hover:text-foreground">
              Angelic&rsquo;s wall
            </Link>
            <a href="https://x.com/Visionbyangelic" target="_blank" rel="noreferrer" className="hover:text-foreground">
              @Visionbyangelic
            </a>
          </p>
        </div>
      </footer>
    </div>
  );
}
