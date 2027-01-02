import { useState } from "react";
import { Lock, MailOpen } from "lucide-react";
import type { Entry } from "@/lib/entries";

// The moment a sealed fragment comes due, it used to vanish as a
// placeholder and join the wall by its original date, buried.
// This card sits at the top for the owner only, with one obvious
// Open button. Visitors never see it: a public sealed fragment
// joins their wall on its day exactly as before, and an
// only-for-you one stays hidden until the owner unhides it.
export function SealedReadyCard({
  entry,
  onOpen,
}: {
  entry: Entry;
  onOpen: (entry: Entry) => void;
}) {
  const [opened, setOpened] = useState(false);
  const sender = entry.name?.trim() ? entry.name.trim() : "Anonymous";
  const day = entry.reveal_date
    ? new Date(entry.reveal_date).toLocaleDateString(undefined, {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : "today";

  return (
    <section
      aria-label="Sealed message ready to open"
      className="frag-card glass mx-auto mb-6 w-full max-w-2xl rounded-[var(--card-radius,1.5rem)] p-5 text-left shadow-sm sm:p-6"
    >
      <p className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-primary-foreground">
        {opened ? (
          <MailOpen className="h-3.5 w-3.5" aria-hidden />
        ) : (
          <Lock className="h-3.5 w-3.5" aria-hidden />
        )}
        {opened ? "Opened" : "Ready to open"}
      </p>
      <h2 className="mt-3 font-serif text-2xl leading-tight">
        {opened ? "Your sealed message" : "Your sealed message is ready"}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        From {sender} · sealed until {day}
        {entry.is_private ? " · only for you" : ""}
        {!entry.is_visible && !entry.is_private ? " · hidden from your wall" : ""}
      </p>

      {opened ? (
        <>
          <p className="mt-4 whitespace-pre-wrap rounded-2xl bg-background/60 p-4 text-[16px] leading-relaxed">
            {entry.message}
          </p>
          <p className="mt-3 text-sm text-muted-foreground">
            {entry.is_private
              ? "This stays hidden from your wall until you unhide it in your inbox."
              : entry.is_visible
                ? "It is on your wall now too."
                : "It stays hidden from your wall until you show it."}
          </p>
        </>
      ) : (
        <button
          type="button"
          onClick={() => {
            setOpened(true);
            onOpen(entry);
          }}
          className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-primary px-6 text-[16px] font-bold text-primary-foreground transition hover:opacity-90 sm:w-auto"
        >
          <MailOpen className="h-5 w-5" aria-hidden />
          Open sealed message
        </button>
      )}
    </section>
  );
}
