// Database guards raise short coded messages (rate_limited,
// row_cap) so the app can answer in plain words instead of
// showing a raw database error. Anything else passes through
// unchanged for the caller to handle.

export function friendlyWriteError(error: unknown): Error {
  const message =
    error instanceof Error
      ? error.message
      : typeof (error as { message?: unknown })?.message === "string"
        ? String((error as { message: string }).message)
        : "";
  if (message.includes("rate_limited")) {
    return new Error("Too many tries from here. Wait a bit and try again.");
  }
  if (message.includes("row_cap")) {
    return new Error(
      "This wall has reached its limit for this. Delete an old one first.",
    );
  }
  return error instanceof Error ? error : new Error(message || "Something went wrong");
}
