import {
  cardPalette,
  CUSTOM_THEME_NAME,
  LEGACY_THEMES,
  THEMES,
  type ThemeDef,
} from "@/lib/themes";
import {
  customCardPalette,
  parseCustomTheme,
  type CustomTheme,
} from "@/lib/custom-theme";

// Renders a published Q&A as a story-ready card drawn on a canvas
// in a chosen theme, then hands it to the share sheet on mobile or
// downloads it elsewhere.
//
// The file is a JPEG, not a PNG: same 1080 x 1350 picture, roughly
// a tenth of the weight (a PNG of this gradient card runs to well
// over a megabyte; the JPEG lands around 100-200 KB), so it costs
// far less mobile data to save and to post.

const W = 1080;
const H = 1350;
const PAD = 84;
const SERIF = '"Cormorant Garamond", Georgia, serif';
const SANS = '"Inter", system-ui, sans-serif';

/** The colours a share card can wear: the same catalogue the
    theme picker offers: every theme plus
    the older presets still in the gallery, retired lookalikes
    hidden. The wall's own theme stays in the list even when
    retired, exactly as the picker keeps the current theme
    visible, so a card can always start in the wall's own
    colours. Custom is handled by the dialogs themselves,
    since only a custom wall has those colours to offer. */
export function shareCardThemes(wallTheme: string): ThemeDef[] {
  return [...THEMES, ...LEGACY_THEMES].filter(
    (t) => !t.retired || t.name === wallTheme,
  );
}

export type CardSize = "story" | "compact";

/** The four ways a saved card can be dressed. Colour is separate:
    every style can wear every wall palette. */
export type CardStyle = "classic" | "polaroid" | "story" | "minimal";

export const CARD_STYLES: { name: CardStyle; label: string; blurb: string }[] = [
  { name: "classic", label: "Classic", blurb: "Soft gradient" },
  { name: "polaroid", label: "Polaroid", blurb: "Framed keepsake" },
  { name: "story", label: "Story", blurb: "Bold and centred" },
  { name: "minimal", label: "Minimal", blurb: "Plain and quiet" },
];

export const CARD_SIZES: Record<
  CardSize,
  { width: number; height: number; label: string; blurb: string }
> = {
  story: {
    width: 1080,
    height: 1350,
    label: "Story",
    blurb: "1080 × 1350 · crisp, for stories",
  },
  compact: {
    width: 720,
    height: 900,
    label: "Compact",
    blurb: "720 × 900 · much lighter file",
  },
};

export interface ShareCardOptions {
  /** Any of the wall themes; defaults to the wall's own theme. */
  theme?: string;
  /** The wall's own colours when its theme is Custom. */
  customTheme?: CustomTheme | null;
  /** Story (1080 x 1350) or Compact (720 x 900). Defaults to Story. */
  size?: CardSize;
  /** Classic, Polaroid, Story or Minimal. Defaults to Classic. */
  style?: CardStyle;
  /** On iPhone and iPad, Save opens the native share sheet with
      the image file, where Save Image puts it in Photos. Elsewhere
      Save downloads. Share opens the native sheet where available
      and downloads as the fallback. */
  action?: "save" | "share";
}

export interface AnswerCardInput {
  question: string;
  answer: string;
  username: string;
  displayName: string;
  theme: string;
  /** The wall's own colours when its theme is Custom. */
  customTheme?: CustomTheme | null;
}

export interface FragmentCardInput {
  /** The fragment's words, exactly as left on the wall. */
  message: string;
  /** The name the wall shows — "Anonymous" or the signed name. */
  author: string;
  username: string;
  displayName: string;
  theme: string;
  /** The wall's own colours when its theme is Custom. */
  customTheme?: CustomTheme | null;
  /** The colour the sender picked for this fragment, as stored
      ("blush", "sky", ...). The card wears it as its glow and
      shard, so the picture keeps the fragment's own colour. */
  color?: string | null;
  /** The owner's public reply, when they answered this
      fragment. It is drawn under the fragment, labelled, so
      the saved image carries both sides of the exchange. */
  reply?: string | null;
}

// The stored fragment colours, kept in step with FRAGMENT_COLORS
// in entries.ts by hand so this file does not pull the database
// client in just for a colour list. On the wall each one is a
// pale tint behind the words; painted at that strength on a pale
// card it vanishes, so the card wears a deeper shade of the same
// colour for its glow, shard and eyebrow. The theme-derived
// picks (accent, muted, plain) take the card palette's own.
const FRAGMENT_CARD_COLORS: Record<string, string> = {
  blush: "#e75480",
  lavender: "#8b6fd8",
  lilac: "#c05fd0",
  sky: "#3d8fd1",
  mint: "#2fae7d",
  peach: "#e8833a",
  black: "#000000",
};

/** The fragment's own colour for the card, or null when the
    fragment has none stored. */
function fragmentCardColor(
  color: string | null | undefined,
  pal: ReturnType<typeof paletteFor>,
): string | null {
  if (!color) return null;
  if (color === "accent") return pal.accent;
  if (color === "muted" || color === "plain") return pal.muted;
  return FRAGMENT_CARD_COLORS[color] ?? null;
}

/** A custom wall's cards wear its own colours; presets wear theirs. */
function paletteFor(theme: string, custom?: CustomTheme | null) {
  const picks = parseCustomTheme(custom);
  if (theme === CUSTOM_THEME_NAME && picks) return customCardPalette(picks);
  return cardPalette(theme);
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}


type CardPalette = ReturnType<typeof paletteFor>;

interface CardLayout {
  pad: number;
  top: number;
  footerTop: number;
  centred: boolean;
}

function layoutFor(style: CardStyle): CardLayout {
  switch (style) {
    case "polaroid":
      return { pad: 144, top: 168, footerTop: 1050, centred: true };
    case "story":
      return { pad: 96, top: 120, footerTop: H - 150, centred: true };
    case "minimal":
      return { pad: 108, top: 132, footerTop: H - 140, centred: true };
    default:
      return { pad: PAD, top: 96, footerTop: H - 150, centred: false };
  }
}

function paintCardBackground(
  ctx: CanvasRenderingContext2D,
  pal: CardPalette,
  style: CardStyle,
  glow = pal.accent,
) {
  if (style === "polaroid") {
    ctx.fillStyle = "#f6ead9";
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.shadowColor = "rgba(74, 48, 28, 0.28)";
    ctx.shadowBlur = 46;
    ctx.shadowOffsetY = 18;
    roundRect(ctx, 48, 42, W - 96, H - 84, 18);
    ctx.fillStyle = "#fffdf8";
    ctx.fill();
    ctx.restore();

    ctx.save();
    roundRect(ctx, 96, 90, W - 192, 1036, 8);
    ctx.clip();
    const grad = ctx.createLinearGradient(96, 90, W - 96, 1126);
    grad.addColorStop(0, pal.bg[0]);
    grad.addColorStop(0.55, pal.bg[1]);
    grad.addColorStop(1, pal.bg[2]);
    ctx.fillStyle = grad;
    ctx.fillRect(96, 90, W - 192, 1036);
    const aura = ctx.createRadialGradient(W * 0.28, 250, 0, W * 0.28, 250, 560);
    aura.addColorStop(0, glow + "55");
    aura.addColorStop(1, glow + "00");
    ctx.fillStyle = aura;
    ctx.fillRect(96, 90, W - 192, 1036);
    ctx.restore();
    return;
  }

  if (style === "minimal") {
    ctx.fillStyle = pal.letter;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = pal.muted;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 2;
    ctx.strokeRect(42, 42, W - 84, H - 84);
    ctx.globalAlpha = 1;
    return;
  }

  const grad = ctx.createLinearGradient(0, 0, W, H);
  if (style === "story") {
    grad.addColorStop(0, pal.accent);
    grad.addColorStop(0.42, pal.bg[1]);
    grad.addColorStop(1, pal.bg[2]);
  } else {
    grad.addColorStop(0, pal.bg[0]);
    grad.addColorStop(0.5, pal.bg[1]);
    grad.addColorStop(1, pal.bg[2]);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  const aura = ctx.createRadialGradient(W * 0.25, H * 0.15, 0, W * 0.25, H * 0.15, 620);
  aura.addColorStop(0, glow + (style === "story" ? "66" : "55"));
  aura.addColorStop(1, glow + "00");
  ctx.fillStyle = aura;
  ctx.fillRect(0, 0, W, H);

  if (style === "story") {
    ctx.strokeStyle = pal.bg[1];
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = 3;
    roundRect(ctx, 36, 36, W - 72, H - 72, 44);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

function drawCardHeader(
  ctx: CanvasRenderingContext2D,
  pal: CardPalette,
  displayName: string,
  style: CardStyle,
  layout: CardLayout,
): number {
  const x = layout.centred ? W / 2 : layout.pad;
  ctx.textAlign = layout.centred ? "center" : "left";
  ctx.fillStyle = style === "minimal" ? pal.letterInk : pal.muted;
  ctx.globalAlpha = style === "minimal" ? 0.62 : 1;
  ctx.font = `600 30px ${SANS}`;
  ctx.fillText("F R A G M E N T S", x, layout.top);
  ctx.globalAlpha = 1;
  ctx.fillStyle = style === "minimal" ? pal.letterInk : pal.ink;
  ctx.font = `italic 600 44px ${SERIF}`;
  ctx.fillText(`${displayName}'s wall`, x, layout.top + 52);
  ctx.textAlign = "left";
  return layout.top + 136;
}

function drawCardFooter(
  ctx: CanvasRenderingContext2D,
  pal: CardPalette,
  _username: string,
  tag: string,
  style: CardStyle,
) {
  // The saved picture stays clean: no link pill printed on it.
  // Sharing happens through Share as link, where the thumbnail
  // already carries the wall.
  ctx.textAlign = "center";
  if (style === "polaroid") {
    ctx.fillStyle = "#4a3428";
    ctx.globalAlpha = 0.72;
    ctx.font = `italic 600 36px ${SERIF}`;
    ctx.fillText(tag, W / 2, 1206);
  } else if (style === "minimal") {
    ctx.fillStyle = pal.letterInk;
    ctx.globalAlpha = 0.62;
    ctx.font = `500 28px ${SANS}`;
    ctx.fillText(tag, W / 2, H - 72);
  } else {
    ctx.fillStyle = pal.muted;
    ctx.font = `500 30px ${SANS}`;
    ctx.fillText(tag, W / 2, H - 64);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = "left";
}

function drawCentredLines(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  startY: number,
  lineH: number,
): number {
  let y = startY;
  ctx.textAlign = "center";
  for (const line of lines) {
    y += lineH;
    ctx.fillText(line, W / 2, y);
  }
  ctx.textAlign = "left";
  return y;
}

async function renderAnswerCanvas(
  input: AnswerCardInput,
  theme: string,
  custom?: CustomTheme | null,
  style: CardStyle = "classic",
): Promise<HTMLCanvasElement> {
  const pal = paletteFor(theme, custom);
  const layout = layoutFor(style);
  await document.fonts.ready;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available");

  paintCardBackground(ctx, pal, style);
  const innerW = W - layout.pad * 2;
  let y = drawCardHeader(ctx, pal, input.displayName, style, layout);

  // The question
  ctx.fillStyle = pal.accent;
  ctx.font = `600 26px ${SANS}`;
  ctx.textAlign = layout.centred ? "center" : "left";
  ctx.fillText("SOMEONE ASKED", layout.centred ? W / 2 : layout.pad, y);
  ctx.textAlign = "left";
  y += 26;

  let qSize = 68;
  let qLines: string[] = [];
  for (;;) {
    ctx.font = `600 ${qSize}px ${SERIF}`;
    qLines = wrapLines(ctx, input.question, innerW);
    if (qLines.length <= 5 || qSize <= 40) break;
    qSize -= 6;
  }
  ctx.fillStyle = style === "minimal" ? pal.letterInk : pal.ink;
  const qLineH = qSize * 1.16;
  if (layout.centred) {
    y = drawCentredLines(ctx, qLines, y, qLineH);
  } else {
    for (const line of qLines) {
      y += qLineH;
      ctx.fillText(line, layout.pad, y);
    }
  }
  y += 64;

  // The answer, on a letter card. Shrink the type until it fits the
  // space left above the footer.
  const footerTop = layout.footerTop;
  let aSize = 56;
  let aLines: string[] = [];
  let boxH = 0;
  for (;;) {
    ctx.font = `500 ${aSize}px ${SERIF}`;
    aLines = wrapLines(
      ctx,
      input.answer.trim() || `Waiting for ${input.displayName} to answer.`,
      innerW - 96,
    );
    boxH = aLines.length * aSize * 1.22 + 150;
    if (y + boxH <= footerTop || aSize <= 32) break;
    aSize -= 4;
  }
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.28)";
  ctx.shadowBlur = 42;
  ctx.shadowOffsetY = 14;
  roundRect(ctx, layout.pad, y, innerW, boxH, 28);
  ctx.fillStyle = pal.letter;
  ctx.fill();
  ctx.restore();

  let ay = y + 78;
  ctx.font = `500 ${aSize}px ${SERIF}`;
  ctx.fillStyle = pal.letterInk;
  if (layout.centred) {
    ay = drawCentredLines(ctx, aLines, ay - aSize * 1.22, aSize * 1.22) + aSize * 1.22;
  } else {
    for (const line of aLines) {
      ctx.fillText(line, layout.pad + 48, ay);
      ay += aSize * 1.22;
    }
  }
  ctx.font = `italic 600 36px ${SERIF}`;
  ctx.fillStyle = pal.letterInk;
  ctx.globalAlpha = 0.75;
  ctx.textAlign = layout.centred ? "center" : "left";
  if (input.answer.trim()) {
    ctx.fillText(`— ${input.displayName}`, layout.centred ? W / 2 : layout.pad + 48, ay + 16);
  }
  ctx.textAlign = "left";
  ctx.globalAlpha = 1;

  drawCardFooter(ctx, pal, input.username, "Leave a little something", style);

  return canvas;
}

/** A fragment on its own card: the words are the whole card, so they
    get the big type and the shrink-to-fit treatment the answer gets
    in the Q&A card. A fragment can be up to 3000 characters and the
    card cannot hold that at a readable size, so once the type has
    shrunk to its floor the lines are cut with an ellipsis. */
async function renderFragmentCanvas(
  input: FragmentCardInput,
  theme: string,
  custom?: CustomTheme | null,
  style: CardStyle = "classic",
): Promise<HTMLCanvasElement> {
  const pal = paletteFor(theme, custom);
  const layout = layoutFor(style);
  await document.fonts.ready;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available");

  // The fragment's own colour, when it has one stored: the glow
  // and the little shard by the eyebrow wear it, so the card
  // keeps the colour the sender picked. Everything else about
  // the card stays the theme's.
  const ownColor = fragmentCardColor(input.color, pal);
  const glow =
    ownColor && /^#[0-9a-f]{6}$/i.test(ownColor) ? ownColor : pal.accent;

  paintCardBackground(ctx, pal, style, glow);
  const innerW = W - layout.pad * 2;
  let y = drawCardHeader(ctx, pal, input.displayName, style, layout);

  // The fragment. Short fragments get big type and a centred block:
  // the words are the poster, so they grow to fill the card and sit
  // in the middle of it instead of floating at the top with dead
  // space underneath. Long fragments shrink the same way they always
  // did, down to the same floor, and fill the card as before.
  ctx.fillStyle = pal.accent;
  ctx.font = `600 26px ${SANS}`;
  if (ownColor && !layout.centred) {
    // A little shard in the fragment's own colour, leaning the
    // way the shards in the app icon lean.
    ctx.save();
    ctx.fillStyle = ownColor;
    ctx.beginPath();
    ctx.moveTo(layout.pad + 2, y - 24);
    ctx.lineTo(layout.pad + 22, y - 28);
    ctx.lineTo(layout.pad + 19, y + 2);
    ctx.lineTo(layout.pad, y - 1);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = ownColor;
    ctx.fillText("A FRAGMENT", layout.pad + 40, y);
  } else {
    if (ownColor) ctx.fillStyle = ownColor;
    ctx.textAlign = layout.centred ? "center" : "left";
    ctx.fillText("A FRAGMENT", layout.centred ? W / 2 : layout.pad, y);
    ctx.textAlign = "left";
  }
  y += 26;

  const footerTop = layout.footerTop;
  const contentTop = y;
  const availH = footerTop - contentTop;

  // With a reply, the card holds the whole exchange: the
  // fragment up top at a calmer size, then the owner's reply
  // on a letter card underneath, labelled with their name.
  // Both shrink to fit, and each ends with an ellipsis rather
  // than running off the card.
  const replyText = input.reply?.trim();
  if (replyText) {
    const gap = 56;
    const fragAvail = Math.floor(availH * 0.52);
    let fSize = 84;
    let fLines: string[] = [];
    for (;;) {
      ctx.font = `500 ${fSize}px ${SERIF}`;
      fLines = wrapLines(ctx, input.message, innerW);
      if (fLines.length * fSize * 1.22 + 84 <= fragAvail || fSize <= 34) break;
      fSize -= 4;
    }
    const fLineH = fSize * 1.22;
    const maxFragLines = Math.max(1, Math.floor((fragAvail - 84) / fLineH));
    if (fLines.length > maxFragLines) {
      fLines = fLines.slice(0, maxFragLines);
      fLines[maxFragLines - 1] = `${fLines[maxFragLines - 1].replace(/\s+\S*$/, "")}…`;
    }
    let ty = contentTop;
    ctx.font = `500 ${fSize}px ${SERIF}`;
    ctx.fillStyle = style === "minimal" ? pal.letterInk : pal.ink;
    if (layout.centred) {
      ty = drawCentredLines(ctx, fLines, ty, fLineH);
    } else {
      for (const line of fLines) {
        ty += fLineH;
        ctx.fillText(line, layout.pad, ty);
      }
    }
    ctx.font = `italic 600 36px ${SERIF}`;
    ctx.globalAlpha = 0.75;
    ctx.textAlign = layout.centred ? "center" : "left";
    ctx.fillText(`— ${input.author}`, layout.centred ? W / 2 : layout.pad, ty + 58);
    ctx.textAlign = "left";
    ctx.globalAlpha = 1;

    const boxTop = contentTop + fragAvail + gap;
    const boxAvail = footerTop - boxTop;
    let rSize = 54;
    let rLines: string[] = [];
    let boxH = 0;
    for (;;) {
      ctx.font = `500 ${rSize}px ${SERIF}`;
      rLines = wrapLines(ctx, replyText, innerW - 96);
      boxH = rLines.length * rSize * 1.22 + 168;
      if (boxH <= boxAvail || rSize <= 32) break;
      rSize -= 4;
    }
    const rLineH = rSize * 1.22;
    const maxReplyLines = Math.max(1, Math.floor((boxAvail - 168) / rLineH));
    if (rLines.length > maxReplyLines) {
      rLines = rLines.slice(0, maxReplyLines);
      rLines[maxReplyLines - 1] = `${rLines[maxReplyLines - 1].replace(/\s+\S*$/, "")}…`;
      boxH = rLines.length * rLineH + 168;
    }
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.28)";
    ctx.shadowBlur = 42;
    ctx.shadowOffsetY = 14;
    roundRect(ctx, layout.pad, boxTop, innerW, boxH, 28);
    ctx.fillStyle = style === "minimal" ? pal.bg[1] : pal.letter;
    ctx.fill();
    ctx.restore();

    ctx.font = `600 26px ${SANS}`;
    ctx.fillStyle = pal.accent;
    ctx.textAlign = layout.centred ? "center" : "left";
    ctx.fillText(
      `${input.displayName.toUpperCase()} REPLIED`,
      layout.centred ? W / 2 : layout.pad + 48,
      boxTop + 62,
    );
    ctx.textAlign = "left";
    let ry = boxTop + 62;
    ctx.font = `500 ${rSize}px ${SERIF}`;
    ctx.fillStyle = pal.letterInk;
    if (layout.centred) {
      ry = drawCentredLines(ctx, rLines, ry, rLineH);
    } else {
      for (const line of rLines) {
        ry += rLineH;
        ctx.fillText(line, layout.pad + 48, ry);
      }
    }
    ctx.font = `italic 600 36px ${SERIF}`;
    ctx.globalAlpha = 0.75;
    ctx.textAlign = layout.centred ? "center" : "left";
    ctx.fillText(
      `— ${input.displayName}`,
      layout.centred ? W / 2 : layout.pad + 48,
      ry + 58,
    );
    ctx.textAlign = "left";
    ctx.globalAlpha = 1;

    drawCardFooter(ctx, pal, input.username, "Leave a little something", style);
    return canvas;
  }

  let fSize = 110;
  let fLines: string[] = [];
  let blockH = 0;
  for (;;) {
    ctx.font = `500 ${fSize}px ${SERIF}`;
    fLines = wrapLines(ctx, input.message, innerW);
    blockH = fLines.length * fSize * 1.22 + 100;
    if (blockH <= availH || fSize <= 30) break;
    fSize -= 4;
  }
  // Still too long at the smallest readable size: keep what fits and
  // end with an ellipsis, the way the wall itself clamps long notes.
  const lineH = fSize * 1.22;
  const maxLines = Math.max(1, Math.floor((availH - 100) / lineH));
  if (fLines.length > maxLines) {
    fLines = fLines.slice(0, maxLines);
    fLines[maxLines - 1] = `${fLines[maxLines - 1].replace(/\s+\S*$/, "")}…`;
    blockH = fLines.length * lineH + 100;
  }
  let ty = contentTop + (availH - blockH) / 2;
  ctx.font = `500 ${fSize}px ${SERIF}`;
  ctx.fillStyle = style === "minimal" ? pal.letterInk : pal.ink;
  if (layout.centred) {
    ty = drawCentredLines(ctx, fLines, ty, lineH);
  } else {
    for (const line of fLines) {
      ty += lineH;
      ctx.fillText(line, layout.pad, ty);
    }
  }
  ctx.font = `italic 600 36px ${SERIF}`;
  ctx.fillStyle = style === "minimal" ? pal.letterInk : pal.ink;
  ctx.globalAlpha = 0.75;
  ctx.textAlign = layout.centred ? "center" : "left";
  ctx.fillText(`— ${input.author}`, layout.centred ? W / 2 : layout.pad, ty + 62);
  ctx.textAlign = "left";
  ctx.globalAlpha = 1;

  drawCardFooter(ctx, pal, input.username, "Leave a little something", style);

  return canvas;
}

function canvasToJpeg(
  source: HTMLCanvasElement,
  width: number,
  height: number,
  quality: number,
): Promise<Blob> {
  let canvas = source;
  if (source.width !== width || source.height !== height) {
    canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas is not available");
    ctx.drawImage(source, 0, 0, width, height);
  }
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Could not render the card"))),
      "image/jpeg",
      quality,
    );
  });
}

export type CardDeliveryResult = "shared" | "downloaded" | "cancelled";

// The save dialog renders every style for its preview. Keep the
// matching compact JPEG file from that pass, so tapping Save can
// call the iPhone share sheet immediately instead of spending the
// tap's short-lived permission on another canvas render. Safari
// can otherwise reject the sheet or fall back to a browser
// download that lands in Files instead of Photos.
const preparedCardFiles = new Map<string, File>();

function preparedCardKey(
  kind: string,
  input: { username: string; theme: string; customTheme?: CustomTheme | null },
  options: ShareCardOptions,
): string {
  return JSON.stringify({
    kind,
    input,
    theme: options.theme ?? input.theme,
    customTheme: options.customTheme ?? input.customTheme ?? null,
    style: options.style ?? "classic",
    size: options.size ?? "compact",
  });
}

async function prepareCardFile(
  kind: string,
  input: { username: string; theme: string; customTheme?: CustomTheme | null },
  options: ShareCardOptions,
  canvas: HTMLCanvasElement,
  fileName: string,
): Promise<void> {
  const blob = await canvasToJpeg(canvas, 720, 900, 0.85);
  const key = preparedCardKey(kind, input, { ...options, size: "compact" });
  preparedCardFiles.delete(key);
  preparedCardFiles.set(key, new File([blob], fileName, { type: "image/jpeg" }));
  // Four styles for the current colour are useful; older cards are not.
  while (preparedCardFiles.size > 8) {
    const oldest = preparedCardFiles.keys().next().value;
    if (!oldest) break;
    preparedCardFiles.delete(oldest);
  }
}

function downloadCardFile(file: File): "downloaded" {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return "downloaded";
}

function isAppleTouchDevice(): boolean {
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

function deliverCardFile(
  file: File,
  action: ShareCardOptions["action"],
): Promise<CardDeliveryResult> {
  const nav = navigator as Navigator & {
    canShare?: (data: { files: File[] }) => boolean;
    share?: (data: { files: File[]; title?: string }) => Promise<void>;
  };

  // Save means Photos on iPhone, not Safari's download folder.
  // The native sheet is the web route to Save Image. Desktop Save
  // stays a direct download, while Share uses the sheet anywhere
  // the browser supports sharing this exact file.
  const useNativeSheet = action !== "save" || isAppleTouchDevice();
  if (useNativeSheet && nav.share) {
    let canShareFile = false;
    try {
      canShareFile = !nav.canShare || nav.canShare({ files: [file] });
    } catch {
      canShareFile = false;
    }
    if (canShareFile) {
      try {
        return nav
          .share({ files: [file], title: "Fragments" })
          .then(() => "shared" as const)
          .catch((error: unknown) => {
            // Closing the sheet is a choice, not a failure. Do not
            // surprise the person with a download after they cancel.
            if (error instanceof DOMException && error.name === "AbortError") {
              return "cancelled" as const;
            }
            return downloadCardFile(file);
          });
      } catch {
        return Promise.resolve(downloadCardFile(file));
      }
    }
  }

  return Promise.resolve(downloadCardFile(file));
}

async function renderAndDeliverCard(
  kind: string,
  input: { username: string; theme: string; customTheme?: CustomTheme | null },
  options: ShareCardOptions,
  fileName: string,
  render: () => Promise<Blob>,
): Promise<CardDeliveryResult> {
  if ((options.size ?? "compact") === "compact") {
    const prepared = preparedCardFiles.get(preparedCardKey(kind, input, options));
    // Deliberately no await before this call: the prepared file
    // lets the share sheet open inside the original tap.
    if (prepared) return deliverCardFile(prepared, options.action);
  }
  const blob = await render();
  return deliverCardFile(
    new File([blob], fileName, { type: "image/jpeg" }),
    options.action,
  );
}

export async function renderAnswerCard(
  input: AnswerCardInput,
  options: ShareCardOptions = {},
): Promise<Blob> {
  const size = CARD_SIZES[options.size ?? "story"];
  const canvas = await renderAnswerCanvas(
    input,
    options.theme ?? input.theme,
    options.customTheme ?? input.customTheme,
    options.style ?? "classic",
  );
  return canvasToJpeg(canvas, size.width, size.height, 0.85);
}

/** Small JPEG data URL for the live preview in the save dialog. */
export async function renderAnswerCardPreview(
  input: AnswerCardInput,
  options: ShareCardOptions = {},
): Promise<string> {
  const canvas = await renderAnswerCanvas(
    input,
    options.theme ?? input.theme,
    options.customTheme ?? input.customTheme,
    options.style ?? "classic",
  );
  await prepareCardFile("answer", input, options, canvas, `fragments-${input.username}.jpg`);
  const small = document.createElement("canvas");
  small.width = 720;
  small.height = 900;
  const ctx = small.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available");
  ctx.drawImage(canvas, 0, 0, 720, 900);
  return small.toDataURL("image/jpeg", 0.9);
}

export function shareAnswerCard(
  input: AnswerCardInput,
  options: ShareCardOptions = {},
): Promise<CardDeliveryResult> {
  return renderAndDeliverCard(
    "answer",
    input,
    options,
    `fragments-${input.username}.jpg`,
    () => renderAnswerCard(input, options),
  );
}

export async function renderFragmentCard(
  input: FragmentCardInput,
  options: ShareCardOptions = {},
): Promise<Blob> {
  const size = CARD_SIZES[options.size ?? "story"];
  const canvas = await renderFragmentCanvas(
    input,
    options.theme ?? input.theme,
    options.customTheme ?? input.customTheme,
    options.style ?? "classic",
  );
  return canvasToJpeg(canvas, size.width, size.height, 0.85);
}

/** Small JPEG data URL for the live preview in the save dialog. */
export async function renderFragmentCardPreview(
  input: FragmentCardInput,
  options: ShareCardOptions = {},
): Promise<string> {
  const canvas = await renderFragmentCanvas(
    input,
    options.theme ?? input.theme,
    options.customTheme ?? input.customTheme,
    options.style ?? "classic",
  );
  await prepareCardFile("fragment", input, options, canvas, `fragments-${input.username}.jpg`);
  const small = document.createElement("canvas");
  small.width = 720;
  small.height = 900;
  const ctx = small.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available");
  ctx.drawImage(canvas, 0, 0, 720, 900);
  return small.toDataURL("image/jpeg", 0.9);
}

export function shareFragmentCard(
  input: FragmentCardInput,
  options: ShareCardOptions = {},
): Promise<CardDeliveryResult> {
  return renderAndDeliverCard(
    "fragment",
    input,
    options,
    `fragments-${input.username}.jpg`,
    () => renderFragmentCard(input, options),
  );
}

export interface ScoreCardInput {
  /** Points the player scored. */
  score: number;
  /** Questions in the quiz. */
  total: number;
  /** The quiz title. */
  quizTitle: string;
  /** The name the player played under. */
  playerName: string;
  username: string;
  displayName: string;
  theme: string;
  /** The wall's own colours when its theme is Custom. */
  customTheme?: CustomTheme | null;
}

/** A quiz score on its own card: the score is the poster, big in
    the middle, with the quiz title above it and the player's name
    underneath. */
async function renderScoreCanvas(
  input: ScoreCardInput,
  theme: string,
  custom?: CustomTheme | null,
  style: CardStyle = "classic",
): Promise<HTMLCanvasElement> {
  const pal = paletteFor(theme, custom);
  const layout = layoutFor(style);
  await document.fonts.ready;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available");

  paintCardBackground(ctx, pal, style);
  const innerW = W - layout.pad * 2;
  let y = drawCardHeader(ctx, pal, input.displayName, style, layout);

  // The quiz title
  ctx.fillStyle = pal.accent;
  ctx.font = `600 26px ${SANS}`;
  ctx.textAlign = layout.centred ? "center" : "left";
  ctx.fillText("HOW WELL DO YOU KNOW ME?", layout.centred ? W / 2 : layout.pad, y);
  ctx.textAlign = "left";
  y += 26;

  const footerTop = layout.footerTop;
  const contentTop = y;
  const availH = footerTop - contentTop;
  let tSize = 64;
  let tLines: string[] = [];
  for (;;) {
    ctx.font = `600 ${tSize}px ${SERIF}`;
    tLines = wrapLines(ctx, input.quizTitle, innerW);
    if (tLines.length <= 3 || tSize <= 36) break;
    tSize -= 4;
  }
  const titleH = tLines.length * tSize * 1.16;
  const scoreSize = 230;
  const scoreH = scoreSize * 1.1;
  const nameH = 62;
  const blockH = titleH + 40 + scoreH + 30 + nameH;
  let ty = contentTop + (availH - blockH) / 2;
  ctx.font = `600 ${tSize}px ${SERIF}`;
  ctx.fillStyle = style === "minimal" ? pal.letterInk : pal.ink;
  if (layout.centred) {
    ty = drawCentredLines(ctx, tLines, ty, tSize * 1.16);
  } else {
    for (const line of tLines) {
      ty += tSize * 1.16;
      ctx.fillText(line, layout.pad, ty);
    }
  }

  // The score itself, big and centred — it is the whole point.
  ty += 40 + scoreSize;
  ctx.font = `600 ${scoreSize}px ${SERIF}`;
  ctx.fillStyle = pal.accent;
  ctx.textAlign = "center";
  ctx.fillText(`${input.score}/${input.total}`, W / 2, ty);
  ctx.textAlign = "left";

  ty += 30 + 44;
  ctx.font = `italic 600 40px ${SERIF}`;
  ctx.fillStyle = style === "minimal" ? pal.letterInk : pal.ink;
  ctx.globalAlpha = 0.75;
  ctx.textAlign = layout.centred ? "center" : "left";
  ctx.fillText(`— ${input.playerName}`, layout.centred ? W / 2 : layout.pad, ty);
  ctx.textAlign = "left";
  ctx.globalAlpha = 1;

  drawCardFooter(ctx, pal, input.username, "Take the quiz — beat my score", style);

  return canvas;
}

export async function renderScoreCard(
  input: ScoreCardInput,
  options: ShareCardOptions = {},
): Promise<Blob> {
  const size = CARD_SIZES[options.size ?? "story"];
  const canvas = await renderScoreCanvas(
    input,
    options.theme ?? input.theme,
    options.customTheme ?? input.customTheme,
    options.style ?? "classic",
  );
  return canvasToJpeg(canvas, size.width, size.height, 0.85);
}

/** Small JPEG data URL for the live preview in the save dialog. */
export async function renderScoreCardPreview(
  input: ScoreCardInput,
  options: ShareCardOptions = {},
): Promise<string> {
  const canvas = await renderScoreCanvas(
    input,
    options.theme ?? input.theme,
    options.customTheme ?? input.customTheme,
    options.style ?? "classic",
  );
  await prepareCardFile("score", input, options, canvas, `fragments-${input.username}-quiz.jpg`);
  const small = document.createElement("canvas");
  small.width = 720;
  small.height = 900;
  const ctx = small.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available");
  ctx.drawImage(canvas, 0, 0, 720, 900);
  return small.toDataURL("image/jpeg", 0.9);
}

export function shareScoreCard(
  input: ScoreCardInput,
  options: ShareCardOptions = {},
): Promise<CardDeliveryResult> {
  return renderAndDeliverCard(
    "score",
    input,
    options,
    `fragments-${input.username}-quiz.jpg`,
    () => renderScoreCard(input, options),
  );
}
