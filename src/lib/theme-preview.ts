// Theme preview v2 (31 Dec 2026): the Manage wall picker and
// the owner's real wall talk by message, so swiping on the
// wall swaps the theme in place. The wall frame stays, because
// it carries the signed-in owner, real fragments and visitor
// view exactly as visitors get them, but it never reloads
// between themes. Scroll position and wall data stay put.
//
// Messages only count from the same origin, and the picker
// also checks the message came from its own preview frame.

export const THEME_PREVIEW_SOURCE = "fragments-theme-preview";

export type ThemePreviewAs = "visitor" | "owner";

export type ThemePreviewMessage =
  | {
      source: typeof THEME_PREVIEW_SOURCE;
      type: "set";
      theme: string;
      previewAs: ThemePreviewAs;
    }
  | { source: typeof THEME_PREVIEW_SOURCE; type: "ready" }
  | {
      source: typeof THEME_PREVIEW_SOURCE;
      type: "applied";
      theme: string;
      previewAs: ThemePreviewAs;
    }
  | { source: typeof THEME_PREVIEW_SOURCE; type: "step"; dir: 1 | -1 }
  | { source: typeof THEME_PREVIEW_SOURCE; type: "drag"; dx: number };

export function isThemePreviewMessage(
  data: unknown,
): data is ThemePreviewMessage {
  if (!data || typeof data !== "object") return false;
  const msg = data as Record<string, unknown>;
  if (msg.source !== THEME_PREVIEW_SOURCE) return false;
  switch (msg.type) {
    case "ready":
      return true;
    case "set":
    case "applied":
      return (
        typeof msg.theme === "string" &&
        (msg.previewAs === "visitor" || msg.previewAs === "owner")
      );
    case "step":
      return msg.dir === 1 || msg.dir === -1;
    case "drag":
      return typeof msg.dx === "number" && Number.isFinite(msg.dx);
    default:
      return false;
  }
}

export function postThemePreviewMessage(
  target: Window | null | undefined,
  message: ThemePreviewMessage,
) {
  target?.postMessage(message, window.location.origin);
}
