import { createFileRoute, Link } from "@tanstack/react-router";
import { useSession } from "@/hooks/use-session";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Fragments — your corner of the internet" },
      {
        name: "description",
        content:
          "Claim a wall of your own, share the link anywhere, and let the people who pass through leave you kind words, memories, questions, votes and notes sealed for later.",
      },
    ],
  }),
  component: Landing,
});

// The front door, kept plain on purpose: paper, ink, one red word.
// It sells what Fragments actually is: a wall of your own where
// people leave a little something behind, not just an anonymous
// message app. Anonymous is one choice a writer can make, not the
// product.
const THINGS = [
  ["Fragments", "Kind words, memories and confessions, signed or with no name at all. You read them all."],
  ["Polls", "Ask your wall a question and watch the votes come in."],
  ["Question box", "Visitors ask, you answer, and you choose which answers go public."],
  ["Time capsules", "Sealed for a future day. Friends contribute while it is shut."],
  ["Dear Future Me", "A private letter to your future self, kept until its day arrives."],
  ["Your look", "Pick a theme or your own picture. The wall is yours, so it should look like you."],
] as const;

function Landing() {
  const { profile, user, loading } = useSession();

  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-3xl items-center justify-between px-6 py-6">
        <span className="font-serif text-2xl">Fragments</span>
        <nav className="flex items-center gap-2 text-sm">
          {!loading && profile ? (
            <>
              <Link
                to="/$username"
                params={{ username: profile.username }}
                className="rounded-lg border border-border bg-card px-4 py-2 font-medium transition hover:bg-secondary"
              >
                Your wall
              </Link>
              <Link
                to="/gate"
                className="rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground transition hover:opacity-90"
              >
                Your gate
              </Link>
            </>
          ) : !loading && user ? (
            <Link
              to="/gate"
              className="rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground transition hover:opacity-90"
            >
              Finish setting up
            </Link>
          ) : (
            <>
              <Link to="/login" className="px-3 py-2 font-medium text-muted-foreground transition hover:text-foreground">
                Sign in
              </Link>
              <Link
                to="/signup"
                className="rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground transition hover:opacity-90"
              >
                Create your wall
              </Link>
            </>
          )}
        </nav>
      </header>

      <main className="mx-auto max-w-3xl px-6">
        <section className="pb-16 pt-10 sm:pt-16">
          <h1 className="font-serif text-5xl leading-[1.05] sm:text-6xl">
            Your corner of
            <br />
            the <span className="text-accent">internet</span>.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted-foreground">
            Claim a link, share it anywhere, and the people who pass
            through your life leave you kind words, memories and
            questions. Signed or anonymous. You read everything, and
            keep what you love.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              to="/signup"
              className="rounded-lg bg-primary px-6 py-3 font-medium text-primary-foreground transition hover:opacity-90"
            >
              Claim your wall
            </Link>
            <Link
              to="/$username"
              params={{ username: "angelic" }}
              className="rounded-lg border border-border bg-card px-6 py-3 font-medium transition hover:bg-secondary"
            >
              See an example wall
            </Link>
          </div>
          <p className="mt-5 text-sm text-muted-foreground">
            Free to start. No app to install. Your wall, your rules.
          </p>

          {/* Three scraps of paper, the way a fragment actually
              looks. Plain words, slightly turned, nothing glowing. */}
          <div className="mt-14 grid gap-4 sm:grid-cols-3" aria-hidden>
            <div className="rotate-[-1.5deg] rounded-lg border border-border bg-[#f6e9e4] p-5">
              <p className="font-serif text-xl leading-snug">You made my whole week and you do not even know it.</p>
              <p className="mt-3 text-sm italic text-muted-foreground">anonymous</p>
            </div>
            <div className="rotate-[1deg] rounded-lg border border-border bg-card p-5 sm:translate-y-3">
              <p className="font-serif text-xl leading-snug">Still think about that day in Port Harcourt.</p>
              <p className="mt-3 text-sm italic text-muted-foreground">a friend</p>
            </div>
            <div className="rotate-[-0.5deg] rounded-lg border border-border bg-[#e8efe9] p-5">
              <p className="font-serif text-xl leading-snug">What is one thing you wish people knew?</p>
              <p className="mt-3 text-sm italic text-muted-foreground">question box</p>
            </div>
          </div>
        </section>

        <section className="border-t border-border py-14">
          <h2 className="font-serif text-3xl sm:text-4xl">One wall, everything people want to leave you</h2>
          <dl className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2">
            {THINGS.map(([name, text]) => (
              <div key={name}>
                <dt className="font-serif text-xl">{name}</dt>
                <dd className="mt-1 leading-relaxed text-muted-foreground">{text}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="border-t border-border py-14">
          <h2 className="font-serif text-3xl sm:text-4xl">Up in three steps</h2>
          <ol className="mt-10 space-y-8">
            {[
              ["Claim your wall", "Pick a name and your wall is live, with its own link."],
              ["Share it anywhere", "Your story, your bio, your status. Anyone with the link can leave something, no account needed."],
              ["Read, answer, keep", "Everything lands in your hands. Answer what you want, keep what you love, close what you do not."],
            ].map(([name, text], i) => (
              <li key={name} className="flex gap-5">
                <span className="font-serif text-2xl text-accent">{i + 1}</span>
                <div>
                  <h3 className="font-serif text-xl">{name}</h3>
                  <p className="mt-1 max-w-xl leading-relaxed text-muted-foreground">{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="border-t border-border py-14">
          <h2 className="font-serif text-3xl sm:text-4xl">Your wall is waiting</h2>
          <p className="mt-3 max-w-xl text-lg leading-relaxed text-muted-foreground">
            Someone out there has something kind to tell you. Give them
            a place to leave it.
          </p>
          <Link
            to="/signup"
            className="mt-7 inline-block rounded-lg bg-primary px-6 py-3 font-medium text-primary-foreground transition hover:opacity-90"
          >
            Claim your wall
          </Link>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-6 py-8 text-sm text-muted-foreground">
          <p>
            <span className="font-serif text-base text-foreground">Fragments</span>
            {"  ·  "}Made with care by Angelic Charles
          </p>
          <p className="flex gap-5">
            <Link to="/$username" params={{ username: "angelic" }} className="transition hover:text-foreground">
              Angelic&rsquo;s wall
            </Link>
            <a href="https://x.com/Visionbyangelic" target="_blank" rel="noreferrer" className="transition hover:text-foreground">
              @Visionbyangelic
            </a>
          </p>
        </div>
      </footer>
    </div>
  );
}
