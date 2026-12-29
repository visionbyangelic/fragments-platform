import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { fetchRandomEntry, type Entry } from "@/lib/entries";
import { fetchRandomQuestion, type Question } from "@/lib/questions";
import { Sparkles, MessageCircleQuestionMark as MessageCircleQuestion, RefreshCw, X } from "lucide-react";
import { toast } from "sonner";
import { colorStyle } from "@/lib/entries";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profileId: string;
  ownerName: string;
}

type SerendipityItem =
  | { type: "fragment"; data: Entry }
  | { type: "question"; data: Question };

export function SerendipityModal({ open, onOpenChange, profileId, ownerName }: Props) {
  const [item, setItem] = useState<SerendipityItem | null>(null);
  const [loading, setLoading] = useState(false);

  async function getRandom() {
    setLoading(true);
    try {
      const coin = Math.random();
      if (coin < 0.5) {
        const entry = await fetchRandomEntry(profileId);
        if (entry) {
          setItem({ type: "fragment", data: entry });
          return;
        }
      }
      const question = await fetchRandomQuestion(profileId);
      if (question) {
        setItem({ type: "question", data: question });
        return;
      }
      const entry = await fetchRandomEntry(profileId);
      if (entry) {
        setItem({ type: "fragment", data: entry });
        return;
      }
      toast.error("Nothing found in the archive yet");
    } catch (err) {
      toast.error("Could not find a random memory");
    } finally {
      setLoading(false);
    }
  }

  function handleOpenChange(newOpen: boolean) {
    onOpenChange(newOpen);
    if (!newOpen) {
      setItem(null);
    }
  }

  function handleSurprise() {
    getRandom();
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="w-[calc(100vw-2rem)] max-w-lg overflow-hidden border-none bg-transparent p-0 shadow-none [&>button]:hidden">
        <div className="relative">
          <button
            onClick={() => handleOpenChange(false)}
            className="absolute right-3 top-3 z-10 inline-flex min-h-11 min-w-11 items-center justify-center rounded-full bg-card/80 text-foreground/70 backdrop-blur transition hover:bg-card"
          >
            <X className="h-5 w-5" />
            <span className="sr-only">Close</span>
          </button>

          <div className="absolute inset-0 -z-10 overflow-hidden rounded-3xl">
            <div className="absolute inset-0 bg-gradient-to-br from-primary/20 via-accent/15 to-secondary/20 blur-3xl" />
          </div>

          <div className="glass max-h-[calc(85dvh-3rem)] overflow-y-auto custom-scrollbar rounded-3xl p-5 sm:p-8">
            <DialogHeader className="mb-5 text-center sm:text-center">
              <div className="mx-auto mb-3 inline-flex h-12 w-12 items-center justify-center rounded-full bg-primary/20 sm:h-16 sm:w-16">
                <Sparkles className="h-6 w-6 text-primary sm:h-8 sm:w-8" />
              </div>
              <DialogTitle className="serendipity-title font-serif text-gradient">Serendipity</DialogTitle>
              <DialogDescription className="text-base text-foreground/70">
                A random memory or conversation from the archive
              </DialogDescription>
            </DialogHeader>

            {item ? (
              <div className="mt-6 animate-unfold">
                {item.type === "fragment" ? (
                  <div
                    className={`p-5 sm:p-6 max-h-[42dvh] overflow-y-auto custom-scrollbar rounded-[var(--card-radius)]`}
                    style={colorStyle(item.data.color)}
                  >
                    <p className="serendipity-body whitespace-pre-wrap break-words">{item.data.message}</p>
                    <p className="mt-4 text-sm italic opacity-70">
                      — {item.data.name?.trim() || "Anonymous"}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4 max-h-[42dvh] overflow-y-auto custom-scrollbar pr-1">
                    <div className="glass rounded-3xl p-5">
                      <div className="mb-3 text-sm text-muted-foreground">
                        Asked by {item.data.is_anonymous ? "Anonymous soul" : item.data.name || "Someone"}
                      </div>
                      <p className="serendipity-body whitespace-pre-wrap break-words">{item.data.question}</p>
                    </div>
                    <div className="letter-note animate-letter rounded-2xl p-5">
                      <p className="serendipity-body whitespace-pre-wrap break-words">{item.data.answer}</p>
                      <p className="mt-4 text-sm opacity-70">— {ownerName}</p>
                    </div>
                  </div>
                )}

                <div className="mt-6 flex justify-center">
                  <Button
                    onClick={handleSurprise}
                    disabled={loading}
                    variant="outline"
                    className="min-h-11 rounded-full border-primary/30 bg-primary/5 hover:bg-primary/10"
                  >
                    <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                    {loading ? "Searching…" : "Another one"}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="mt-6 text-center">
                <p className="mb-6 text-base text-muted-foreground">
                  Let the archive surprise you with a random fragment or answered question.
                </p>
                <Button
                  onClick={handleSurprise}
                  disabled={loading}
                  size="lg"
                  className="rounded-full px-10"
                >
                  <Sparkles className="mr-2 h-5 w-5" />
                  {loading ? "Searching the archive…" : "Surprise me"}
                </Button>
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
