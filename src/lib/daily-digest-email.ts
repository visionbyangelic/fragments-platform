// The once-a-day digest email: one mail, only on days something
// landed on the wall. Pure template code with no server imports, so
// it can be rendered for a screenshot exactly as owners receive it.
//
// Safety rules baked into the shape of the data: excerpts only ever
// carry public, unsealed fragments and questions. Sealed and private
// fragments arrive here as a count and nothing else, so their words
// and their senders cannot reach an inbox. Due sealed fragments and
// Future Me letters are a safe ready notice and a Manage wall link,
// never the message or letter itself. Reactions are counts by kind;
// who reacted is never part of this.

export interface DigestExcerpt {
  name: string;
  text: string;
}

export interface DailyDigest {
  ownerName: string;
  username: string;
  fragmentCount: number;
  sealedOrPrivateCount: number;
  sealedReadyCount?: number;
  futureMeReadyCount?: number;
  questionCount: number;
  reactionCounts: { heart: number; laugh: number; warm: number };
  fragmentExcerpts: DigestExcerpt[];
  questionExcerpts: DigestExcerpt[];
}

const SITE = "https://www.myfragment.link";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

export function digestTotal(d: DailyDigest): number {
  return (
    (d.sealedReadyCount ?? 0) +
    (d.futureMeReadyCount ?? 0) +
    d.fragmentCount +
    d.questionCount +
    d.reactionCounts.heart +
    d.reactionCounts.laugh +
    d.reactionCounts.warm
  );
}

export function digestSubject(d: DailyDigest): string {
  const bits: string[] = [];
  if (d.sealedReadyCount)
    bits.push(
      plural(d.sealedReadyCount, "sealed message ready", "sealed messages ready"),
    );
  if (d.futureMeReadyCount)
    bits.push(
      plural(
        d.futureMeReadyCount,
        "Future Me letter ready",
        "Future Me letters ready",
      ),
    );
  if (d.fragmentCount)
    bits.push(plural(d.fragmentCount, "new fragment", "new fragments"));
  if (d.questionCount)
    bits.push(plural(d.questionCount, "question", "questions"));
  const reactions =
    d.reactionCounts.heart + d.reactionCounts.laugh + d.reactionCounts.warm;
  if (reactions) bits.push(plural(reactions, "reaction", "reactions"));
  return `Your wall today: ${bits.join(", ")}`;
}

function excerptHtml(title: string, items: DigestExcerpt[]): string {
  if (!items.length) return "";
  const rows = items
    .map(
      (item) =>
        `<blockquote style="margin:12px 0;padding:14px 18px;background:#fff5f8;border-left:4px solid #a91458;border-radius:12px;">` +
        `<p style="margin:0;font-family:Georgia,serif;font-size:17px;line-height:1.5;color:#2a1430;">${escapeHtml(item.text)}</p>` +
        `<p style="margin:8px 0 0;font-size:13px;color:#8a7580;">from ${escapeHtml(item.name)}</p></blockquote>`,
    )
    .join("");
  return `<p style="margin:24px 0 0;font-size:13px;letter-spacing:2px;font-weight:700;color:#a91458;">${title}</p>${rows}`;
}

export function digestHtml(d: DailyDigest): string {
  const gateUrl = `${SITE}/gate`;
  const wallUrl = `${SITE}/${d.username}`;
  const reactions =
    d.reactionCounts.heart + d.reactionCounts.laugh + d.reactionCounts.warm;
  const summary: string[] = [];
  if (d.sealedReadyCount)
    summary.push(
      plural(d.sealedReadyCount, "sealed message ready to open", "sealed messages ready to open"),
    );
  if (d.futureMeReadyCount)
    summary.push(
      plural(
        d.futureMeReadyCount,
        "Future Me letter ready to open",
        "Future Me letters ready to open",
      ),
    );
  if (d.fragmentCount)
    summary.push(plural(d.fragmentCount, "new fragment", "new fragments"));
  if (d.questionCount)
    summary.push(plural(d.questionCount, "question waiting", "questions waiting"));
  if (reactions)
    summary.push(plural(reactions, "reaction", "reactions"));
  const reactionLine = reactions
    ? `<p style="margin:16px 0 0;font-size:15px;line-height:1.6;color:#2a1430;">Reactions: ${d.reactionCounts.heart} hearts, ${d.reactionCounts.laugh} laughter, ${d.reactionCounts.warm} warmth.</p>`
    : "";
  const sealedLine = d.sealedOrPrivateCount
    ? `<p style="margin:16px 0 0;font-size:15px;line-height:1.6;color:#2a1430;">${plural(d.sealedOrPrivateCount, "of those fragments is", "of those fragments are")} sealed or private, so nothing about ${d.sealedOrPrivateCount === 1 ? "it" : "them"} is quoted here. Open Manage wall to see what is waiting.</p>`
    : "";
  const readyLine =
    d.sealedReadyCount || d.futureMeReadyCount
      ? `<p style="margin:16px 0 0;font-size:16px;line-height:1.6;color:#2a1430;">Something you were waiting for is ready. Open Manage wall and tap <strong>Open</strong>. Nothing sealed is quoted in this email.</p>`
      : "";
  return [
    `<div style="background:#ffe7a3;padding:32px 16px;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">`,
    `<div style="max-width:520px;margin:0 auto;background:#ffffff;border:2px dashed #a91458;border-radius:24px;padding:32px 28px;">`,
    `<p style="margin:0;font-size:12px;letter-spacing:3px;color:#a91458;font-weight:700;">F R A G M E N T S</p>`,
    `<h1 style="margin:16px 0 0;font-size:26px;line-height:1.25;color:#2a1430;">People left you something today.</h1>`,
    `<p style="margin:14px 0 0;font-size:16px;line-height:1.6;color:#2a1430;">Hi ${escapeHtml(d.ownerName)}, your wall picked up ${escapeHtml(summary.join(", "))} since your last digest.</p>`,
    excerptHtml("NEW FRAGMENTS", d.fragmentExcerpts),
    excerptHtml("QUESTIONS WAITING", d.questionExcerpts),
    reactionLine,
    readyLine,
    sealedLine,
    `<p style="margin:28px 0 0;"><a href="${gateUrl}" style="display:inline-block;background:#a91458;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:13px 26px;border-radius:999px;">Manage wall</a></p>`,
    `<p style="margin:20px 0 0;font-size:13px;line-height:1.6;color:#8a7580;">Your wall: <a href="${escapeHtml(wallUrl)}" style="color:#a91458;">${escapeHtml(wallUrl.replace("https://", ""))}</a></p>`,
    `<p style="margin:6px 0 0;font-size:13px;line-height:1.6;color:#8a7580;">One email a day, only when something lands. Turn it off any time in Manage wall, under Profile, Email notifications.</p>`,
    `</div></div>`,
  ].join("");
}

export function digestText(d: DailyDigest): string {
  const lines = [
    `Hi ${d.ownerName},`,
    ``,
    digestSubject(d).replace("Your wall today: ", "Since your last digest: "),
  ];
  for (const item of d.fragmentExcerpts)
    lines.push(``, `"${item.text}"`, `from ${item.name}`);
  for (const item of d.questionExcerpts)
    lines.push(``, `Question: "${item.text}"`, `from ${item.name}`);
  if (d.sealedReadyCount || d.futureMeReadyCount)
    lines.push(
      ``,
      `Something you were waiting for is ready. Open Manage wall and tap Open. Nothing sealed is quoted in this email.`,
    );
  if (d.sealedOrPrivateCount)
    lines.push(
      ``,
      `${d.sealedOrPrivateCount} sealed or private, not quoted here.`,
    );
  lines.push(
    ``,
    `Manage wall: ${SITE}/gate`,
    `Your wall: ${SITE}/${d.username}`,
    ``,
    `One email a day, only when something lands. Turn it off in Manage wall, under Profile, Email notifications.`,
  );
  return lines.join("\n");
}
