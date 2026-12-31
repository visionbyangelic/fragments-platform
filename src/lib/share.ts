// Every public share link is built here, in one place, so a
// fragment can never accidentally become /<username>/fragment/<id>
// (a 404). Notes ride in the query string on the owner's wall:
// /<username>?fragment=<id> and /<username>?qa=<id>, which is
// also what lets the page thumbnail show the note itself.
export const SITE_URL = "https://www.myfragment.link";

export function wallShareUrl(username: string): string {
  return `${SITE_URL}/${encodeURIComponent(username)}`;
}

export function fragmentShareUrl(username: string, fragmentId: string): string {
  return `${wallShareUrl(username)}?fragment=${encodeURIComponent(fragmentId)}`;
}

export function qaShareUrl(username: string, questionId: string): string {
  return `${wallShareUrl(username)}?qa=${encodeURIComponent(questionId)}`;
}

export function quizShareUrl(username: string): string {
  return `${wallShareUrl(username)}#quiz`;
}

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
