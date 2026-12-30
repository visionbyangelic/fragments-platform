// Owner emails are a once-a-day digest now (see
// /api/cron/daily-digest), not one email per fragment. This stays as
// a no-op so every call site keeps working unchanged and nobody
// ever gets both a per-event email and the digest.
export type NotifyKind = "fragment" | "question" | "capsule" | "poll" | "quiz";

export function notifyWallOwner(_kind: NotifyKind, _id: string): void {
  /* the daily digest covers it */
}
