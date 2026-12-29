import { toast } from "sonner";

// Delete with a way back, for the things that have a hidden
// state to sit in while the owner changes their mind (fragments
// hide, questions unpublish). The confirm dialog has already
// been answered by the time this runs.
//
// How it works: hide the row first, so it is off the public wall
// straight away, then offer Undo in a toast. Undo restores the
// exact state it had. If the toast closes on its own, or the
// owner dismisses it, the row is deleted for good. If the page
// is closed or reloaded inside those few seconds, the row simply
// stays hidden in the owner's inbox, where it can be shown again
// or deleted properly: the safe side to fail on, never a public
// resurrection and never a silent loss.
//
// Things with no hidden state (time capsules) do not use this:
// they confirm, then delete, and the dialog says there is no
// undo. Giving capsules a hidden state would need a migration
// and a rule for their contributions, which is its own decision.

const UNDO_MS = 9000;

export async function undoableDelete({
  label,
  hide,
  restore,
  remove,
  onChanged,
}: {
  /** Toast words, e.g. "Fragment deleted". */
  label: string;
  /** Take it off the public wall now. */
  hide: () => Promise<void>;
  /** Put it back exactly as it was. */
  restore: () => Promise<void>;
  /** Delete the row for good. */
  remove: () => Promise<void>;
  /** Refresh whatever list it was on, after any outcome. */
  onChanged: () => void;
}): Promise<boolean> {
  try {
    await hide();
  } catch {
    toast.error("Could not delete that. Nothing was changed.");
    return false;
  }
  onChanged();

  let settled = false;

  async function undo() {
    if (settled) return;
    settled = true;
    try {
      await restore();
      toast.success("Back where it was");
    } catch {
      toast.error(
        "Could not bring it back automatically. It is hidden in your inbox, where you can show it again.",
      );
    } finally {
      onChanged();
    }
  }

  async function finalize() {
    if (settled) return;
    settled = true;
    try {
      await remove();
    } catch {
      // The row is still there, hidden. Put it back rather than
      // leaving the owner believing something is gone when it
      // is not.
      try {
        await restore();
      } catch {
        // Still hidden in the inbox either way; the words below
        // cover both.
      }
      toast.error(
        "That could not be deleted, so it has been put back. Try again in a moment.",
      );
    } finally {
      onChanged();
    }
  }

  toast(label, {
    duration: UNDO_MS,
    description: "Undo is here for a few seconds.",
    action: {
      label: "Undo",
      onClick: () => void undo(),
    },
    // Dismissing the toast, or letting it run out, is the owner
    // accepting the delete. Undo marks itself settled first, so
    // the dismiss that follows an Undo click cannot also delete.
    onDismiss: () => void finalize(),
    onAutoClose: () => void finalize(),
  });
  return true;
}
