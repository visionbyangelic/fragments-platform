// Recovery for the "This page didn't load" screen.
//
// Why it kept appearing: Fragments deploys often. A tab opened
// before a deploy holds HTML that names hashed JS chunks from
// that deploy. The next deploy deletes those chunks, so the
// first tap that needs a new chunk fails with "Failed to fetch
// dynamically imported module". A soft re-render cannot fix
// that: the broken module graph is still in memory. Only a
// full reload, which fetches fresh HTML naming fresh chunks,
// walks past it. The same holds for a hydration mismatch
// after a deploy changed the markup under a cached page.
//
// So recovery is staged, per path, inside a short window:
//   stage 1  soft retry (router invalidate + boundary reset)
//   stage 2  one hard reload for fresh assets, same URL
//   stage 3  the plain error page, only for a true failure
// The stage lives in sessionStorage, so a real crash loop
// climbs the stages and stops instead of spinning. Outside
// the window the ladder resets, so a failure tomorrow gets
// the same quiet recovery as one today.

const KEY = "fragments-error-recovery";
const WINDOW_MS = 60_000;

type RecoveryState = { path: string; stage: number; at: number };

export function isStaleChunkError(error: unknown): boolean {
  const message =
    error instanceof Error ? `${error.name} ${error.message}` : String(error ?? "");
  return /chunkloaderror|loading chunk|failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed|unable to preload css/i.test(
    message,
  );
}

function readState(): RecoveryState | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RecoveryState;
    if (typeof parsed?.stage !== "number" || typeof parsed?.at !== "number") return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeState(state: RecoveryState) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage unavailable: caller falls back to the error page */
  }
}

export type RecoveryAction = "soft-retry" | "hard-reload" | "show-error";

// Decide the next step for a failure on the current path and
// record it. A stale-chunk error skips the soft retry: the
// module it needs no longer exists on the server, so only
// fresh assets can help.
export function nextRecovery(error: unknown): RecoveryAction {
  const path = window.location.pathname;
  const now = Date.now();
  const prior = readState();
  const inWindow = prior && prior.path === path && now - prior.at < WINDOW_MS;
  const stage = inWindow ? prior.stage : 0;

  if (isStaleChunkError(error)) {
    if (stage >= 2) return "show-error";
    writeState({ path, stage: 2, at: now });
    return "hard-reload";
  }
  if (stage === 0) {
    writeState({ path, stage: 1, at: now });
    return "soft-retry";
  }
  if (stage === 1) {
    writeState({ path, stage: 2, at: now });
    return "hard-reload";
  }
  return "show-error";
}

// A page that rendered fine clears the ladder, so the next
// unrelated failure months of taps later starts quietly again.
export function clearRecovery() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* nothing to clear */
  }
}

// Full reload of the exact same URL (path, query and hash all
// preserved), which fetches fresh HTML and fresh chunks.
export function reloadFresh() {
  window.location.reload();
}

export function reportPageError(error: unknown, where: string) {
  const detail =
    error instanceof Error
      ? { name: error.name, message: error.message, stack: error.stack }
      : { message: String(error ?? "unknown error") };
  console.error("[fragments] page error", {
    where,
    path: window.location.pathname,
    staleChunk: isStaleChunkError(error),
    ...detail,
  });
}
