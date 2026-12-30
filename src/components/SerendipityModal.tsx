import { useCallback, useEffect, useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { fetchRandomEntry, colorStyle, type Entry } from "@/lib/entries";
import { RefreshCw, Sparkles, X } from "lucide-react";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profileId: string;
}

// Surprise me draws from fragments only. Answered questions
// live in Q&A and never surface here. fetchRandomEntry reads
// the public view, so sealed, private and pending fragments
// stay out of the pool too.
//
// Opening the dialog is the whole interaction: it fetches at
// once and lands on a fragment, with no intro screen and no
// second tap needed to get there.
export function SerendipityModal({ open, onOpenChange, profileId }: Props) {
  const [item, setItem] = useState<Entry | null>(null);
  const [loading, setLoading] = useState(false);
  const [empty, setEmpty] = useState(false);
  const [failed, setFailed] = useState(false);
  // Each fetch takes a ticket so a slow answer from an earlier
  // open (or an earlier Another one) cannot land on top of a
  // newer one, or after the dialog has closed.
  const ticket = useRef(0);

  const getRandom = useCallback(async () => {
    const mine = ++ticket.current;
    setLoading(true);
    setEmpty(false);
    setFailed(false);
    try {
      const entry = await fetchRandomEntry(profileId);
      if (ticket.current !== mine) return;
      if (entry) {
        setItem(entry);
      } else {
        setItem(null);
        setEmpty(true);
      }
    } catch {
      if (ticket.current !== mine) return;
      setItem(null);
      setFailed(true);
    } finally {
      if (ticket.current === mine) setLoading(false);
    }
  }, [profileId]);

  // Fetch the moment it opens, so the tap that opened it is
  // the only tap between the visitor and a fragment.
  useEffect(() => {
    if (open) void getRandom();
  }, [open, getRandom]);

  function handleOpenChange(newOpen: boolean) {
    onOpenChange(newOpen);
    if (!newOpen) {
      ticket.current++;
      setItem(null);
      setLoading(false);
      setEmpty(false);
      setFailed(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[85dvh] w-[calc(100vw-2.5rem)] max-w-lg overflow-visible border-none bg-transparent p-0 shadow-none [&>button]:hidden">
        <DialogTitle className="sr-only">Surprise me</DialogTitle>
        <DialogDescription className="sr-only">
          A random fragment from this wall
        </DialogDescription>
        <div className="relative">
          <button
            onClick={() => handleOpenChange(false)}
            aria-label="Close Surprise me"
            className="absolute right-3 top-3 z-20 inline-flex h-11 w-11 items-center justify-center rounded-full border border-primary/30 bg-card text-foreground shadow-md transition hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <X className="h-5 w-5" />
            <span className="sr-only">Close</span>
          </button>

          <div className="absolute inset-0 -z-10 overflow-hidden rounded-3xl">
            <div className="absolute inset-0 bg-gradient-to-br from-primary/20 via-accent/15 to-secondary/20 blur-3xl" />
          </div>

          <div
            className="glass max-h-[85dvh] overflow-y-auto custom-scrollbar rounded-3xl border border-primary/25 p-5 shadow-2xl sm:p-8"
            style={{
              background:
                "linear-gradient(150deg, color-mix(in oklch, var(--primary) 26%, var(--card)), var(--card) 55%, color-mix(in oklch, var(--accent) 24%, var(--card)))",
            }}
          >
            <div className="mb-5 text-center">
              <div className="mx-auto mb-3 inline-flex h-12 w-12 items-center justify-center rounded-full bg-primary/20 sm:h-16 sm:w-16">
                <Sparkles className="h-6 w-6 text-primary sm:h-8 sm:w-8" aria-hidden />
              </div>
              <div className="serendipity-title font-serif text-gradient">Surprise me</div>
              <p className="mt-1 text-base text-foreground/70">
                A random fragment from the archive
              </p>
            </div>
            {item ? (
              <div className="animate-unfold">
                <div
                  className="max-h-[52dvh] overflow-y-auto custom-scrollbar rounded-[var(--card-radius)] p-5 shadow-lg ring-1 ring-black/5 sm:p-6"
                  style={colorStyle(item.color)}
                >
                  <p className="serendipity-body whitespace-pre-wrap break-words">{item.message}</p>
                  <p className="mt-4 text-sm italic opacity-70">
                    — {item.name?.trim() || "Anonymous"}
                  </p>
                </div>

                <div className="mt-6 flex justify-center">
                  <Button
                    onClick={() => void getRandom()}
                    disabled={loading}
                    variant="outline"
                    className="min-h-11 rounded-full border-primary/30 bg-primary/5 hover:bg-primary/10"
                  >
                    <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                    {loading ? "Finding one…" : "Another one"}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="py-10 text-center" aria-live="polite">
                {loading ? (
                  <p className="inline-flex items-center gap-2 text-base text-muted-foreground">
                    <RefreshCw className="h-4 w-4 animate-spin" aria-hidden />
                    Finding a fragment…
                  </p>
                ) : (
                  <>
                    <p className="mb-6 text-base text-muted-foreground">
                      {empty
                        ? "No fragments here yet."
                        : failed
                          ? "That did not load. Try again."
                          : ""}
                    </p>
                    {!empty && (
                      <Button
                        onClick={() => void getRandom()}
                        className="min-h-11 rounded-full px-8"
                      >
                        Try again
                      </Button>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
