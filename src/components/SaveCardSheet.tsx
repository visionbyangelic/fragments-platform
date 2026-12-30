import { useEffect, useState, type ReactNode } from "react";
import { Check, ChevronDown, Download, Share2, X } from "lucide-react";
import { toast } from "sonner";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { CARD_STYLES, shareCardThemes, type CardStyle } from "@/lib/share-card";
import { CUSTOM_THEME_NAME } from "@/lib/themes";
import type { CustomTheme } from "@/lib/custom-theme";

export type SaveCardAction = "save" | "share";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  wallTheme: string;
  customTheme?: CustomTheme | null;
  previewAlt: string;
  /** Draw the card preview in the picked colour and style. */
  renderPreview: (theme: string, style: CardStyle) => Promise<string>;
  /** Save opens the iPhone share sheet for Photos, downloads
      elsewhere; Share opens the share sheet where available. */
  onAction: (
    theme: string,
    action: SaveCardAction,
    style: CardStyle,
  ) => Promise<"shared" | "downloaded" | "cancelled">;
  /** Small extra row above the buttons, e.g. copy fragment link. */
  extra?: ReactNode;
}

// One compact centred modal for every save-a-card flow
// (fragment, Q&A, quiz score). The yellow pocket is the
// default; Simple Black, Alien and UFO get the black studio
// version. Style is a dropdown, colour swipes sideways, and
// the wall stays visible around the edges.
export function SaveCardSheet({
  open,
  onOpenChange,
  wallTheme,
  customTheme,
  previewAlt,
  renderPreview,
  onAction,
  extra,
}: Props) {
  const [theme, setTheme] = useState(wallTheme);
  const [style, setStyle] = useState<CardStyle>("classic");
  const [previews, setPreviews] = useState<Partial<Record<CardStyle, string>>>({});
  const [rendering, setRendering] = useState(false);
  const [busy, setBusy] = useState<SaveCardAction | null>(null);

  useEffect(() => {
    if (open) {
      setTheme(wallTheme);
      setStyle("classic");
    }
  }, [open, wallTheme]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setRendering(true);
    setPreviews({});
    Promise.allSettled(
      CARD_STYLES.map(async ({ name }) => [name, await renderPreview(theme, name)] as const),
    )
      .then((results) => {
        if (cancelled) return;
        const next: Partial<Record<CardStyle, string>> = {};
        for (const result of results) {
          if (result.status === "fulfilled") next[result.value[0]] = result.value[1];
        }
        setPreviews(next);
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

  const preview = previews[style] ?? null;

  async function act(action: SaveCardAction) {
    setBusy(action);
    try {
      const how = await onAction(theme, action, style);
      if (how === "cancelled") return;
      if (how === "downloaded") toast.success("Card downloaded. Post it anywhere");
      onOpenChange(false);
    } catch {
      toast.error("Could not make the card");
    } finally {
      setBusy(null);
    }
  }

  // Colour is the quiet choice under style: the wall's own
  // colour first, then a short row of palettes that actually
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
            <div>
              <p className="save-card-eyebrow">Fragments card</p>
              <DialogPrimitive.Title className="save-card-title">
                Save your card
              </DialogPrimitive.Title>
              <p className="save-card-sub">Pick a style and colour.</p>
            </div>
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
              <label htmlFor="save-card-style" className="save-card-label">
                Style
              </label>
              <span className="save-card-hint">{CARD_STYLES.length} looks</span>
            </div>
            <div className="save-card-select-wrap">
              <select
                id="save-card-style"
                value={style}
                onChange={(event) => setStyle(event.target.value as CardStyle)}
                aria-label="Card style"
                className="save-card-select"
              >
                {CARD_STYLES.map((item) => (
                  <option key={item.name} value={item.name}>
                    {item.label} · {item.blurb}
                  </option>
                ))}
              </select>
              <ChevronDown aria-hidden className="save-card-chevron" />
            </div>

            <div className="save-card-label-row" style={{ marginTop: 14 }}>
              <p className="save-card-label">Colour</p>
              {extra ? <div className="save-card-extra">{extra}</div> : <span className="save-card-hint">Swipe →</span>}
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
                    onClick={() => setTheme(chip.name)}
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
              onClick={() => void act("save")}
              className="save-card-action save-card-action-save"
            >
              <Download className="h-4 w-4" aria-hidden />
              {busy === "save" ? "Saving…" : "Save image"}
            </button>
            <button
              type="button"
              disabled={busy !== null || rendering || !preview}
              onClick={() => void act("share")}
              className="save-card-action save-card-action-share"
            >
              <Share2 className="h-4 w-4" aria-hidden />
              {busy === "share" ? "Sharing…" : "Share"}
            </button>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
