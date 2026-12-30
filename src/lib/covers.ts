import type { CSSProperties } from "react";

// Timeline covers are not uploads: no per-user storage, no
// egress, and every cover looks deliberate. Two choices, by
// Angelic's ruling: the cat picture shared from the repo, or
// the owner's own words on a preset colour below. The choice
// rides in the existing timeline_banner_url column as
// "preset:<name>", so no migration. A real uploaded URL from
// before this change still renders as a picture.
export const COVER_PRESETS = [
  {
    name: "cat",
    label: "Cat",
    background: "url(/covers/cat.jpg) center 42% / cover no-repeat",
    text: null,
  },
] as const;

export type CoverPresetName = (typeof COVER_PRESETS)[number]["name"];

export function coverPresetFromValue(
  value: string | null | undefined,
): (typeof COVER_PRESETS)[number] | null {
  if (!value?.startsWith("preset:")) return null;
  const name = value.slice("preset:".length);
  return COVER_PRESETS.find((c) => c.name === name) ?? null;
}

export function coverStyle(name: CoverPresetName): CSSProperties {
  const preset = COVER_PRESETS.find((c) => c.name === name);
  return { background: preset?.background };
}

// A text cover is the owner's own words on a preset colour:
// still no upload, still no storage. It rides in the same
// column as "preset:text:<swatch>:<words>", words base64url
// of their UTF-8 bytes so any script or emoji survives and
// the value stays short. The column caps at 500 characters
// (migration 014); 60 characters of even four-byte emoji
// encode to about 320, comfortably inside.
export const TEXT_COVER_MAX = 60;

export const TEXT_COVER_SWATCHES = [
  {
    name: "dark",
    label: "Dark",
    background: "linear-gradient(135deg, #0c0c12 0%, #171724 60%, #1e1e2e 100%)",
    color: "#f3eefc",
  },
  {
    name: "pink",
    label: "Pink",
    background: "linear-gradient(135deg, #fde7ef 0%, #f9c6da 55%, #f2a7c3 100%)",
    color: "#7a2447",
  },
  {
    name: "cream",
    label: "Cream",
    background: "linear-gradient(135deg, #fdf6ec 0%, #f7ead2 60%, #efdcba 100%)",
    color: "#6b4a26",
  },
  {
    name: "mint",
    label: "Mint",
    background: "linear-gradient(135deg, #dff3e4 0%, #a9dcc0 55%, #6fb894 100%)",
    color: "#1e4d33",
  },
  {
    name: "sunset",
    label: "Sunset",
    background:
      "radial-gradient(circle at 72% 85%, #ffe9b8 0 11%, rgb(255 233 184 / 0) 12%), linear-gradient(180deg, #7b5ea7 0%, #c65d8f 45%, #f28c6b 100%)",
    color: "#fff7ea",
  },
  {
    name: "plum",
    label: "Plum",
    background: "linear-gradient(135deg, #241631 0%, #3a2440 55%, #55294f 100%)",
    color: "#f7c8d8",
  },
] as const;

export type TextCoverSwatchName = (typeof TEXT_COVER_SWATCHES)[number]["name"];

export interface TextCover {
  swatch: (typeof TEXT_COVER_SWATCHES)[number];
  text: string;
}

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): string | null {
  try {
    const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

export function encodeTextCover(swatch: TextCoverSwatchName, text: string): string {
  return `preset:text:${swatch}:${toBase64Url(text.trim().slice(0, TEXT_COVER_MAX))}`;
}

export function textCoverFromValue(
  value: string | null | undefined,
): TextCover | null {
  if (!value?.startsWith("preset:text:")) return null;
  const rest = value.slice("preset:text:".length);
  const split = rest.indexOf(":");
  if (split < 0) return null;
  const swatch = TEXT_COVER_SWATCHES.find((s) => s.name === rest.slice(0, split));
  if (!swatch) return null;
  const text = fromBase64Url(rest.slice(split + 1))?.trim().slice(0, TEXT_COVER_MAX);
  if (!text) return null;
  return { swatch, text };
}
