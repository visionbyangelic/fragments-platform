import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

// One plain confirm for destructive owner actions, so a mis-tap
// can never destroy a kept memory on its own. Theme-neutral on
// purpose: it wears the wall's own background, ink and border
// variables, which every theme already defines, and no finish
// CSS has to know it exists. Both buttons are full 44px tap
// targets. The copy is the caller's, written plainly: what goes,
// whether it can come back, and for how long.
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel = "Keep it",
  confirmTone = "destructive",
  busy = false,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  confirmTone?: "destructive" | "primary";
  busy?: boolean;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="w-[calc(100%-2rem)] max-w-[calc(100%-2rem)] rounded-3xl border-border bg-background text-foreground shadow-xl sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle className="font-serif text-2xl">{title}</AlertDialogTitle>
          <AlertDialogDescription className="leading-relaxed text-muted-foreground">
            {description}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="gap-2 sm:gap-2">
          <AlertDialogCancel
            disabled={busy}
            className="mt-0 min-h-11 rounded-full border-border bg-card/60 px-5"
          >
            {cancelLabel}
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={busy}
            onClick={(e) => {
              // The caller closes the dialog itself once the
              // delete has actually started, so a failure leaves
              // the words on screen instead of vanishing silently.
              e.preventDefault();
              onConfirm();
            }}
            className={
              confirmTone === "primary"
                ? "min-h-11 rounded-full bg-primary px-5 text-primary-foreground hover:bg-primary/90"
                : "min-h-11 rounded-full bg-destructive px-5 text-destructive-foreground hover:bg-destructive/90"
            }
          >
            {busy ? "Please wait…" : confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
