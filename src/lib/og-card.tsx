import { ImageResponse } from "@vercel/og";
import { SITE_URL } from "@/lib/seo";

// The share thumbnail: yellow paper, handwritten notes and the
// magenta pocket from the landing design, with the wall owner's
// name and picture when they have one. Rendered per wall so a
// shared link looks like a person, not a purple placeholder.

export interface OgWall {
  name: string;
  username: string;
  avatarUrl?: string | null;
  coverUrl?: string | null;
}

const PAPER = "#ffe7a3";
const INK = "#2a1430";
const POCKET = "#a91458";
const MINT = "#bfe8cf";
const PINK = "#ffd3e2";

async function loadFont(family: string, weight: number): Promise<ArrayBuffer | null> {
  try {
    const css = await fetch(
      `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family)}:wght@${weight}&display=swap`,
      { headers: { "User-Agent": "Mozilla/5.0" } },
    ).then((r) => r.text());
    const url = css.match(/src: url\((https:[^)]+)\) format\('woff2?'\)/)?.[1];
    if (!url) return null;
    return await fetch(url).then((r) => r.arrayBuffer());
  } catch {
    return null;
  }
}

async function imageDataUri(url?: string | null): Promise<string | null> {
  if (!url) return null;
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return null;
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

function Note({
  children,
  bg,
  rotate,
  width,
}: {
  children: string;
  bg: string;
  rotate: string;
  width: number;
}) {
  return (
    <div
      style={{
        display: "flex",
        width,
        padding: "18px 22px",
        backgroundColor: bg,
        borderRadius: 10,
        boxShadow: "0 10px 24px rgba(42,20,48,0.18)",
        fontFamily: "Gochi Hand",
        fontSize: 30,
        lineHeight: 1.15,
        color: INK,
        transform: `rotate(${rotate})`,
      }}
    >
      {children}
    </div>
  );
}

export async function ogImageResponse(wall?: OgWall): Promise<Response> {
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
  const [avatarUrl, coverUrl] = await Promise.all([
    imageDataUri(wall?.avatarUrl),
    imageDataUri(wall?.coverUrl),
  ]);
  const name = wall?.name?.trim() || "Fragments";
  const handle = wall?.username ? `@${wall.username}` : "myfragment.link";
  const initial = name.charAt(0).toUpperCase() || "F";

  return new ImageResponse(
    (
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
        {coverUrl ? (
          <img
            src={coverUrl}
            width={1200}
            height={170}
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: 1200,
              height: 170,
              objectFit: "cover",
            }}
          />
        ) : null}
        <div
          style={{
            position: "absolute",
            top: coverUrl ? 188 : 42,
            left: 56,
            display: "flex",
            fontSize: 30,
            fontWeight: 800,
            letterSpacing: -0.5,
          }}
        >
          Fragments
        </div>
        <div
          style={{
            position: "absolute",
            top: coverUrl ? 222 : 92,
            left: 56,
            width: coverUrl ? 560 : 640,
            display: "flex",
            fontSize: coverUrl ? 54 : 76,
            fontWeight: 800,
            lineHeight: 0.98,
            letterSpacing: -2,
          }}
        >
          People have things to tell you.
        </div>

        <div style={{ position: "absolute", top: coverUrl ? 192 : 52, right: 64, display: "flex" }}>
          <Note bg="#ffffff" rotate="-5deg" width={300}>
            you still owe me that story
          </Note>
        </div>
        <div style={{ position: "absolute", top: coverUrl ? 302 : 178, right: 44, display: "flex" }}>
          <Note bg={MINT} rotate="4deg" width={330}>
            okay but who is your favourite?
          </Note>
        </div>
        {!coverUrl ? (
          <div style={{ position: "absolute", top: 292, right: 110, display: "flex" }}>
            <Note bg={PINK} rotate="-3deg" width={280}>
              proud of you. really.
            </Note>
          </div>
        ) : null}

        <div
          style={{
            position: "absolute",
            left: 36,
            right: 36,
            bottom: -46,
            height: 204,
            boxSizing: "border-box",
            display: "flex",
            alignItems: "center",
            gap: 28,
            padding: "28px 42px 72px",
            backgroundColor: POCKET,
            borderRadius: "28px 28px 0 0",
            border: "4px dashed rgba(255,255,255,0.65)",
            color: "#ffffff",
          }}
        >
          {avatarUrl ? (
            <img
              src={avatarUrl}
              width={112}
              height={112}
              style={{
                width: 112,
                height: 112,
                borderRadius: 999,
                objectFit: "cover",
                border: "5px solid #ffffff",
              }}
            />
          ) : (
            <div
              style={{
                width: 112,
                height: 112,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 999,
                backgroundColor: PAPER,
                color: POCKET,
                fontSize: 58,
                fontWeight: 800,
                border: "5px solid #ffffff",
              }}
            >
              {initial}
            </div>
          )}
          <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0 }}>
            <div
              style={{
                display: "flex",
                fontSize: 48,
                fontWeight: 800,
                lineHeight: 1,
                letterSpacing: -1,
              }}
            >
              {name}
            </div>
            <div style={{ display: "flex", marginTop: 8, fontSize: 28, opacity: 0.92 }}>
              {wall?.username ? `${handle} · myfragment.link/${wall.username}` : "myfragment.link"}
            </div>
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "20px 34px",
              borderRadius: 999,
              backgroundColor: PAPER,
              color: INK,
              fontSize: 32,
              fontWeight: 800,
              whiteSpace: "nowrap",
            }}
          >
            Leave a fragment
          </div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: fonts.length ? fonts : undefined,
      headers: {
        "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
      },
    },
  );
}

export function safeOgImageUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  if (value === "preset:cat") return `${SITE_URL}/covers/cat.jpg`;
  if (value.startsWith("preset:")) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return null;
    const allowed =
      url.hostname === "www.myfragment.link" ||
      url.hostname === "myfragment.link" ||
      url.hostname.endsWith(".supabase.co");
    return allowed ? url.toString() : null;
  } catch {
    return null;
  }
}
