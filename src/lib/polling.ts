// Shared wall polling: 60 seconds, and only while the tab is
// actually being looked at. A background tab left open all day
// used to refetch the whole wall every 30 seconds forever;
// on the free tier that idle traffic is the bill. Returning
// to the tab refetches once immediately, so nothing feels stale.
export function pollWhileVisible(onChange: () => void): () => void {
  const tick = () => {
    if (typeof document === "undefined" || document.visibilityState === "visible") {
      onChange();
    }
  };
  const timer = setInterval(tick, 60_000);
  const onVisible = () => {
    if (document.visibilityState === "visible") onChange();
  };
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", onVisible);
  };
}
