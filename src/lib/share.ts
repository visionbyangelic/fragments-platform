// Sharing a wall link, the same way everywhere it is offered:
// the phone's own share sheet when the browser has one, and a
// plain copy when it does not. Returns which one happened so
// the caller can say the honest thing; a cancelled share sheet
// returns "cancelled" and needs no message at all.
export async function shareOrCopyLink(
  url: string,
  title: string,
): Promise<"shared" | "copied" | "cancelled"> {
  if (typeof navigator !== "undefined" && "share" in navigator) {
    try {
      await navigator.share({ title, url });
      return "shared";
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return "cancelled";
      }
      // A share sheet that failed for any other reason falls
      // through to copying, so the tap still does something.
    }
  }
  await navigator.clipboard.writeText(url);
  return "copied";
}

export function canNativeShare(): boolean {
  return typeof navigator !== "undefined" && "share" in navigator;
}
