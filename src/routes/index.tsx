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

// The hybrid Angelic picked: pink diary base, sunshine bubble hero,
// mint envelope accents. Same little world as signup, login and the
// paper-note fragment, so the whole site feels like one app. The pitch
// stays honest: signed or anonymous, the sender chooses, never just
// another anonymous app.

const roundFont = { fontFamily: "'Baloo 2', 'Nunito', system-ui, sans-serif" } as const;

function Cloud({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <span aria-hidden className={`absolute rounded-full bg-white ${className ?? ""}`} style={style}>
      <span className="absolute -top-[95%] left-[16%] h-[180%] w-[55%] rounded-full bg-white" />
      <span className="absolute -top-[55%] right-[14%] h-[130%] w-[38%] rounded-full bg-white" />
    </span>
  );
}

function Mascot() {
  return (
    <div aria-hidden className="relative mx-auto h-[74px] w-full max-w-[360px] lg:h-[330px]">
      <span className="absolute bottom-3 right-[168px] text-sm font-extrabold text-[#e75484] lg:bottom-auto lg:left-2 lg:right-auto lg:top-1 lg:text-2xl">✦</span>
      <span className="absolute bottom-8 right-0 hidden text-lg font-extrabold text-[#159c8d] lg:block">✦</span>
      {/* Speech bubble mascot, original to Fragments */}
      <div className="absolute right-1 top-0 h-[78px] w-[94px] rotate-[5deg] rounded-[36px] rounded-bl-[12px] bg-white shadow-[0_6px_0_rgba(180,130,0,0.16)] lg:right-16 lg:top-6 lg:h-[208px] lg:w-[238px] lg:rotate-[6deg] lg:rounded-[76px] lg:rounded-bl-[18px] lg:shadow-[0_9px_0_rgba(180,130,0,0.16)]">
        <span className="absolute left-[14px] top-[58%] h-[9px] w-[17px] rounded-full bg-[#ffb3c2] lg:left-[22px] lg:h-[19px] lg:w-[34px]" />
        <span className="absolute right-[14px] top-[58%] h-[9px] w-[17px] rounded-full bg-[#ffb3c2] lg:right-[22px] lg:h-[19px] lg:w-[34px]" />
        <span className="absolute left-1/2 top-[52%] -translate-x-1/2 -translate-y-1/2 text-center leading-none">
          <span className="flex justify-center gap-[28px] lg:gap-[52px]">
            <span className="block h-[7px] w-[7px] rounded-full bg-[#33261d] lg:h-[14px] lg:w-[14px]" />
            <span className="block h-[7px] w-[7px] rounded-full bg-[#33261d] lg:h-[14px] lg:w-[14px]" />
          </span>
          <span className="mt-[1px] block text-[15px] lg:mt-[3px] lg:text-[30px]">◡</span>
        </span>
      </div>
      {/* Envelope with heart seal, tucked at the bubble's corner */}
      <div className="absolute bottom-1 right-[106px] h-[44px] w-[62px] -rotate-[7deg] rounded-[10px] border-[2.5px] border-[#a8e6d5] bg-white shadow-[0_8px_18px_rgba(35,150,130,0.16)] lg:bottom-10 lg:left-6 lg:right-auto lg:h-[84px] lg:w-[118px] lg:-rotate-[9deg] lg:rounded-[16px] lg:border-[3px]">
        <span
          className="absolute inset-0 rounded-[13px]"
          style={{
            background:
              "linear-gradient(to bottom right, transparent 49%, #cdeef2 50%, transparent 51%), linear-gradient(to bottom left, transparent 49%, #cdeef2 50%, transparent 51%)",
          }}
        />
        <span className="absolute -right-[9px] -top-[11px] grid h-[23px] w-[23px] place-items-center rounded-full border-[3px] border-white bg-[#ff8fab] text-[11px] text-white lg:-right-[13px] lg:-top-[15px] lg:h-9 lg:w-9 lg:border-4 lg:text-[15px]">
          ♥
        </span>
      </div>
    </div>
  );
}

function WallPreview() {
  // A wall the way a visitor meets it. Illustrative copy, clearly a
  // preview: signed note first, anonymous second, because the sender
  // choosing is the point.
  return (
    <div className="relative rotate-[1.1deg] rounded-[28px] bg-white p-4 shadow-[0_14px_34px_rgba(220,120,150,0.20)] lg:rounded-[34px] lg:p-5">
      <span className="absolute -top-[15px] right-[30px] rotate-3 rounded bg-[#b8ead9] px-4 py-1.5 text-xs font-extrabold text-[#23765d]">
        my people ♡
      </span>
      <div className="flex items-center gap-2.5">
        <span className="grid h-[38px] w-[38px] place-items-center rounded-full bg-[#ffe45c] text-lg lg:h-11 lg:w-11 lg:text-[21px]">🌸</span>
        <div>
          <p className="text-[17px] font-extrabold leading-tight">angelic&rsquo;s wall</p>
          <p className="text-[13px] font-bold text-[#9a8578]">myfragment.link/angelic</p>
        </div>
        <span className="ml-auto text-[#e75484]">♡</span>
      </div>
      <div className="mt-2.5 space-y-[9px] text-sm font-bold leading-snug lg:mt-3 lg:space-y-[11px] lg:text-[14.5px]">
        <div className="rounded-[17px] bg-[#fff5f8] px-3.5 py-2.5 lg:rounded-[20px] lg:py-3">
          you made my whole week, thank youuu
          <small className="mt-1 block font-bold text-[#9a8578]">- signed, Faith</small>
        </div>
        <div className="rounded-[17px] bg-[#fff8d6] px-3.5 py-2.5 lg:rounded-[20px] lg:py-3">
          I admire you more than you know
          <small className="mt-1 block font-bold text-[#9a8578]">anonymous, their choice</small>
        </div>
        <div className="rounded-[17px] bg-[#eaf7f0] px-3.5 py-2.5 lg:rounded-[20px] lg:py-3">
          best birthday plan? 🎂
          <span className="mt-2 block h-[9px] overflow-hidden rounded-full bg-[#ffe0e9]">
            <span className="block h-full w-[72%] rounded-full bg-[#ff7aa2]" />
          </span>
          <small className="mt-1 block font-bold text-[#9a8578]">picnic 72% · dinner 28%</small>
        </div>
        <div className="rounded-[17px] bg-[#eeeaff] px-3.5 py-2.5 lg:rounded-[20px] lg:py-3">
          🔒 sealed notes open on her birthday
          <small className="mt-1 block font-bold text-[#9a8578]">12 waiting</small>
        </div>
      </div>
    </div>
  );
}

const FEATURES = [
  ["💌", "Signed or anonymous", "sender chooses"],
  ["📊", "Polls & quizzes", "let them vote"],
  ["🎁", "Sealed notes", "open on the day"],
  ["🫶", "You read first", "choose what's public"],
] as const;

function Landing() {
  const { profile, user, loading } = useSession();

  return (
    <div
      className="min-h-screen px-[18px] pb-10 pt-4 text-[#33261d] sm:px-8 lg:pt-6"
      style={{
        ...roundFont,
        backgroundColor: "#ffeef3",
        backgroundImage: "radial-gradient(#ffd3df 2.2px, transparent 2.3px)",
        backgroundSize: "24px 24px",
      }}
    >
      <div className="mx-auto max-w-[1180px]">
        <header className="flex items-center justify-between px-0.5 pb-3 lg:px-1 lg:pb-5">
          <span className="text-[21px] font-extrabold lg:text-[23px]">
            fragments<span className="text-[#ff6f97]">.</span>
          </span>
          <nav className="flex items-center gap-2 text-sm font-extrabold">
            {!loading && profile ? (
              <>
                <Link
                  to="/$username"
                  params={{ username: profile.username }}
                  className="rounded-full bg-white px-4 py-2 text-[#e75484] shadow-[0_4px_14px_rgba(220,120,150,0.16)]"
                >
                  Your wall
                </Link>
                <Link
                  to="/gate"
                  className="rounded-full bg-[#ff7aa2] px-4 py-2 text-white shadow-[0_4px_0_#e75484]"
                >
                  Your gate
                </Link>
              </>
            ) : !loading && user ? (
              <Link
                to="/gate"
                className="rounded-full bg-[#ff7aa2] px-4 py-2 text-white shadow-[0_4px_0_#e75484]"
              >
                Finish setting up
              </Link>
            ) : (
              <Link
                to="/login"
                className="rounded-full bg-white px-[17px] py-[9px] text-[#e75484] shadow-[0_4px_14px_rgba(220,120,150,0.16)]"
              >
                Sign in
              </Link>
            )}
          </nav>
        </header>

        {/* Sunshine hero */}
        <section className="relative overflow-hidden rounded-[30px] bg-[#ffe45c] px-5 pb-4 pt-[18px] shadow-[0_12px_28px_rgba(210,160,30,0.20)] lg:rounded-[40px] lg:px-14 lg:pb-12 lg:pt-[52px] lg:shadow-[0_14px_34px_rgba(210,160,30,0.22)]">
          <Cloud className="right-[-20px] top-[-14px] h-[26px] w-[92px] opacity-90 lg:right-[-34px] lg:top-[38px] lg:h-[34px] lg:w-[118px]" />
          <Cloud className="bottom-[52px] left-[-28px] hidden h-[27px] w-[92px] opacity-75 lg:block" />
          <span className="absolute left-5 top-[18px] z-[3] -rotate-2 rounded bg-[#b8ead9] px-[11px] py-1 text-[11.5px] font-extrabold text-[#23765d] lg:left-[30px] lg:-rotate-3 lg:px-4 lg:py-[7px] lg:text-xs">
            my little link ♡
          </span>
          <div className="relative z-[2] grid items-center gap-2 lg:grid-cols-[1.05fr_0.95fr] lg:gap-[30px]">
            <div>
              <h1 style={roundFont} className="mt-[26px] max-w-[280px] text-[31px] font-extrabold leading-[1.1] tracking-tight lg:max-w-none lg:text-[64px] lg:leading-[1.02]">
                People have things to <span className="text-[#e75484]">tell you.</span>
              </h1>
              <p className="mb-3.5 mt-2 max-w-[430px] text-[14.5px] font-bold leading-[1.35] text-[#6b5426] lg:mb-5 lg:mt-[15px] lg:text-lg lg:leading-[1.45]">
                One link. Signed or anonymous, their choice.
              </p>
              <div className="grid grid-cols-2 gap-[9px] sm:flex sm:flex-wrap sm:items-center sm:gap-3">
                <Link
                  to="/signup"
                  className="rounded-full bg-[#ff7aa2] px-2 py-2.5 text-center text-sm font-extrabold text-white shadow-[0_3.5px_0_#e75484] transition hover:bg-[#ff6f97] sm:min-w-[230px] sm:px-[22px] sm:py-3.5 sm:text-base sm:shadow-[0_5px_0_#e75484]"
                >
                  Create my wall ♡
                </Link>
                <Link
                  to="/$username"
                  params={{ username: "angelic" }}
                  className="rounded-full border-[2.5px] border-[#33261d] bg-white px-2 py-2 text-center text-sm font-extrabold text-[#33261d] shadow-[0_3.5px_0_rgba(51,38,29,0.25)] sm:min-w-[215px] sm:border-[3px] sm:px-[22px] sm:py-3 sm:text-base sm:shadow-[0_5px_0_rgba(51,38,29,0.28)]"
                >
                  Preview wall 👀
                </Link>
              </div>
            </div>
            <Mascot />
          </div>
        </section>

        {/* Pink diary wall + features */}
        <section className="mt-2 grid items-start gap-10 lg:grid-cols-2 lg:gap-[38px]">
          <div className="mt-[22px] lg:mt-11">
            <WallPreview />
          </div>
          <div>
            <h2 style={roundFont} className="mb-4 mt-[38px] text-center text-[30px] font-extrabold leading-[1.12] lg:text-left lg:text-4xl">
              Not just anonymous.
              <br />
              It&rsquo;s your <span className="text-[#159c8d]">whole wall.</span>
            </h2>
            <div className="grid grid-cols-2 gap-[11px] lg:gap-3.5">
              {FEATURES.map(([icon, name, sub]) => (
                <div
                  key={name}
                  className="rounded-[24px] bg-white p-4 text-[15px] font-extrabold leading-snug shadow-[0_7px_18px_rgba(220,120,150,0.13)]"
                >
                  <span className="mb-1.5 block text-[25px]">{icon}</span>
                  {name}
                  <small className="block font-bold text-[#9a8578]">{sub}</small>
                </div>
              ))}
            </div>
            <p className="mt-5 text-center text-[15px] font-bold leading-relaxed text-[#9a8578] lg:text-left">
              Stories vanish in a day. Birthday letters, kind words, questions
              and inside jokes deserve one home that keeps them, and you read
              everything first.
            </p>
          </div>
        </section>

        {/* Mint closing */}
        <section
          className="relative mt-[34px] overflow-hidden rounded-[36px] px-[26px] pb-7 pt-8 text-center"
          style={{ background: "linear-gradient(#dff4ff, #effff6 60%, #fff5f8)" }}
        >
          <Cloud className="left-[-30px] top-[26px] h-[31px] w-[110px] opacity-90" />
          <Cloud className="bottom-[30px] right-[-38px] h-[35px] w-[128px] opacity-90" />
          <h2 style={roundFont} className="relative z-[2] mb-2 text-[30px] font-extrabold leading-[1.12] lg:text-4xl">
            Stories vanish.
            <br />
            Your wall keeps it ♡
          </h2>
          <p className="relative z-[2] mb-[18px] font-bold text-[#5d7d84]">
            No account needed for your people to write to you.
          </p>
          <Link
            to="/signup"
            className="relative z-[2] mx-auto block max-w-[340px] rounded-full bg-[#2fbfae] px-[22px] py-4 text-[17px] font-extrabold text-white shadow-[0_5px_0_#1e9688] transition hover:bg-[#28ab9c]"
          >
            Claim my link
          </Link>
        </section>

        <footer className="mt-[22px] flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-center text-sm font-extrabold text-[#c94f78]">
          <span>myfragment.link/you ♡</span>
          <Link to="/$username" params={{ username: "angelic" }} className="hover:text-[#e75484]">
            Angelic&rsquo;s wall
          </Link>
          <a
            href="https://x.com/Visionbyangelic"
            target="_blank"
            rel="noreferrer"
            className="hover:text-[#e75484]"
          >
            @Visionbyangelic
          </a>
        </footer>
      </div>
    </div>
  );
}
