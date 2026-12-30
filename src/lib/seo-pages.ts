// Ranking pages: reachable by direct link, sitemap and search.
// Deliberately not linked from the landing page or any wall.
export interface SeoPageContent {
  slug: string;
  title: string;
  description: string;
  keywords: string;
  heading: string;
  intro: string;
  note: string;
  sections: { heading: string; body: string }[];
  faq: { question: string; answer: string }[];
}

export const SEO_PAGES: Record<string, SeoPageContent> = {
  "anonymous-message-link": {
    slug: "anonymous-message-link",
    title: "Anonymous Message Link: Let People Tell You the Truth · Fragments",
    description:
      "Create a free anonymous message link. Friends leave signed or anonymous fragments on your wall, no account needed to write. Polls, questions and sealed notes included.",
    keywords:
      "anonymous message link, anonymous messages, send anonymous message, anonymous feedback link, ngl link alternative",
    heading: "Your anonymous message link",
    intro:
      "People have things to tell you. Some of them will only say it without their name on it. One link, your wall, and they can finally say it.",
    note: "okay but who is your favourite?",
    sections: [
      {
        heading: "How it works",
        body: "Claim your link, like myfragment.link/you, and share it anywhere. Anyone who opens it can leave you a fragment, signed with their name or fully anonymous. They need no account and no app. You read everything in Manage wall, and you decide what stays on your wall.",
      },
      {
        heading: "Signed or anonymous, their choice",
        body: "Not everything needs hiding. A kind note with a name on it hits different. Fragments lets the sender choose every time, so the honest things and the sweet things both have a way in.",
      },
      {
        heading: "You stay in control",
        body: "Turn on approve-first and nothing appears until you say yes. Hide or delete anything, any time. Private fragments land only in your inbox. Your wall, your rules.",
      },
    ],
    faq: [
      {
        question: "Is it really anonymous?",
        answer:
          "When a sender chooses anonymous, their name is hidden from you and from every visitor. If they are signed in, their username is recorded privately for safety so abuse can be traced, and visitors never see that record.",
      },
      {
        question: "Do people need an account to message me?",
        answer: "No. Anyone with your link can leave a fragment. An account is only needed to claim your own wall.",
      },
      {
        question: "Is it free?",
        answer: "Yes. Creating your wall and receiving fragments is free.",
      },
    ],
  },
  "ask-me-anything-link": {
    slug: "ask-me-anything-link",
    title: "Ask Me Anything Link: Questions Your People Actually Ask · Fragments",
    description:
      "Create a free ask me anything link. People ask signed or anonymous questions on your wall, you answer the good ones, and the answers stay on your link.",
    keywords:
      "ask me anything link, ama link, anonymous questions, ask me questions, q&a link",
    heading: "Your ask me anything link",
    intro:
      "Put one link in your bio and let people ask. The curious questions, the brave ones, the ones they would never ask in the comments.",
    note: "you still owe me that story",
    sections: [
      {
        heading: "Questions without the performance",
        body: "Comments are public theatre. A question box on your own wall is quieter, so people ask what they actually want to know. Signed or anonymous, their choice, no account needed to ask.",
      },
      {
        heading: "Answer the ones worth answering",
        body: "Questions wait in Manage wall. Answer the good ones and they publish on your wall as a proper Q&A your next visitors can read. Ignore the rest. Nothing posts itself.",
      },
      {
        heading: "More than questions",
        body: "The same wall holds fragments, polls, quizzes and sealed notes. Your bio link stops being one trick and becomes your corner of the internet.",
      },
    ],
    faq: [
      {
        question: "Can people ask anonymously?",
        answer:
          "Yes. The sender chooses signed or anonymous on every question, and anonymous names stay hidden from you and your visitors.",
      },
      {
        question: "Do answers stay on my wall?",
        answer: "Yes. Answered questions live on your wall, so your link keeps getting more interesting over time.",
      },
      {
        question: "Is it free?",
        answer: "Yes. Your wall, questions and answers are free.",
      },
    ],
  },
  "ngl-alternative": {
    slug: "ngl-alternative",
    title: "NGL Alternative: A Wall, Not Just a Message Box · Fragments",
    description:
      "Looking for an NGL alternative? Fragments gives you a wall at your own link: signed or anonymous messages, questions, polls, quizzes and sealed notes. No app needed.",
    keywords:
      "ngl alternative, ngl link alternative, anonymous message app alternative, tellonym alternative",
    heading: "An NGL alternative with a wall",
    intro:
      "NGL does its one job well: anonymous messages. Fragments starts there and keeps going. Your link is a wall people can actually visit, not just a box that empties into your inbox.",
    note: "proud of you. really.",
    sections: [
      {
        heading: "Messages that stay somewhere",
        body: "On Fragments, what people leave you can live on your wall: kind notes, memories, answered questions. Your link becomes a place that shows who your people are, not a pile of screenshots.",
      },
      {
        heading: "Signed when they want, anonymous when they need",
        body: "Anonymous-only apps force every message into hiding. Here the sender chooses. The compliment with a name on it and the confession without one both fit.",
      },
      {
        heading: "No app, no account to write",
        body: "Your people open your link in a browser and write. Polls, quizzes, sealed notes for a future day, themes that look like you. One link for everything they want to tell you.",
      },
    ],
    faq: [
      {
        question: "Is Fragments affiliated with NGL?",
        answer: "No. Fragments is independent and not affiliated with NGL.",
      },
      {
        question: "Can I still receive anonymous messages?",
        answer:
          "Yes. Anonymous sending is built in, and senders can also sign their name when they want to.",
      },
      {
        question: "Is it free?",
        answer: "Yes. Creating your wall and receiving fragments is free.",
      },
    ],
  },
  "sealed-notes": {
    slug: "sealed-notes",
    title: "Sealed Notes: Messages That Open on a Future Day · Fragments",
    description:
      "Leave sealed notes on a Fragments wall. Nobody, not even the owner, can read them until the day they open. Birthdays, anniversaries, future you.",
    keywords:
      "sealed notes, time capsule message, future message, birthday notes online, sealed message",
    heading: "Sealed notes for a future day",
    intro:
      "Some words are for later. A birthday note written today, a promise for next year, a message to a future version of someone you love. Seal it, and it waits.",
    note: "open this when you need it",
    sections: [
      {
        heading: "Nobody peeks. Not even the owner",
        body: "A sealed fragment shows on the wall as a locked note with its opening day. The words inside stay unread until that day arrives, for the owner and everyone else.",
      },
      {
        heading: "Made for the days that matter",
        body: "Collect birthday notes before the birthday. Seal encouragement for exam week. Leave something for the version of your friend who will need it in six months.",
      },
      {
        heading: "Part of your wall",
        body: "Sealed notes sit beside signed and anonymous fragments, questions, polls and quizzes, all on one link that is yours to style.",
      },
    ],
    faq: [
      {
        question: "Can the wall owner read a sealed note early?",
        answer: "No. Sealed notes stay locked for everyone until their opening day.",
      },
      {
        question: "Who can leave a sealed note?",
        answer: "Anyone with the wall link, signed or anonymous, with no account needed.",
      },
      {
        question: "Is it free?",
        answer: "Yes. Sealed notes are part of every free Fragments wall.",
      },
    ],
  },
  "message-wall": {
    slug: "message-wall",
    title: "Message Wall: One Link for Everything People Tell You · Fragments",
    description:
      "Create your own message wall with one link. Friends leave signed or anonymous fragments, ask questions, vote in polls, take quizzes and seal notes for later.",
    keywords:
      "message wall, online message wall, guestbook wall, personal link, wall of messages",
    heading: "Your own message wall",
    intro:
      "A wall that is yours, at your own link, wearing a theme that looks like you. Your people fill it with the things they have been meaning to tell you.",
    note: "leave me something",
    sections: [
      {
        heading: "Everything in one place",
        body: "Fragments, questions and answers, polls, quizzes, sealed notes. Instead of five links in your bio, one wall that holds all of it and keeps growing.",
      },
      {
        heading: "A look that is actually yours",
        body: "Pick a layout, from a Twitter-style timeline to a diary page, then bend the colours, fonts and decorations until it feels like you. Visitors see the wall you chose.",
      },
      {
        heading: "You decide what stays",
        body: "Approve-first if you want it, private fragments only you can read, hide or delete anything. A wall you manage, with private controls only you can open.",
      },
    ],
    faq: [
      {
        question: "Do visitors need an account?",
        answer: "No. Anyone with your link can leave a fragment. Accounts are only for claiming your own wall.",
      },
      {
        question: "Can messages be anonymous?",
        answer:
          "Yes. Senders choose signed or anonymous every time, and anonymous names stay hidden from you and your visitors.",
      },
      {
        question: "Is it free?",
        answer: "Yes. Your wall and everything on it is free to create and keep.",
      },
    ],
  },
};
