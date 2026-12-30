import { useEffect, useState } from "react";
import { Check, Download, Link2, X } from "lucide-react";
import { toast } from "sonner";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { shareCardThemes, type CardStyle } from "@/lib/share-card";
import { CUSTOM_THEME_NAME } from "@/lib/themes";
import type { CustomTheme } from "@/lib/custom-theme";

export type SaveCardAction = "save";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  wallTheme: string;
  customTheme?: CustomTheme | null;
  previewAlt: string;
  /** Draw the card preview in the picked colour and style. */
  renderPreview: (theme: string, style: CardStyle) => Promise<string>;
  /** Save opens the iPhone share sheet for Photos and
      downloads elsewhere. */
  onAction: (
    theme: string,
    action: SaveCardAction,
    style: CardStyle,
  ) => Promise<"shared" | "downloaded" | "cancelled">;
  /** Public link people can post. Its page thumbnail is the
      wall share card, so the post looks alive before tapping. */
  linkUrl: string;
  linkTitle: string;
  linkText: string;
}

// One compact centred modal for every share flow (fragment,
// Q&A, quiz score). No style menu: the card always uses the
// classic look, starts in the wall's own theme colour, and
// only asks for a colour swipe plus Save image or Share link.
// The yellow pocket is the default; Simple Black, Alien and
// UFO get the black studio version.
export function SaveCardSheet({
  open,
  onOpenChange,
  wallTheme,
  customTheme,
  previewAlt,
  renderPreview,
  onAction,
  linkUrl,
  linkTitle,
  linkText,
}: Props) {
  // Null means no colour has been picked in this visit, so
  // the card automatically wears the wall's current theme.
  // Closing clears the pick, ready for the next wall or visit.
  const [pickedTheme, setPickedTheme] = useState<string | null>(null);
  const theme = pickedTheme ?? wallTheme;
  const style: CardStyle = "classic";
  const [preview, setPreview] = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);
  const [busy, setBusy] = useState<"link" | "save" | null>(null);

  useEffect(() => {
    if (!open) setPickedTheme(null);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setRendering(true);
    setPreview(null);
    renderPreview(theme, style)
      .then((next) => {
        if (!cancelled) setPreview(next);
      })
      .catch(() => {
        if (!cancelled) setPreview(null);
      })
      .finally(() => {
        if (!cancelled) setRendering(false);
      });
    return () => {
      cancelled = true;
    };
    // renderPreview is rebuilt each render by callers; theme
    // and open are the real triggers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, theme]);

  async function copyLinkFallback() {
    try {
      await navigator.clipboard.writeText(linkUrl);
      toast.success("Link copied");
      onOpenChange(false);
    } catch {
      toast.error("Sharing is not available here");
    }
  }

  async function shareLink() {
    if (!navigator.share) {
      await copyLinkFallback();
      return;
    }
    setBusy("link");
    try {
      await navigator.share({ title: linkTitle, text: linkText, url: linkUrl });
      onOpenChange(false);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      await copyLinkFallback();
    } finally {
      setBusy(null);
    }
  }

  async function saveImage() {
    setBusy("save");
    try {
      const how = await onAction(theme, "save", style);
      if (how === "cancelled") return;
      if (how === "downloaded") toast.success("Card downloaded. Post it anywhere");
      onOpenChange(false);
    } catch {
      toast.error("Could not make the card");
    } finally {
      setBusy(null);
    }
  }

  // Colour is the only choice: the wall's own colour first
  // and selected by default, then a short row of palettes that actually
  // look different from each other, not thirty near-identical
  // pinks. The full theme catalogue stays in the gate picker.
  const seenPalettes = new Set<string>();
  const colourThemes = shareCardThemes(wallTheme)
    .sort((a, b) => Number(b.name === wallTheme) - Number(a.name === wallTheme))
    .filter((t) => {
      const signature = `${t.card.bg[1]}|${t.card.accent}|${t.card.ink}`;
      if (seenPalettes.has(signature)) return false;
      seenPalettes.add(signature);
      return true;
    })
    .slice(0, 12);
  const chips: { name: string; label: string; swatch: string }[] = [
    ...(wallTheme === CUSTOM_THEME_NAME && customTheme
      ? [
          {
            name: CUSTOM_THEME_NAME,
            label: "Your colours",
            swatch: `linear-gradient(135deg, ${customTheme.bg}, ${customTheme.accent})`,
          },
        ]
      : []),
    ...colourThemes.map((t) => ({
      name: t.name,
      label: t.label,
      swatch: `linear-gradient(135deg, ${t.card.bg[0]}, ${t.card.accent}, ${t.card.bg[2]})`,
    })),
  ];

  const variant = ["simplicity", "alien", "ufo"].includes(wallTheme)
    ? "studio"
    : "pocket";

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="save-card-overlay" />
        <DialogPrimitive.Content
          className="save-card-modal"
          data-variant={variant}
          aria-describedby={undefined}
        >
          <div className="save-card-top">
            <DialogPrimitive.Title className="save-card-title">
              Share
            </DialogPrimitive.Title>
            <DialogPrimitive.Close asChild>
              <button type="button" aria-label="Close" className="save-card-close">
                <X className="h-5 w-5" aria-hidden />
              </button>
            </DialogPrimitive.Close>
          </div>

          <div className="save-card-preview">
            {preview ? (
              <img src={preview} alt={previewAlt} />
            ) : (
              <div className="save-card-preview-empty">
                {rendering ? "Drawing your card…" : "Preview unavailable"}
              </div>
            )}
          </div>

          <div className="save-card-controls">
            <div className="save-card-label-row">
              <p className="save-card-label">Colour</p>
              <span className="save-card-hint">Swipe →</span>
            </div>
            <div
              className="save-card-colours"
              role="radiogroup"
              aria-label="Card colour"
            >
              {chips.map((chip) => {
                const selected = theme === chip.name;
                return (
                  <button
                    key={chip.name}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={`${chip.label} colour`}
                    onClick={() => setPickedTheme(chip.name)}
                    className="save-card-chip"
                  >
                    <span
                      aria-hidden
                      className="save-card-swatch"
                      style={{ background: chip.swatch }}
                    />
                    {chip.label}
                    {selected && <Check className="h-3.5 w-3.5" aria-hidden />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="save-card-actions">
            <button
              type="button"
              disabled={busy !== null || rendering || !preview}
              onClick={() => void saveImage()}
              className="save-card-action save-card-action-save"
            >
              <Download className="h-4 w-4" aria-hidden />
              {busy === "save" ? "Saving…" : "Save image"}
            </button>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void shareLink()}
              className="save-card-action save-card-action-share"
            >
              <Link2 className="h-4 w-4" aria-hidden />
              {busy === "link" ? "Opening…" : "Share link"}
            </button>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
