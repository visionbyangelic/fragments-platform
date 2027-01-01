import { ImageResponse } from "@vercel/og";
import { SITE_URL } from "@/lib/seo";
import { DEFAULT_AVATAR_URL } from "@/lib/default-wall";

// Share thumbnails follow Angelic's supplied designs exactly:
// the general card is yellow paper, handwritten notes and the
// magenta pocket; a wall card is the magenta stitched card with
// the owner's picture and one clear invitation.

export interface OgWall {
  name: string;
  username: string;
  avatarUrl?: string | null;
  coverUrl?: string | null;
}

const PAPER = "#ffe7a3";
const INK = "#2a1430";
const POCKET = "#a91458";
const PINK = "#ffc7dc";
const CREAM = "#ffedb8";

// Fonts are fetched once per server instance and kept, so
// repeat share cards do not re-download the same faces.
// A failed load is not cached, so the next card can retry.
const fontCache = new Map<string, Promise<ArrayBuffer | null>>();

function loadFont(family: string, weight: number): Promise<ArrayBuffer | null> {
  const key = `${family}:${weight}`;
  const cached = fontCache.get(key);
  if (cached) return cached;
  const loading = (async () => {
    try {
      const css = await fetch(
        `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family)}:wght@${weight}&display=swap`,
        { headers: { "User-Agent": "Mozilla/5.0" }, cache: "force-cache" },
      ).then((r) => r.text());
      const url = css.match(/src: url\((https:[^)]+)\) format\('(?:woff2?|truetype)'\)/)?.[1];
      if (!url) return null;
      return await fetch(url, { cache: "force-cache" }).then((r) => r.arrayBuffer());
    } catch {
      return null;
    }
  })();
  fontCache.set(key, loading);
  void loading.then((data) => {
    if (!data) fontCache.delete(key);
  });
  return loading;
}

async function imageDataUri(url?: string | null): Promise<string | null> {
  if (!url) return null;
  try {
    const response = await fetch(url, {
      redirect: "error",
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return null;
    const declared = Number(response.headers.get("content-length") ?? 0);
    if (declared > 2_500_000) return null;
    const type = response.headers.get("content-type")?.split(";")[0];
    if (type !== "image/jpeg" && type !== "image/png") return null;
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (!bytes.length || bytes.length > 2_500_000) return null;
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    return `data:${type};base64,${btoa(binary)}`;
  } catch {
    return null;
  }
}

function GeneralCard() {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        position: "relative",
        backgroundColor: PAPER,
        color: INK,
        fontFamily: "Bricolage Grotesque",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          position: "absolute",
          top: 54,
          left: 70,
          display: "flex",
          fontSize: 42,
          fontWeight: 800,
          letterSpacing: -1,
        }}
      >
        Fragments
      </div>
      <div
        style={{
          position: "absolute",
          top: 126,
          left: 68,
          width: 940,
          display: "flex",
          flexDirection: "column",
          fontSize: 104,
          fontWeight: 800,
          lineHeight: 1.02,
          letterSpacing: -4,
        }}
      >
        <div style={{ display: "flex" }}>People have things</div>
        <div style={{ display: "flex" }}>to tell you.</div>
      </div>

      <div
        style={{
          position: "absolute",
          left: 104,
          top: 400,
          width: 486,
          height: 154,
          display: "flex",
          padding: "28px 26px",
          boxSizing: "border-box",
          backgroundColor: "#ffffff",
          borderRadius: 14,
          fontFamily: "Gochi Hand",
          fontSize: 37,
          lineHeight: 1.1,
          transform: "rotate(-4deg)",
        }}
      >
        you still owe me that story
      </div>
      <div
        style={{
          position: "absolute",
          left: 624,
          top: 398,
          width: 486,
          height: 154,
          display: "flex",
          padding: "30px 30px",
          boxSizing: "border-box",
          backgroundColor: PINK,
          borderRadius: 14,
          fontFamily: "Gochi Hand",
          fontSize: 37,
          lineHeight: 1.1,
          transform: "rotate(3deg)",
        }}
      >
        proud of you. really.
      </div>

      <div
        style={{
          position: "absolute",
          left: 30,
          right: 30,
          top: 516,
          height: 150,
          display: "flex",
          backgroundColor: POCKET,
          borderRadius: "34px 34px 0 0",
        }}
      >
        <div
          style={{
            position: "absolute",
            left: 14,
            right: 14,
            top: 14,
            height: 150,
            display: "flex",
            border: "3px dashed rgba(255,255,255,0.78)",
            borderRadius: "26px 26px 0 0",
          }}
        />
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: 42,
            display: "flex",
            justifyContent: "center",
            color: "#ffffff",
            fontSize: 42,
            fontWeight: 800,
            letterSpacing: -1,
          }}
        >
          myfragment.link
        </div>
      </div>
    </div>
  );
}

function WallCard({
  name,
  username,
  avatarUrl,
}: {
  name: string;
  username: string;
  avatarUrl: string | null;
}) {
  const cleanName = name.replace(/^@/, "").trim() || username;
  const hasAvatar = Boolean(avatarUrl);
  const headingSize = hasAvatar
    ? cleanName.length <= 8
      ? 96
      : cleanName.length <= 12
        ? 84
        : cleanName.length <= 17
          ? 72
          : 60
    : cleanName.length <= 8
      ? 132
      : cleanName.length <= 12
        ? 116
        : cleanName.length <= 17
          ? 96
          : 80;
  const link = `myfragment.link/${username}`;
  const linkSize = link.length <= 24 ? 38 : link.length <= 30 ? 34 : 30;

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        position: "relative",
        backgroundColor: PAPER,
        fontFamily: "Bricolage Grotesque",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          position: "absolute",
          left: 18,
          right: 18,
          top: 18,
          bottom: 18,
          display: "flex",
          backgroundColor: POCKET,
          borderRadius: 38,
        }}
      >
        <div
          style={{
            position: "absolute",
            left: 18,
            right: 18,
            top: 18,
            bottom: 18,
            display: "flex",
            border: "3px dashed rgba(255,255,255,0.82)",
            borderRadius: 28,
          }}
        />

        {avatarUrl ? (
          <img
            src={avatarUrl}
            width={330}
            height={330}
            style={{
              position: "absolute",
              left: 92,
              top: 132,
              width: 330,
              height: 330,
              borderRadius: 999,
              objectFit: "cover",
              border: `10px solid ${CREAM}`,
            }}
          />
        ) : null}

        <div
          style={{
            position: "absolute",
            left: hasAvatar ? 500 : 92,
            top: hasAvatar ? 164 : 126,
            width: hasAvatar ? 640 : 980,
            display: "flex",
            flexDirection: "column",
            color: "#ffffff",
            fontSize: headingSize,
            fontWeight: 800,
            lineHeight: 1.04,
            letterSpacing: -3,
          }}
        >
          <div style={{ display: "flex" }}>Leave {cleanName}</div>
          <div style={{ display: "flex" }}>a fragment.</div>
        </div>

        <div
          style={{
            position: "absolute",
            left: hasAvatar ? 500 : 92,
            top: 442,
            width: hasAvatar ? 474 : 560,
            height: 74,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: CREAM,
            borderRadius: 18,
            color: INK,
            fontSize: linkSize,
            fontWeight: 800,
            letterSpacing: -1,
            whiteSpace: "nowrap",
          }}
        >
          {link}
        </div>
      </div>
    </div>
  );
}

export interface OgNote {
  kind: "fragment" | "qa";
  ownerName: string;
  username: string;
  senderName: string | null;
  text: string;
  answer: string | null;
  avatarUrl?: string | null;
}

function clip(text: string, limit: number): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= limit) return flat;
  return `${flat.slice(0, limit - 1).replace(/\s+\S*$/, "")}…`;
}

// A shared fragment or Q&A link shows the note itself: the
// words big on a white card over the yellow paper, who sent
// it, whose wall it lives on, and the pocket with the link.
function NoteCard({ note, avatarUrl }: { note: OgNote; avatarUrl: string | null }) {
  const isQa = note.kind === "qa";
  const sender = note.senderName?.trim() || "Anonymous";
  const body = clip(note.text, note.answer ? 150 : 300);
  const answer = note.answer ? clip(note.answer, 170) : null;
  const bodySize = answer
    ? body.length <= 60
      ? 56
      : body.length <= 120
        ? 48
        : 42
    : body.length <= 60
      ? 64
      : body.length <= 120
        ? 54
        : body.length <= 200
          ? 46
          : 40;
  const link = `myfragment.link/${note.username}`;

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        position: "relative",
        backgroundColor: PAPER,
        color: INK,
        fontFamily: "Bricolage Grotesque",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          position: "absolute",
          left: 70,
          top: 44,
          display: "flex",
          alignItems: "center",
          gap: 18,
        }}
      >
        {avatarUrl ? (
          <img
            src={avatarUrl}
            width={64}
            height={64}
            style={{
              width: 64,
              height: 64,
              borderRadius: 999,
              objectFit: "cover",
              border: `4px solid ${POCKET}`,
            }}
          />
        ) : null}
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 34, fontWeight: 800, letterSpacing: -1 }}>
            {isQa ? `Asked on ${note.ownerName}'s wall` : `A fragment for ${note.ownerName}`}
          </div>
          <div style={{ display: "flex", fontSize: 26, color: POCKET, fontWeight: 800 }}>
            @{note.username} · Fragments
          </div>
        </div>
      </div>

      <div
        style={{
          position: "absolute",
          left: 70,
          right: 70,
          top: 150,
          height: 330,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "36px 48px",
          boxSizing: "border-box",
          backgroundColor: "#ffffff",
          borderRadius: 24,
          transform: "rotate(-1deg)",
          boxShadow: "0 18px 40px rgba(42,20,48,0.18)",
        }}
      >
        <div
          style={{
            display: "flex",
            fontFamily: "Gochi Hand",
            fontSize: bodySize,
            lineHeight: 1.18,
          }}
        >
          {body}
        </div>
        {answer ? (
          <div
            style={{
              display: "flex",
              marginTop: 22,
              paddingTop: 20,
              borderTop: `3px dashed ${PINK}`,
              fontSize: 36,
              fontWeight: 800,
              lineHeight: 1.2,
              color: POCKET,
            }}
          >
            {isQa ? `${note.ownerName}: ` : `${note.ownerName} replied: `}{answer}
          </div>
        ) : null}
        <div
          style={{
            display: "flex",
            marginTop: 24,
            fontSize: 30,
            fontWeight: 800,
            color: "#7a5a6e",
          }}
        >
          — {sender}
        </div>
      </div>

      <div
        style={{
          position: "absolute",
          left: 30,
          right: 30,
          top: 516,
          height: 150,
          display: "flex",
          backgroundColor: POCKET,
          borderRadius: "34px 34px 0 0",
        }}
      >
        <div
          style={{
            position: "absolute",
            left: 14,
            right: 14,
            top: 14,
            height: 150,
            display: "flex",
            border: "3px dashed rgba(255,255,255,0.78)",
            borderRadius: "26px 26px 0 0",
          }}
        />
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: 42,
            display: "flex",
            justifyContent: "center",
            color: "#ffffff",
            fontSize: 40,
            fontWeight: 800,
            letterSpacing: -1,
          }}
        >
          {link}
        </div>
      </div>
    </div>
  );
}

export async function ogNoteImageResponse(note: OgNote): Promise<Response> {
  const [heavy, hand] = await Promise.all([
    loadFont("Bricolage Grotesque", 800),
    loadFont("Gochi Hand", 400),
  ]);
  const fonts = [
    ...(heavy
      ? [{ name: "Bricolage Grotesque", data: heavy, weight: 800 as const, style: "normal" as const }]
      : []),
    ...(hand
      ? [{ name: "Gochi Hand", data: hand, weight: 400 as const, style: "normal" as const }]
      : []),
  ];
  const avatarUrl = await imageDataUri(note.avatarUrl);
  return new ImageResponse(<NoteCard note={note} avatarUrl={avatarUrl} />, {
    width: 1200,
    height: 630,
    fonts: fonts.length ? fonts : undefined,
    headers: {
      "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
    },
  });
}

export async function ogImageResponse(
  wall?: OgWall,
  opts: { genericCache?: boolean } = {},
): Promise<Response> {
  const [heavy, hand] = await Promise.all([
    loadFont("Bricolage Grotesque", 800),
    loadFont("Gochi Hand", 400),
  ]);
  const fonts = [
    ...(heavy
      ? [{ name: "Bricolage Grotesque", data: heavy, weight: 800 as const, style: "normal" as const }]
      : []),
    ...(hand
      ? [{ name: "Gochi Hand", data: hand, weight: 400 as const, style: "normal" as const }]
      : []),
  ];
  const avatarUrl = wall ? await imageDataUri(wall.avatarUrl) : null;

  return new ImageResponse(
    wall ? (
      <WallCard name={wall.name} username={wall.username} avatarUrl={avatarUrl} />
    ) : (
      <GeneralCard />
    ),
    {
      width: 1200,
      height: 630,
      fonts: fonts.length ? fonts : undefined,
      headers: {
        // The generic card never changes, so shared caches
        // may keep it for a week. Wall cards keep the shorter
        // day, so a new picture or name shows up soon.
        "Cache-Control": opts.genericCache
          ? "public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000"
          : "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
      },
    },
  );
}

export function safeOgImageUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  if (value === "preset:cat") return `${SITE_URL}/covers/cat.jpg`;
  if (value === DEFAULT_AVATAR_URL) return `${SITE_URL}${DEFAULT_AVATAR_URL}`;
  if (value.startsWith("preset:")) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    const site = new URL(SITE_URL);
    if (url.origin === site.origin) {
      return ["/covers/cat.jpg", DEFAULT_AVATAR_URL].includes(url.pathname)
        ? url.toString()
        : null;
    }
    const projectUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
    if (!projectUrl) return null;
    const project = new URL(projectUrl);
    const inBucket =
      url.pathname.startsWith("/storage/v1/object/public/wallpapers/") ||
      url.pathname.startsWith("/storage/v1/object/public/avatars/");
    return url.origin === project.origin &&
      inBucket &&
      /\.(jpe?g|png)$/i.test(url.pathname)
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}
