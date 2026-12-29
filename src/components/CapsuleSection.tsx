import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Hourglass, Lock, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  contributeToCapsule,
  deleteCapsule,
  fetchCapsuleContributions,
  type Capsule,
  type CapsuleContribution,
} from "@/lib/capsules";
import { getVisitorId } from "@/lib/visitor";
import { notifyWallOwner } from "@/lib/notify";
import { ConfirmDialog } from "@/components/ConfirmDialog";

// Time capsules on a wall. While one is sealed, visitors see a
// locked card and a small form to add their own message to it —
// nobody reads a contribution early, not even the owner. On the day
// it opens itself and the messages show.
export function CapsuleSection({
  capsules,
  profileId,
  wallOpen,
  myUsername,
  isOwner = false,
  onDeleted,
}: {
  capsules: Capsule[];
  profileId: string;
  wallOpen: boolean;
  myUsername: string | null;
  /** The wall's owner, who may delete a capsule they made by
      mistake. Visitors never see the button, and the database
      only lets the owner delete either way. */
  isOwner?: boolean;
  onDeleted?: () => void;
}) {
  const [contributions, setContributions] = useState<Record<string, CapsuleContribution[]>>({});
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [openForm, setOpenForm] = useState<string | null>(null);
  const [capsuleToDelete, setCapsuleToDelete] = useState<Capsule | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let live = true;
    Promise.all(
      capsules.map(async (c) => [c.id, await fetchCapsuleContributions(c.id)] as const),
    )
      .then((pairs) => {
        if (!live) return;
        const next: Record<string, CapsuleContribution[]> = {};
        for (const [id, rows] of pairs) next[id] = rows;
        setContributions(next);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [capsules]);

  if (capsules.length === 0) return null;

  const now = new Date();

  async function contribute(capsuleId: string) {
    setSending(true);
    try {
      const contributionId = await contributeToCapsule({
        capsule_id: capsuleId,
        name: name.trim() || null,
        message,
        sender_username: myUsername,
        sender_visitor_id: getVisitorId(),
      });
      notifyWallOwner("capsule", contributionId);
      toast.success("Sealed into the capsule");
      setMessage("");
      setOpenForm(null);
      const rows = await fetchCapsuleContributions(capsuleId);
      setContributions((prev) => ({ ...prev, [capsuleId]: rows }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not add that");
    } finally {
      setSending(false);
    }
  }

  // A capsule has no hidden state to sit in, so there is no
  // undo to offer: the confirm dialog says so plainly, and the
  // delete takes the contributions sealed inside with it.
  async function removeCapsule() {
    if (!capsuleToDelete) return;
    setDeleting(true);
    try {
      await deleteCapsule(capsuleToDelete.id);
      toast.success("Capsule deleted");
      setCapsuleToDelete(null);
      onDeleted?.();
    } catch {
      toast.error("Could not delete that capsule. Nothing was changed.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="mb-20">
      <h2 className="mb-6 text-center font-serif text-3xl text-gradient">Time capsules</h2>
      <div className="columns-1 gap-5 sm:columns-2">
        {capsules.map((capsule) => {
          const opens = new Date(capsule.reveal_date);
          const sealed = opens > now;
          const rows = contributions[capsule.id] ?? [];
          return (
            <div
              key={capsule.id}
              className="frag-card glass mb-5 break-inside-avoid rounded-[var(--card-radius)] p-6 sm:p-7"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  {sealed ? (
                    <Lock className="mb-3 h-5 w-5 text-primary" aria-hidden />
                  ) : (
                    <Hourglass className="mb-3 h-5 w-5 text-primary" aria-hidden />
                  )}
                  <p className="font-serif text-2xl leading-snug">{capsule.title}</p>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {sealed
                      ? `Opens ${opens.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })} · ${rows.length} sealed inside`
                      : `Opened ${opens.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })}`}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2">
                  {sealed && wallOpen && (
                    <button
                      type="button"
                      onClick={() => setOpenForm(openForm === capsule.id ? null : capsule.id)}
                      className="min-h-11 rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      Contribute
                    </button>
                  )}
                  {isOwner && (
                    <button
                      type="button"
                      onClick={() => setCapsuleToDelete(capsule)}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-background/55 px-4 text-xs font-medium text-destructive backdrop-blur transition hover:bg-background/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete capsule
                    </button>
                  )}
                </div>
              </div>

              {sealed && openForm === capsule.id && (
                <div className="mt-5 space-y-3">
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name (optional)"
                    maxLength={60}
                    className="bg-background/70"
                  />
                  <Textarea
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Something for the day this opens…"
                    rows={3}
                    maxLength={3000}
                    className="bg-background/70"
                  />
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Leave the name blank to stay anonymous when it
                    opens. Fragments still records your account or
                    browser privately, for safety, so abuse can be
                    traced.
                  </p>
                  <Button
                    onClick={() => contribute(capsule.id)}
                    disabled={sending || !message.trim()}
                    className="w-full rounded-full"
                  >
                    {sending ? "Sealing…" : "Seal it in"}
                  </Button>
                </div>
              )}

              {!sealed && (
                <div className="mt-5 space-y-4">
                  {rows.length === 0 ? (
                    <p className="text-sm italic text-muted-foreground">
                      It opened, and nothing was sealed inside.
                    </p>
                  ) : (
                    rows.map((row) => (
                      <div key={row.id} className="border-t border-border/60 pt-4 first:border-t-0 first:pt-0">
                        <p className="whitespace-pre-wrap text-[15px] leading-relaxed">
                          {row.message ?? "Sealed."}
                        </p>
                        <p className="mt-2 text-xs text-muted-foreground">
                          — {row.name?.trim() ? row.name : "Anonymous"}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <ConfirmDialog
        open={!!capsuleToDelete}
        onOpenChange={(open) => {
          if (!open) setCapsuleToDelete(null);
        }}
        title="Delete this capsule?"
        description={
          capsuleToDelete
            ? `"${capsuleToDelete.title}" and everything sealed inside it will be deleted for good. A capsule has no undo, so this cannot be brought back.`
            : ""
        }
        confirmLabel="Delete capsule"
        busy={deleting}
        onConfirm={() => void removeCapsule()}
      />
    </div>
  );
}
