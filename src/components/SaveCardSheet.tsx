import { useEffect, useState, type ReactNode } from "react";
import { Check, Download, Share2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from "@/components/ui/drawer";
import { CARD_STYLES, shareCardThemes, type CardStyle } from "@/lib/share-card";
import { CUSTOM_THEME_NAME, themeLabel } from "@/lib/themes";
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
  /** Save downloads the JPEG; Share opens the share sheet. */
  onAction: (
    theme: string,
    action: SaveCardAction,
    style: CardStyle,
  ) => Promise<"shared" | "downloaded">;
  /** Small extra row above the buttons, e.g. copy fragment link. */
  extra?: ReactNode;
}

// One bottom sheet for every save-a-card flow (fragment, Q&A,
// quiz score). Style is the real choice, so the picker shows
// four miniature cards rendered from the fragment itself:
// Classic, Polaroid, Story and Minimal. Colour sits quietly
// underneath as dots. Everything fits one screen, with Save /
// Share pinned at the bottom where thumbs already are.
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
      if (how === "downloaded") toast.success("Card saved. Post it anywhere");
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

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="mx-auto max-h-[94dvh] w-full max-w-md rounded-t-3xl">
        <div className="flex items-start justify-between gap-3 px-5 pt-2">
          <div className="text-left">
            <DrawerTitle className="font-serif text-[22px] leading-tight">
              Save your card
            </DrawerTitle>
            <DrawerDescription className="mt-0.5 text-[13px]">
              Pick a style, then a colour. Light JPEG, kind on data.
            </DrawerDescription>
          </div>
          <DrawerClose asChild>
            <button
              type="button"
              aria-label="Close"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-secondary text-foreground"
            >
              <X className="h-5 w-5" aria-hidden />
            </button>
          </DrawerClose>
        </div>

        <div className="flex justify-center px-5 pt-3">
          {preview ? (
            <img
              src={preview}
              alt={previewAlt}
              className="aspect-[4/5] h-[min(30dvh,260px)] w-auto rounded-2xl shadow-lg"
            />
          ) : (
            <div className="grid aspect-[4/5] h-[min(30dvh,260px)] w-auto place-items-center rounded-2xl bg-muted px-6 text-center text-sm text-muted-foreground">
              {rendering ? "Drawing your card…" : "Preview unavailable"}
            </div>
          )}
        </div>

        <div className="px-5 pt-4">
          <p className="text-left text-sm font-semibold">
            Style ·{" "}
            <span className="font-normal text-muted-foreground">
              {CARD_STYLES.find((item) => item.name === style)?.blurb}
            </span>
          </p>
          <div className="grid grid-cols-4 gap-2 pt-2" role="radiogroup" aria-label="Card style">
            {CARD_STYLES.map((item) => {
              const selected = style === item.name;
              const thumb = previews[item.name];
              return (
                <button
                  key={item.name}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={`${item.label} style`}
                  onClick={() => setStyle(item.name)}
                  className="group min-w-0 text-center"
                >
                  <span
                    className={`relative block aspect-[4/5] overflow-hidden rounded-xl bg-muted transition ${
                      selected
                        ? "ring-2 ring-foreground ring-offset-2 ring-offset-background"
                        : "ring-1 ring-border"
                    }`}
                  >
                    {thumb ? (
                      <img src={thumb} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <span className="grid h-full place-items-center px-1 text-[10px] text-muted-foreground">
                        {rendering ? "Drawing…" : item.label}
                      </span>
                    )}
                    {selected && (
                      <span className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-foreground text-background shadow">
                        <Check className="h-3 w-3" aria-hidden />
                      </span>
                    )}
                  </span>
                  <span
                    className={`mt-1.5 block truncate text-[12px] leading-tight ${
                      selected ? "font-semibold text-foreground" : "font-medium text-muted-foreground"
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="px-5 pt-3">
          <div className="flex items-center justify-between gap-3">
            <p className="text-left text-sm font-semibold">
              Colour ·{" "}
              <span className="font-normal text-muted-foreground">{themeLabel(theme)}</span>
            </p>
            {extra}
          </div>
          <div
            className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 pt-2 [scrollbar-width:none]"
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
                  aria-label={chip.label}
                  title={chip.label}
                  onClick={() => setTheme(chip.name)}
                  className={`grid h-9 w-9 shrink-0 place-items-center rounded-full transition ${
                    selected
                      ? "ring-2 ring-foreground ring-offset-2 ring-offset-background"
                      : "ring-1 ring-border"
                  }`}
                  style={{ background: chip.swatch }}
                >
                  {selected && <Check className="h-4 w-4 text-foreground drop-shadow-[0_0_3px_white]" aria-hidden />}
                </button>
              );
            })}
          </div>
        </div>

        <div className="sticky bottom-0 mt-3 grid grid-cols-2 gap-2 border-t border-border bg-background/95 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur">
          <Button
            type="button"
            variant="secondary"
            disabled={busy !== null || rendering || !preview}
            onClick={() => void act("save")}
            className="min-h-12 rounded-full text-[15px] font-semibold"
          >
            <Download className="mr-2 h-4 w-4" aria-hidden />
            {busy === "save" ? "Saving…" : "Save image"}
          </Button>
          <Button
            type="button"
            disabled={busy !== null || rendering || !preview}
            onClick={() => void act("share")}
            className="min-h-12 rounded-full text-[15px] font-semibold"
          >
            <Share2 className="mr-2 h-4 w-4" aria-hidden />
            {busy === "share" ? "Sharing…" : "Share"}
          </Button>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
