import { useMemo, useRef, useState } from "react";
import { Palette } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { useTheme } from "@/context/ThemeContext";
import { useSession } from "@/hooks/use-session";
import {
  CUSTOM_THEME_NAME,
  isThemeName,
  themeDef,
  themeLabel,
  type ThemeName,
} from "@/lib/themes";
import {
  DEFAULT_CUSTOM_THEME,
  parseCustomTheme,
} from "@/lib/custom-theme";
import { ThemePicker } from "@/components/ThemePicker";
import { parseThemeOverrides } from "@/lib/theme-overrides";
import { updateProfile, type Profile } from "@/lib/platform";
import { applyWallpaperForTheme, clearWallpaperImage } from "@/lib/wallpaper";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import type { Decoration } from "@/lib/themes";

interface Props {
  /** The wall whose look this changes. */
  profile: Profile;
  /** After a save, so the wall can refetch its profile and show the
      new decorations. */
  onSaved: () => void;
  /** Live decoration preview on the wall behind the sheet; null
      means "use the saved decorations". */
  onPreviewDecorations: (d: Decoration[] | null) => void;
}

// The wall's theme control, for the owner only. It sits in the wall
// header as a palette button — visitors never see it — and opens a
// bottom sheet for trying presets fast: tap one and the whole wall
// changes right away, tap another and it changes again, save to keep
// it or close to go back to the saved look. No colours, no editor
// here — that lives in the gate's Themes tab, where you can see and
// set everything. The wall wears what its owner picks, for everyone.
export function WallThemeControl({ profile, onSaved, onPreviewDecorations }: Props) {
  const { session, refreshProfile } = useSession();
  const { setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const justSaved = useRef(false);

  const savedTheme: ThemeName = isThemeName(profile.theme) ? profile.theme : "moonlight";
  const savedCustom = useMemo(
    () => parseCustomTheme(profile.custom_theme) ?? DEFAULT_CUSTOM_THEME,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(profile.custom_theme ?? null)],
  );
  const savedOverrides = useMemo(
    () => parseThemeOverrides(profile.theme_overrides),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(profile.theme_overrides ?? null)],
  );

  const [picked, setPicked] = useState<ThemeName>(savedTheme);
  const dirty = picked !== savedTheme;

  // The sheet and the gate share one picker: twelve layouts,
  // colour presets under Classic Wall, the Custom editor as
  // its own row. A wall on a legacy theme (Dusk, say) keeps
  // it pinned as its current look, exactly as before.

  // Trying a preset: the wall wears it at once, with the owner's
  // saved tweaks on top, exactly as saving will keep it. The
  // gate editor behaves the same way, so the two doors agree
  // and neither one silently deletes a look. Picking Custom
  // goes back to the saved custom look, tweaks included. A
  // wallpaper picture is lifted while trying, so the preset's
  // own background shows.
  function preview(theme: ThemeName) {
    setPicked(theme);
    clearWallpaperImage();
    if (theme === CUSTOM_THEME_NAME) {
      setTheme(CUSTOM_THEME_NAME, savedCustom, savedOverrides);
      onPreviewDecorations(savedOverrides?.decorations ?? []);
    } else {
      setTheme(theme, undefined, savedOverrides);
      onPreviewDecorations(
        savedOverrides?.decorations ?? themeDef(theme)?.decorations ?? [],
      );
    }
  }

  function restoreSaved() {
    setTheme(
      savedTheme,
      savedTheme === CUSTOM_THEME_NAME ? savedCustom : undefined,
      savedOverrides,
    );
    onPreviewDecorations(null);
    applyWallpaperForTheme(savedTheme, profile.wallpaper_url ?? null, profile.wallpaper_text_color ?? null);
    setPicked(savedTheme);
    setOpen(false);
  }

  function handleOpenChange(v: boolean) {
    if (!v) {
      // A save just closed this — the picked look stays on the wall.
      if (justSaved.current) {
        justSaved.current = false;
        setOpen(false);
        return;
      }
      restoreSaved();
      return;
    }
    setPicked(savedTheme);
    setOpen(true);
  }

  async function handleSave() {
    setSaving(true);
    try {
      await updateProfile(profile.id, {
        theme: picked,
        // Saving a preset never deletes the saved Custom
        // palette or the editor tweaks. Both wait, untouched,
        // for whenever they are picked again.
        custom_theme:
          picked === CUSTOM_THEME_NAME
            ? savedCustom
            : parseCustomTheme(profile.custom_theme),
        theme_overrides: savedOverrides,
      });
      // The wallpaper picture is a separate setting and stays saved.
      // It paints back over most themes, but a full-look theme
      // (Phone Diary, Strawberry Lemonade) keeps its own wallpaper,
      // so the saved wall matches the preview she just approved.
      applyWallpaperForTheme(picked, profile.wallpaper_url ?? null, profile.wallpaper_text_color ?? null);
      toast.success("Your wall's new look is saved");
      refreshProfile(session);
      onPreviewDecorations(null);
      onSaved();
      justSaved.current = true;
      setOpen(false);
    } catch {
      toast.error("Could not save your theme");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        aria-label="Try a different look"
        title="Try a different look"
        className="rounded-full border border-border bg-card/40 p-2.5 backdrop-blur transition hover:bg-card/70"
      >
        <Palette className="h-4 w-4" aria-hidden />
      </button>

      <Drawer open={open} onOpenChange={handleOpenChange}>
        <DrawerContent className="max-h-[75dvh]">
          <DrawerHeader className="text-left">
            <DrawerTitle className="font-serif text-2xl">Try a look</DrawerTitle>
            <DrawerDescription>
              Tap a layout and your whole wall changes right away.
              Classic Wall holds the colour presets. Whatever you
              tap is only a preview until you save it.
              {savedOverrides
                ? " Your saved tweaks come with you, and your Custom colours stay saved either way."
                : ""}
            </DrawerDescription>
          </DrawerHeader>

          <div className="overflow-y-auto px-4 pb-2">
            <ThemePicker
              value={picked}
              savedValue={savedTheme}
              onChange={preview}
              customTheme={savedCustom}
              customHint="Preview your saved custom colours here; edit them in settings."
            />
          </div>

          <DrawerFooter className="sticky bottom-0 z-20 border-t border-border bg-background/95 pt-3 backdrop-blur">
            <p className="text-xs text-muted-foreground" role="status">
              {dirty ? (
                <>
                  <span className="font-semibold text-foreground">
                    Previewing{" "}
                    {picked === CUSTOM_THEME_NAME
                      ? "your custom colours"
                      : themeLabel(picked)}
                  </span>
                  {" — not saved yet. Saved: "}
                  {savedTheme === CUSTOM_THEME_NAME
                    ? "your custom colours"
                    : themeLabel(savedTheme)}
                  .
                </>
              ) : (
                <>
                  <span className="font-semibold text-foreground">
                    Current:{" "}
                    {savedTheme === CUSTOM_THEME_NAME
                      ? "your custom colours"
                      : themeLabel(savedTheme)}
                  </span>
                  {" — this is your saved look."}
                </>
              )}
            </p>
            <div className="flex flex-row gap-2">
              <Button
                onClick={handleSave}
                disabled={!dirty || saving}
                className="flex-1 rounded-full"
              >
                {saving ? "Saving…" : "Save theme"}
              </Button>
              <DrawerClose asChild>
                <Button variant="secondary" className="rounded-full">
                  Cancel
                </Button>
              </DrawerClose>
            </div>
          </DrawerFooter>

          <p className="pb-5 text-center text-xs text-muted-foreground">
            <Link to="/gate" onClick={restoreSaved} className="underline underline-offset-2">
              Fine-tune colours and details in settings
            </Link>
          </p>
        </DrawerContent>
      </Drawer>
    </>
  );
}
