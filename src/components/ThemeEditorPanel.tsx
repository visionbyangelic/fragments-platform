import { useEffect, useMemo, useRef, useState } from "react";
import { MoveHorizontal, X } from "lucide-react";
import { toast } from "sonner";
import { useTheme } from "@/context/ThemeContext";
import { useSession } from "@/hooks/use-session";
import { CUSTOM_THEME_NAME, THEME_LAYOUTS, isThemeName, themeDef, themeLabel, type ThemeName } from "@/lib/themes";
import { DEFAULT_CUSTOM_THEME, parseCustomTheme, type CustomTheme } from "@/lib/custom-theme";
import { parseThemeOverrides, type ThemeOverrides } from "@/lib/theme-overrides";
import {
  DEFAULT_FRAGMENT_PALETTE,
  FRAGMENT_PALETTES,
  NO_FRAGMENT_PALETTE,
  themeAllowsFragmentPalette,
  themeDefaultsToPastelFragments,
} from "@/lib/fragment-palettes";
import { updateProfile, type Profile } from "@/lib/platform";
import { deleteWallpaperByUrl, themeOwnsWallpaper, WALLPAPER_TEXT_COLORS } from "@/lib/wallpaper";
import { uploadAvatar } from "@/lib/avatar-upload";
import { loadAllFonts } from "@/lib/fonts";
import { COVER_PRESETS, TEXT_COVER_MAX, TEXT_COVER_SWATCHES, coverPresetFromValue, coverStyle, encodeTextCover, textCoverFromValue, type CoverPresetName, type TextCoverSwatchName } from "@/lib/covers";
import { ThemePicker, ThemeSaveBar } from "@/components/ThemePicker";
import {
  THEME_PREVIEW_SOURCE,
  isThemePreviewMessage,
  postThemePreviewMessage,
} from "@/lib/theme-preview";
import {
  DEFAULT_AVATAR_URL,
  TWITTER_PRESET_AVATAR,
  TWITTER_PRESET_BANNER,
  TWITTER_PRESET_OVERRIDES,
} from "@/lib/default-wall";
import { ThemeEditor } from "@/components/ThemeEditor";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import type { Decoration } from "@/lib/themes";

const DECORATIONS_ONLY_THEMES = ["timeline", "simplicity", "simple-white"];
const NO_CUSTOMISATION_THEMES = ["profile-grid", "ufo", "fragments-post", "fragments-reef", "fragments-garden", "fragments-desk", "fragments-bakery", "fragments-camp", "fragments-records", "fragments-times"];

/** A tiny fragment card, so a palette option shows the card
    itself, its words and its ink, not only colour dots. */
function FragmentPalettePreview({
  colors,
  ink,
}: {
  colors: readonly string[];
  ink: string;
}) {
  return (
    <span
      aria-hidden
      className="block rounded-xl border p-2.5"
      style={{
        background: colors[0],
        color: ink,
        borderColor: /^#[ef]/i.test(ink) ? "#3a3a3a" : "rgb(0 0 0 / 0.08)",
      }}
    >
      <span className="flex items-start justify-between gap-2">
        <span className="font-serif text-lg leading-none">Aa</span>
        <span className="mt-0.5 h-2 w-2 rounded-full bg-current opacity-70" />
      </span>
      <span className="mt-2.5 block space-y-1">
        <span className="block h-1.5 w-4/5 rounded-full bg-current opacity-70" />
        <span className="block h-1.5 w-3/5 rounded-full bg-current opacity-45" />
      </span>
      <span className="mt-2 block text-[10px] italic leading-none opacity-75">
        — signed
      </span>
    </span>
  );
}

function PaletteSwatches({ colors }: { colors: readonly string[] }) {
  return (
    <span className="flex shrink-0 gap-1" aria-hidden>
      {[...new Set(colors)].slice(0, 4).map((c) => (
        <span
          key={c}
          className="h-4 w-4 rounded-full ring-1 ring-foreground/25"
          style={{ background: c }}
        />
      ))}
    </span>
  );
}

interface Props {
  /** The wall whose look this changes. */
  profile: Profile;
  /** After a save. */
  onSaved?: () => void;
  /** Live decoration preview; null means "use the saved decorations".
      Optional: the gate has no wall behind it to preview on. */
  onPreviewDecorations?: (d: Decoration[] | null) => void;
}

// The theme gallery + editor, without any button or dialog around it.
// The wall header dialog and the gate's Themes tab both render this:
// picking repaints live, nothing is saved until "Save theme", and
// Cancel puts the saved look back.
export function ThemeEditorPanel({ profile, onSaved, onPreviewDecorations }: Props) {
  const { session, refreshProfile } = useSession();
  const { setTheme } = useTheme();
  const [saving, setSaving] = useState(false);
  // Editor previews wear every face; visitors never pay for them.
  useEffect(() => { loadAllFonts(); }, []);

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

  const [draftTheme, setDraftTheme] = useState<ThemeName>(savedTheme);
  const [draftCustom, setDraftCustom] = useState<CustomTheme>(savedCustom);
  const [draftOverrides, setDraftOverrides] = useState<ThemeOverrides | null>(savedOverrides);
  const [twitterPresetDraft, setTwitterPresetDraft] = useState(false);
  // Full-screen theme preview (31 Dec 2026): tapping a layout
  // opens the owner's own wall in that theme, unsaved, with a
  // Visitor/Owner toggle and arrows through the kept themes.
  // Nothing is saved until Use this theme.
  const [previewTheme, setPreviewTheme] = useState<ThemeName | null>(null);
  const [previewAs, setPreviewAs] = useState<"visitor" | "owner">("visitor");
  // Preview v2: one wall frame for the whole session. The
  // address opens it once, then theme and Visitor/Owner
  // changes travel by message and repaint in place. No
  // reload, no blank flash, scroll position stays put.
  const [previewSession, setPreviewSession] = useState<{
    theme: ThemeName;
    key: number;
  } | null>(null);
  const [previewReady, setPreviewReady] = useState(false);
  const [previewDragDx, setPreviewDragDx] = useState(0);
  const [previewSwitch, setPreviewSwitch] = useState<{
    dir: 1 | -1;
    nonce: number;
  } | null>(null);
  const previewFrameRef = useRef<HTMLIFrameElement>(null);
  // Swipe is the way through themes (Angelic, 31 Dec 2026):
  // no arrows, no chips row. A small hint pill teaches the
  // gesture and fades for good after the first real swipe.
  const [showSwipeHint, setShowSwipeHint] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const pickerScrollRef = useRef(0);
  const touchXRef = useRef<number | null>(null);
  const previewThemes = useMemo(() => {
    const kept = THEME_LAYOUTS.map((l) => l.theme).filter(
      (t): t is string => Boolean(t),
    ) as ThemeName[];
    return kept.includes(savedTheme) ? kept : [savedTheme, ...kept];
  }, [savedTheme]);
  function openPreview(theme: ThemeName) {
    pickerScrollRef.current = window.scrollY;
    setPreviewAs("visitor");
    setPreviewReady(false);
    setPreviewDragDx(0);
    setPreviewSwitch(null);
    try {
      setShowSwipeHint(
        window.localStorage.getItem("fragments-swipe-hint-seen") !== "1",
      );
    } catch {
      setShowSwipeHint(true);
    }
    setPreviewSession({ theme, key: Date.now() });
    setPreviewTheme(theme);
  }
  function closePreview() {
    setPreviewTheme(null);
    setPreviewSession(null);
    setPreviewReady(false);
    setPreviewDragDx(0);
    requestAnimationFrame(() => window.scrollTo(0, pickerScrollRef.current));
  }
  function choosePreviewTheme(next: ThemeName, dir?: 1 | -1) {
    if (!previewTheme || next === previewTheme) return;
    const from = previewThemes.indexOf(previewTheme);
    const to = previewThemes.indexOf(next);
    const inferred: 1 | -1 =
      dir ??
      (from >= 0 && to >= 0 && to < from && !(from === previewThemes.length - 1 && to === 0)
        ? -1
        : 1);
    setPreviewDragDx(0);
    setPreviewSwitch({ dir: inferred, nonce: Date.now() });
    setPreviewTheme(next);
  }
  function stepPreview(dir: 1 | -1, viaSwipe = false) {
    if (!previewTheme) return;
    if (viaSwipe && showSwipeHint) {
      setShowSwipeHint(false);
      try {
        window.localStorage.setItem("fragments-swipe-hint-seen", "1");
      } catch {
        /* the hint just shows again next time */
      }
    }
    const i = previewThemes.indexOf(previewTheme);
    const next = previewThemes[(i + dir + previewThemes.length) % previewThemes.length];
    choosePreviewTheme(next, dir);
  }
  // Send the current choice into the wall frame. Until the
  // frame says ready, the opening address already wears the
  // first theme, so there is never a wrong-theme flash.
  useEffect(() => {
    if (!previewTheme || !previewReady) return;
    postThemePreviewMessage(previewFrameRef.current?.contentWindow, {
      source: THEME_PREVIEW_SOURCE,
      type: "set",
      theme: previewTheme,
      previewAs,
    });
  }, [previewTheme, previewAs, previewReady]);
  // Swipes on the wall itself arrive here. Only this frame,
  // only this origin, counts.
  useEffect(() => {
    if (!previewSession) return;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.source !== previewFrameRef.current?.contentWindow) return;
      if (!isThemePreviewMessage(event.data)) return;
      if (event.data.type === "ready") setPreviewReady(true);
      if (event.data.type === "drag") setPreviewDragDx(event.data.dx);
      if (event.data.type === "step") stepPreview(event.data.dir, true);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
    // stepPreview reads the current theme, so rebind per theme.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewSession, previewTheme, previewThemes]);

  // No new picture uploads anywhere (Angelic, 30 Dec 2026, to
  // save storage): shared default picture, shared cat cover and
  // written text covers only. A wallpaper uploaded before this
  // still shows and can still be removed; it saves the moment
  // it is removed, not with "Save theme".
  const [wallpaperBusy, setWallpaperBusy] = useState(false);
  const [wallpaperError, setWallpaperError] = useState<string | null>(null);

  async function handleRemoveWallpaper() {
    const previous = profile.wallpaper_url;
    if (!previous || wallpaperBusy) return;
    setWallpaperBusy(true);
    setWallpaperError(null);
    try {
      await updateProfile(profile.id, { wallpaper_url: null });
      await deleteWallpaperByUrl(previous);
      toast.success("Wallpaper removed — your theme's background is back");
      refreshProfile(session);
      onSaved?.();
    } catch {
      setWallpaperError("Could not remove the wallpaper — try again.");
    } finally {
      setWallpaperBusy(false);
    }
  }

  // The colour of the words over the wallpaper picture. It saves
  // the moment it is picked, like the picture itself — and only
  // light colours are offered, because a dark colour would vanish
  // into the darkened picture.
  const [textColorBusy, setTextColorBusy] = useState(false);
  async function handleWallpaperTextColor(value: string) {
    if (textColorBusy) return;
    const current = profile.wallpaper_text_color ?? WALLPAPER_TEXT_COLORS[0].value;
    if (current.toLowerCase() === value.toLowerCase()) return;
    setTextColorBusy(true);
    try {
      await updateProfile(profile.id, { wallpaper_text_color: value });
      refreshProfile(session);
      onSaved?.();
    } catch {
      setWallpaperError("Could not save that colour — try again.");
    } finally {
      setTextColorBusy(false);
    }
  }

  // Banner and profile picture drafts. They preview in the
  // gate and land only on Save theme, with the rest of the
  // look. Cancel leaves the saved wall exactly as it was.
  const [timelineUrls, setTimelineUrls] = useState<{
    banner: string | null;
    avatar: string | null;
  }>({ banner: null, avatar: null });
  useEffect(() => {
    setTimelineUrls({
      banner: profile.timeline_banner_url ?? null,
      avatar: profile.timeline_avatar_url ?? null,
    });
  }, [profile.timeline_banner_url, profile.timeline_avatar_url]);
  // The write-your-own cover draft: words plus a colour,
  // seeded from the saved cover when there is one.
  const [coverText, setCoverText] = useState("");
  const [coverSwatch, setCoverSwatch] = useState<TextCoverSwatchName>("dark");
  useEffect(() => {
    const saved = textCoverFromValue(profile.timeline_banner_url);
    if (saved) {
      setCoverText(saved.text);
      setCoverSwatch(saved.swatch.name);
    }
  }, [profile.timeline_banner_url]);

  function handleRemoveTimeline(kind: "banner" | "avatar") {
    if (!timelineUrls[kind]) return;
    // Draft only, like every other part of the look. The
    // stored profile picture itself is never deleted.
    setTimelineUrls((u) => ({
      ...u,
      [kind]: kind === "avatar" ? DEFAULT_AVATAR_URL : null,
    }));
  }

  // UFO profile picture: the alien is the default, an
  // uploaded picture replaces it, removing brings the
  // alien back. Draft until Save theme, like the rest.
  async function handleUfoAvatar(file: File | undefined) {
    if (!file) return;
    const userId = session?.user?.id;
    if (!userId) {
      toast.error("Sign in again, then add your picture");
      return;
    }
    setUploadingAvatar(true);
    try {
      const url = await uploadAvatar(userId, file);
      setTimelineUrls((u) => ({ ...u, avatar: url }));
      toast.success("Picture added. Save theme to keep it");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not add that picture");
    } finally {
      setUploadingAvatar(false);
    }
  }

  // Covers are preset artworks, not uploads. Picking one is
  // a draft: Save theme writes "preset:<name>" and clears
  // any old uploaded banner file, so storage never piles up.
  function chooseCover(name: CoverPresetName | null) {
    chooseCoverValue(name ? `preset:${name}` : null);
  }

  function chooseCoverValue(value: string | null) {
    setTimelineUrls((u) => ({ ...u, banner: value }));
  }

  const noFragmentPalette =
    !draftOverrides?.fragmentPalette ||
    draftOverrides.fragmentPalette === NO_FRAGMENT_PALETTE;

  const dirty =
    draftTheme !== savedTheme ||
    JSON.stringify(draftCustom) !== JSON.stringify(savedCustom) ||
    JSON.stringify(draftOverrides) !== JSON.stringify(savedOverrides) ||
    timelineUrls.banner !== (profile.timeline_banner_url ?? null) ||
    timelineUrls.avatar !== (profile.timeline_avatar_url ?? null);

  // Live preview while this panel is up: the page behind it wears the draft.
  useEffect(() => {
    setTheme(
      draftTheme,
      draftTheme === CUSTOM_THEME_NAME ? draftCustom : undefined,
      draftTheme === "simplicity" || draftTheme === "simple-white"
        ? draftOverrides?.decorations || draftOverrides?.fragmentPalette
          ? {
              ...(draftOverrides.decorations
                ? { decorations: draftOverrides.decorations }
                : {}),
              ...(draftOverrides.fragmentPalette
                ? { fragmentPalette: draftOverrides.fragmentPalette }
                : {}),
            }
          : null
        : draftOverrides,
    );
    onPreviewDecorations?.(
      // Decorations only where the theme invites them. Fixed
      // looks wear their own scene, nothing drifting over it.
      DECORATIONS_ONLY_THEMES.includes(draftTheme) || !themeDef(draftTheme)?.fullLook
        ? (draftOverrides?.decorations ?? themeDef(draftTheme)?.decorations ?? [])
        : [],
    );
  }, [draftTheme, draftCustom, draftOverrides, setTheme, onPreviewDecorations]);

  // A freshly loaded profile resets the draft to what is saved.
  useEffect(() => {
    setDraftTheme(savedTheme);
    setDraftCustom(savedCustom);
    setDraftOverrides(savedOverrides);
    setTwitterPresetDraft(false);
  }, [savedTheme, savedCustom, savedOverrides]);

  // What picking a theme means for the rest of the look.
  // Tweaks do not travel between themes any more: the pink
  // accent and hearts from a Twitter wall used to leak onto
  // Library, Tech Terminal and every other theme Angelic
  // tried on 31 Dec 2026. A new theme starts as designed;
  // only the fragment colour choice rides along where the
  // theme offers it, and coming back to the saved theme
  // restores its saved tweaks exactly.
  function computePick(next: ThemeName) {
    if (next === "timeline") {
      return {
        overrides: {
          ...TWITTER_PRESET_OVERRIDES,
          ...(draftOverrides?.fragmentPalette
            ? { fragmentPalette: draftOverrides.fragmentPalette }
            : {}),
        } as ThemeOverrides,
        banner: TWITTER_PRESET_BANNER as string | null,
        avatar: TWITTER_PRESET_AVATAR as string | null,
        twitterDraft: true,
      };
    }
    if (next === savedTheme) {
      return {
        overrides: savedOverrides,
        banner: profile.timeline_banner_url ?? null,
        avatar: profile.timeline_avatar_url ?? null,
        twitterDraft: false,
      };
    }
    let overrides: ThemeOverrides | null =
      draftOverrides?.fragmentPalette && themeAllowsFragmentPalette(next)
        ? { fragmentPalette: draftOverrides.fragmentPalette }
        : null;
    // Simple Black and Simple White start coloured. Only a
    // missing choice receives Pastel.
    if (themeDefaultsToPastelFragments(next) && !overrides?.fragmentPalette) {
      overrides = { ...(overrides ?? {}), fragmentPalette: DEFAULT_FRAGMENT_PALETTE };
    }
    return {
      overrides,
      banner: profile.timeline_banner_url ?? null,
      avatar: profile.timeline_avatar_url ?? null,
      twitterDraft: false,
    };
  }

  function handlePickTheme(next: ThemeName) {
    const pick = computePick(next);
    setDraftOverrides(pick.overrides);
    setTimelineUrls({ banner: pick.banner, avatar: pick.avatar });
    setTwitterPresetDraft(pick.twitterDraft);
    setDraftTheme(next);
  }

  function handleCancel() {
    setTheme(
      savedTheme,
      savedTheme === CUSTOM_THEME_NAME ? savedCustom : undefined,
      savedOverrides,
    );
    onPreviewDecorations?.(null);
    setDraftTheme(savedTheme);
    setDraftCustom(savedCustom);
    setDraftOverrides(savedOverrides);
    setTimelineUrls({
      banner: profile.timeline_banner_url ?? null,
      avatar: profile.timeline_avatar_url ?? null,
    });
    setTwitterPresetDraft(false);
  }

  async function handleSave(nextTheme?: ThemeName) {
    const themeToSave = nextTheme ?? draftTheme;
    const pick =
      nextTheme && nextTheme !== draftTheme ? computePick(nextTheme) : null;
    const overridesDraft = pick ? pick.overrides : draftOverrides;
    const bannerToSave = pick ? pick.banner : timelineUrls.banner;
    const avatarToSave = pick ? pick.avatar : timelineUrls.avatar;
    setSaving(true);
    try {
      const previousBanner = profile.timeline_banner_url ?? null;
      // Fragment colours exist only on the plain themes.
      // Saving any other theme drops a palette picked earlier,
      // so no hidden colour choice waits to repaint a later
      // wall; that theme keeps its own fragment colours.
      const overridesToSave = (() => {
        const base =
          themeToSave === "simplicity" || themeToSave === "simple-white"
            ? overridesDraft?.decorations || overridesDraft?.fragmentPalette
              ? {
                  ...(overridesDraft.decorations
                    ? { decorations: overridesDraft.decorations }
                    : {}),
                  ...(overridesDraft.fragmentPalette
                    ? { fragmentPalette: overridesDraft.fragmentPalette }
                    : {}),
                }
              : null
            : overridesDraft;
        if (!base || themeAllowsFragmentPalette(themeToSave)) return base;
        const { fragmentPalette: _drop, ...rest } = base;
        return Object.keys(rest).length ? rest : null;
      })();
      await updateProfile(profile.id, {
        theme: themeToSave,
        // The saved Custom palette is never deleted by picking
        // a preset. It waits, exactly as saved (or as just
        // edited), for the day Custom is picked again.
        custom_theme: draftCustom,
        theme_overrides: overridesToSave,
        timeline_banner_url: bannerToSave,
        timeline_avatar_url: avatarToSave,
      });
      // An uploaded banner replaced by a preset or another
      // picture is cleared so storage does not pile up.
      // Profile pictures are never deleted.
      if (
        previousBanner &&
        previousBanner !== bannerToSave &&
        !previousBanner.startsWith("preset:")
      ) {
        await deleteWallpaperByUrl(previousBanner);
      }
      setTwitterPresetDraft(false);
      setDraftTheme(themeToSave);
      setDraftOverrides(overridesDraft);
      setTimelineUrls({ banner: bannerToSave, avatar: avatarToSave });
      toast.success("Your wall's new look is saved");
      refreshProfile(session);
      onPreviewDecorations?.(null);
      onSaved?.();
    } catch {
      toast.error("Could not save your theme");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-border bg-background/40 p-4" aria-label="Current look">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
          Current look
        </p>
        <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <p className="font-serif text-2xl leading-tight">
            {savedTheme === CUSTOM_THEME_NAME ? "Your custom colours" : themeLabel(savedTheme)}
          </p>
          {draftTheme !== savedTheme ? (
            <span className="rounded-full bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground">
              Previewing {draftTheme === CUSTOM_THEME_NAME ? "your custom colours" : themeLabel(draftTheme)}
            </span>
          ) : (
            <span className="rounded-full bg-secondary px-2.5 py-1 text-[11px] font-semibold text-secondary-foreground">
              Saved
            </span>
          )}
        </div>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {draftTheme === "timeline"
            ? "Twitter preset: shared cat cover, glasses-cat picture, pink accent, animated hearts, stars and flowers, floating cards. Save theme to keep it. Your name and bio stay yours."
            : draftTheme === "simplicity" || draftTheme === "simple-white"
              ? "Clean and plain. You can add decorations and pick your fragment colours."
              : draftTheme === "ufo" || draftTheme === "profile-grid"
                ? "This look stays exactly as designed. Fragment colours are the one thing you can pick."
                : draftTheme.startsWith("fragments-")
                  ? "The scene stays exactly as designed. Your name, bio and links are still yours."
                : "Pick a layout below. Fine-tuning is optional."}
        </p>
      </section>

      <ThemePicker
        value={draftTheme}
        savedValue={savedTheme}
        onChange={handlePickTheme}
        customTheme={draftCustom}
        simple
        onPreview={openPreview}
        ownerName={profile.display_name}
      />
      <p className="-mt-3 text-xs leading-relaxed text-muted-foreground">
        Tap a theme, then swipe on your wall to try the next one.
        Nothing changes until you tap Use this theme.
      </p>

      {/* Fragment colours belong to the owner (31 Dec 2026),
          on the plain themes only: Simple Black, Simple
          White, Twitter, Instagram, Alien and UFO. Every
          other theme keeps its own fragment colours, with
          no colour option here at all. Visitors never
          choose a colour. */}
      {themeAllowsFragmentPalette(draftTheme) && (
      <section className="space-y-3 rounded-3xl border border-border bg-background/40 p-4" aria-label="Fragment colours">
        <div>
          <p className="text-sm font-semibold">Fragment colours</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {themeDefaultsToPastelFragments(draftTheme)
              ? "Pastel is the default here. None keeps your theme's own colours."
              : "Pick how your fragments look. None keeps your theme's own colours."}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Fragment colour palette">
          <button
            type="button"
            role="radio"
            aria-checked={noFragmentPalette}
            onClick={() =>
              setDraftOverrides((o) =>
                o?.fragmentPalette === NO_FRAGMENT_PALETTE
                  ? o
                  : { ...(o ?? {}), fragmentPalette: NO_FRAGMENT_PALETTE },
              )
            }
            className={`relative rounded-2xl border p-2.5 text-left transition ${noFragmentPalette ? "border-primary ring-2 ring-primary" : "border-border hover:bg-card"}`}
          >
            {noFragmentPalette && (
              <span aria-hidden className="absolute right-2 top-2 z-10 grid h-5 w-5 place-items-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">✓</span>
            )}
            <span aria-hidden className="block rounded-xl border border-dashed border-border p-2.5 text-muted-foreground">
              <span className="flex items-start justify-between gap-2">
                <span className="font-serif text-lg leading-none">Aa</span>
                <span className="mt-0.5 h-2 w-2 rounded-full bg-current opacity-50" />
              </span>
              <span className="mt-2.5 block space-y-1">
                <span className="block h-1.5 w-4/5 rounded-full bg-current opacity-50" />
                <span className="block h-1.5 w-3/5 rounded-full bg-current opacity-30" />
              </span>
              <span className="mt-2 block text-[10px] italic leading-none opacity-70">— signed</span>
            </span>
            <span className="mt-2.5 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold">None</span>
            </span>
          </button>
          {FRAGMENT_PALETTES.map((palette) => {
            const selected = draftOverrides?.fragmentPalette === palette.name;
            return (
              <button
                key={palette.name}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() =>
                  setDraftOverrides((o) => {
                    // Tapping the picked palette again returns
                    // to None, saved explicitly so a Simple
                    // theme default cannot replace that choice.
                    if (o?.fragmentPalette === palette.name) {
                      return { ...(o ?? {}), fragmentPalette: NO_FRAGMENT_PALETTE };
                    }
                    return { ...(o ?? {}), fragmentPalette: palette.name };
                  })
                }
                className={`relative rounded-2xl border p-2.5 text-left transition ${selected ? "border-primary ring-2 ring-primary" : "border-border hover:bg-card"}`}
              >
                {selected && (
                  <span aria-hidden className="absolute right-2 top-2 z-10 grid h-5 w-5 place-items-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">✓</span>
                )}
                <FragmentPalettePreview colors={palette.colors} ink={palette.ink} />
                <span className="mt-2.5 flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold">
                    {palette.label}
                    {palette.name === DEFAULT_FRAGMENT_PALETTE &&
                    themeDefaultsToPastelFragments(draftTheme)
                      ? " · Default"
                      : ""}
                  </span>
                  <PaletteSwatches colors={palette.colors} />
                </span>
              </button>
            );
          })}
        </div>
      </section>
      )}

      {(draftTheme === "timeline" || draftTheme === "simplicity" || draftTheme === "simple-white") && (
        <div className="space-y-3 rounded-3xl border border-border bg-background/40 p-4">
          <p className="text-sm font-medium">{draftTheme === "timeline" ? "Cover and picture" : "Profile picture"}</p>
          <p className="text-xs text-muted-foreground">
            {draftTheme === "timeline"
              ? "The Twitter preset uses the shared cat cover and glasses-cat picture, one file for everybody. Pick the cat cover, write your own cover words, or no cover. Pictures cannot be uploaded, to save storage."
              : draftTheme === "simplicity" || draftTheme === "simple-white"
              ? "Simple Black and Simple White wear the shared glasses-cat picture, one file for everybody. Pictures cannot be uploaded, to save storage."
              : "Your wall wears the shared glasses-cat picture, one file for everybody. Pictures cannot be uploaded, to save storage."}
          </p>
          {draftTheme === "timeline" && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">Cover (optional)</p>
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Cover">
                {COVER_PRESETS.map((cover) => {
                  const selected = coverPresetFromValue(timelineUrls.banner)?.name === cover.name;
                  return (
                    <button
                      key={cover.name}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => chooseCover(cover.name)}
                      className={`overflow-hidden rounded-2xl text-left ring-offset-2 transition ${selected ? "ring-2 ring-primary" : "hover:opacity-90"}`}
                    >
                      <span
                        className="grid aspect-[3/1] w-full place-items-center font-serif text-sm italic text-[#f7c8d8]"
                        style={coverStyle(cover.name)}
                      >
                        {cover.text ?? ""}
                      </span>
                      <span className="block px-2 py-1.5 text-xs font-medium">
                        {cover.label}{selected ? " · On" : ""}
                      </span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  role="radio"
                  aria-checked={!timelineUrls.banner}
                  onClick={() => chooseCover(null)}
                  className={`overflow-hidden rounded-2xl text-left ring-offset-2 transition ${!timelineUrls.banner ? "ring-2 ring-primary" : "hover:opacity-90"}`}
                >
                  <span className="grid aspect-[3/1] w-full place-items-center bg-muted text-xs text-muted-foreground">None</span>
                  <span className="block px-2 py-1.5 text-xs font-medium">
                    No cover{!timelineUrls.banner ? " · On" : ""}
                  </span>
                </button>
              </div>
              {timelineUrls.banner &&
              !timelineUrls.banner.startsWith("preset:") ? (
                <p className="text-xs text-muted-foreground">
                  Your earlier uploaded banner is still on. Pick a cover above to replace it.
                </p>
              ) : null}
              <div className="space-y-2 pt-1">
                <p className="text-xs font-medium text-muted-foreground">
                  Or write your own cover
                </p>
                <div
                  aria-hidden
                  className="grid aspect-[3/1] w-full place-items-center overflow-hidden rounded-2xl px-6 text-center font-serif text-lg italic leading-snug"
                  style={{
                    background: TEXT_COVER_SWATCHES.find((x) => x.name === coverSwatch)?.background,
                    color: TEXT_COVER_SWATCHES.find((x) => x.name === coverSwatch)?.color,
                  }}
                >
                  <span className="text-balance [overflow-wrap:anywhere]">
                    {coverText.trim() || "your words here"}
                  </span>
                </div>
                <input
                  type="text"
                  value={coverText}
                  maxLength={TEXT_COVER_MAX}
                  onChange={(e) => setCoverText(e.target.value)}
                  placeholder="leave a note"
                  aria-label="Cover words"
                  className="w-full rounded-full border border-border bg-background px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-primary"
                />
                <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Cover colour">
                  {TEXT_COVER_SWATCHES.map((swatch) => (
                    <button
                      key={swatch.name}
                      type="button"
                      role="radio"
                      aria-checked={coverSwatch === swatch.name}
                      aria-label={swatch.label}
                      title={swatch.label}
                      onClick={() => setCoverSwatch(swatch.name)}
                      className={`h-9 w-9 rounded-full ring-offset-2 transition ${coverSwatch === swatch.name ? "ring-2 ring-primary" : "hover:opacity-85"}`}
                      style={{ background: swatch.background }}
                    />
                  ))}
                  <span className="text-xs text-muted-foreground">
                    {TEXT_COVER_SWATCHES.find((x) => x.name === coverSwatch)?.label}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <Button
                    variant="secondary"
                    disabled={!coverText.trim()}
                    onClick={() => chooseCoverValue(encodeTextCover(coverSwatch, coverText))}
                    className="rounded-full"
                  >
                    {textCoverFromValue(timelineUrls.banner) ? "Update text cover" : "Use text cover"}
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    {coverText.length}/{TEXT_COVER_MAX}
                  </span>
                </div>
              </div>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {timelineUrls.avatar ? (
              <img
                src={timelineUrls.avatar}
                alt="Your profile picture"
                className="h-12 w-12 rounded-full object-cover"
              />
            ) : null}
            {timelineUrls.avatar && timelineUrls.avatar !== DEFAULT_AVATAR_URL ? (
              <Button
                variant="ghost"
                onClick={() => handleRemoveTimeline("avatar")}
                className="rounded-full"
              >
                Use default picture
              </Button>
            ) : null}
          </div>
        </div>
      )}

      {draftTheme === "ufo" && (
        <div className="space-y-3 rounded-3xl border border-border bg-background/40 p-4">
          <p className="text-sm font-medium">Profile picture</p>
          <p className="text-xs text-muted-foreground">
            The alien is your picture by default. Add your own
            and it takes the alien's place. Remove it and the
            alien comes back. Your picture is shrunk small
            before it is stored.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            {timelineUrls.avatar && timelineUrls.avatar !== DEFAULT_AVATAR_URL ? (
              <img
                src={timelineUrls.avatar}
                alt="Your profile picture"
                className="h-14 w-14 rounded-full object-cover"
              />
            ) : (
              <span className="grid h-14 w-14 place-items-center rounded-full bg-emerald-300/20 text-xs font-semibold text-emerald-200">
                Alien
              </span>
            )}
            <label className="inline-flex min-h-11 cursor-pointer items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground">
              {uploadingAvatar
                ? "Adding…"
                : timelineUrls.avatar && timelineUrls.avatar !== DEFAULT_AVATAR_URL
                  ? "Change picture"
                  : "Add your picture"}
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                disabled={uploadingAvatar}
                onChange={(e) => {
                  void handleUfoAvatar(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
            {timelineUrls.avatar && timelineUrls.avatar !== DEFAULT_AVATAR_URL ? (
              <Button
                variant="ghost"
                onClick={() => setTimelineUrls((u) => ({ ...u, avatar: null }))}
                className="rounded-full"
              >
                Remove, back to alien
              </Button>
            ) : null}
          </div>
        </div>
      )}

      {/* Alien and UFO hide customisation entirely. Twitter,
          Simple Black and Simple White allow decorations only:
          their colours, type and cards stay exactly as designed
          (Angelic, 30 Dec 2026). */}
      {!NO_CUSTOMISATION_THEMES.includes(draftTheme) && (
      <details
        className="group rounded-3xl border border-border bg-background/40"
        open={draftTheme === CUSTOM_THEME_NAME || undefined}
      >
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
          <span>
            <span className="block text-sm font-semibold">Make it yours</span>
            <span className="mt-0.5 block text-xs text-muted-foreground">
              {DECORATIONS_ONLY_THEMES.includes(draftTheme)
                ? "Decorations only"
                : "Colours, typography, decorations and cards"}
            </span>
          </span>
          <span className="shrink-0 rounded-full border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground group-open:hidden">
            Open
          </span>
          <span className="hidden shrink-0 rounded-full border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground group-open:block">
            Close
          </span>
        </summary>
        <div className="space-y-6 border-t border-border p-4">
          {draftTheme !== CUSTOM_THEME_NAME && !DECORATIONS_ONLY_THEMES.includes(draftTheme) ? (
            <button
              type="button"
              onClick={() => handlePickTheme(CUSTOM_THEME_NAME)}
              className="flex w-full items-center justify-between gap-3 rounded-2xl border border-dashed border-border bg-card/60 px-4 py-3 text-left transition hover:bg-card"
            >
              <span>
                <span className="block text-sm font-semibold">Custom colours</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  Build the wall from your own three colours.
                </span>
              </span>
              <span className="shrink-0 text-xs font-semibold text-primary">Open editor</span>
            </button>
          ) : null}
      {draftTheme === CUSTOM_THEME_NAME && (
        <div className="space-y-3 rounded-3xl border border-border bg-background/40 p-4">
          <p className="text-sm font-medium">Custom editor — your colours</p>
          <p className="text-xs text-muted-foreground">
            This is an editor, not a preset theme. Pick three colours
            and the whole wall follows them. The preview changes as
            you pick, and nothing is saved until Save theme below.
          </p>
          {(
            [
              ["bg", "Background", "The page behind everything"],
              ["accent", "Accent", "Buttons, links and highlights"],
              ["ink", "Text", "The writing on the wall"],
            ] as const
          ).map(([key, label, blurb]) => (
            <div key={key} className="flex items-center gap-3">
              <input
                type="color"
                value={draftCustom[key]}
                onChange={(e) =>
                  setDraftCustom({ ...draftCustom, [key]: e.target.value })
                }
                aria-label={label}
                className="h-11 w-12 shrink-0 cursor-pointer rounded-full border border-border bg-transparent p-1"
              />
              <div className="min-w-0">
                <Label className="text-sm">{label}</Label>
                <p className="truncate text-xs text-muted-foreground">
                  {blurb} · {draftCustom[key]}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}

      <ThemeEditor
        theme={draftTheme}
        overrides={draftOverrides}
        onChange={setDraftOverrides}
        showColors={draftTheme !== CUSTOM_THEME_NAME}
        decorationsOnly={DECORATIONS_ONLY_THEMES.includes(draftTheme)}
      />

      {draftTheme !== savedTheme && draftOverrides && !DECORATIONS_ONLY_THEMES.includes(draftTheme) && (
        <p className="text-xs leading-relaxed text-muted-foreground">
          Your saved tweaks come with you to this theme, the same
          way they do from the wall's theme sheet. Nothing is
          deleted. Use Reset to theme defaults below if you want
          this theme exactly as it comes.
        </p>
      )}

      {profile.wallpaper_url && !DECORATIONS_ONLY_THEMES.includes(draftTheme) ? (
      <div className="space-y-3 rounded-3xl border border-border bg-background/40 p-4">
        <p className="text-sm font-medium">Wallpaper</p>
        <p className="text-xs text-muted-foreground">
          Your earlier uploaded picture still sits behind the whole
          wall on themes without their own background. New pictures
          cannot be uploaded, to save storage.
        </p>
        {profile.wallpaper_url && themeOwnsWallpaper(draftTheme) && (
          <p className="text-xs leading-relaxed text-muted-foreground">
            Your picture is saved. {themeDef(draftTheme)?.label ?? "This theme"}{" "}
            brings its own background, so the picture steps aside
            while this theme is on and comes back on other themes.
          </p>
        )}
        {profile.wallpaper_url ? (
          <img
            src={profile.wallpaper_url}
            alt="Your wall's wallpaper"
            className="aspect-[16/9] w-full rounded-2xl object-cover"
          />
        ) : null}
        <div className="flex flex-wrap gap-2">
          {profile.wallpaper_url ? (
            <Button
              variant="ghost"
              disabled={wallpaperBusy}
              onClick={handleRemoveWallpaper}
              className="rounded-full"
            >
              Remove wallpaper
            </Button>
          ) : null}
        </div>
        {wallpaperError ? (
          <p className="text-xs text-destructive">{wallpaperError}</p>
        ) : null}
        {profile.wallpaper_url ? (
          <div>
            <p className="text-xs font-medium">Words over your picture</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {WALLPAPER_TEXT_COLORS.map((c) => {
                const selected =
                  (profile.wallpaper_text_color ?? WALLPAPER_TEXT_COLORS[0].value).toLowerCase() ===
                  c.value.toLowerCase();
                return (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => handleWallpaperTextColor(c.value)}
                    disabled={textColorBusy}
                    aria-label={c.label}
                    aria-pressed={selected}
                    title={c.label}
                    className={`relative h-8 w-8 rounded-full border transition before:absolute before:-inset-1.5 before:content-[''] ${
                      selected
                        ? "ring-2 ring-primary ring-offset-2 ring-offset-background"
                        : "border-border hover:scale-110"
                    }`}
                    style={{ background: c.value }}
                  />
                );
              })}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Only light colours — dark words would vanish into the picture.
            </p>
          </div>
        ) : null}
      </div>
      ) : null}

        </div>
      </details>
      )}

      {/* Sticky, so Save is reachable from anywhere in the
          picker or the editor, and a preview can never read
          as already saved. */}
      <ThemeSaveBar
        previewLabel={
          draftTheme === CUSTOM_THEME_NAME
            ? "your custom colours"
            : themeLabel(draftTheme)
        }
        savedLabel={
          savedTheme === CUSTOM_THEME_NAME
            ? "your custom colours"
            : themeLabel(savedTheme)
        }
        dirty={dirty}
        saving={saving}
        onSave={() => void handleSave()}
        onCancel={handleCancel}
        onReset={() =>
          setDraftOverrides(
            draftOverrides?.fragmentPalette &&
              themeAllowsFragmentPalette(draftTheme)
              ? { fragmentPalette: draftOverrides.fragmentPalette }
              : null,
          )
        }
        resetDisabled={!draftOverrides}
      />

      {previewTheme && (
        <div
          className="fixed inset-0 z-[90] flex flex-col bg-black text-white"
          role="dialog"
          aria-modal="true"
          aria-label={`Previewing ${themeLabel(previewTheme)} on your wall`}
          onTouchStart={(e) => { touchXRef.current = e.touches[0].clientX; }}
          onTouchEnd={(e) => {
            if (touchXRef.current === null) return;
            const dx = e.changedTouches[0].clientX - touchXRef.current;
            touchXRef.current = null;
            if (Math.abs(dx) > 56) stepPreview(dx < 0 ? 1 : -1, true);
          }}
        >
          <div className="flex items-center gap-2 px-3 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))]">
            <button
              type="button"
              onClick={closePreview}
              aria-label="Close preview"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/10"
            >
              <X className="h-5 w-5" aria-hidden />
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-semibold leading-tight">
                {themeLabel(previewTheme)}
                {previewTheme === savedTheme && (
                  <span className="ml-2 rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-semibold">Saved</span>
                )}
              </p>
            </div>
            <div className="flex shrink-0 rounded-full bg-white/10 p-1" role="group" aria-label="Preview as">
              {(["visitor", "owner"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={previewAs === mode}
                  onClick={() => setPreviewAs(mode)}
                  className={`min-h-8 rounded-full px-2.5 text-xs font-semibold capitalize ${previewAs === mode ? "bg-white text-black" : "text-white/70"}`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>
          <div className="relative min-h-0 flex-1 overflow-hidden bg-white">
            <iframe
              ref={previewFrameRef}
              key={previewSession?.key ?? "preview"}
              title={`Your wall in ${themeLabel(previewTheme)}, ${previewAs} view`}
              src={`/${profile.username}?themePreview=${previewSession?.theme ?? previewTheme}&previewAs=visitor`}
              onLoad={() => setPreviewReady(true)}
              className={`absolute inset-0 h-full w-full border-0 bg-white ${
                previewSwitch
                  ? previewSwitch.dir === 1
                    ? "theme-preview-swipe-next"
                    : "theme-preview-swipe-prev"
                  : ""
              }`}
              onAnimationEnd={() => setPreviewSwitch(null)}
            />
            {previewDragDx < -8 && (
              <div
                aria-hidden
                className="pointer-events-none absolute right-0 top-1/2 z-10 -translate-y-1/2 rounded-l-full bg-black/75 py-2 pl-3 pr-2 text-xs font-semibold text-white"
                style={{
                  opacity: Math.min(1, Math.abs(previewDragDx) / 72),
                  transform: `translate(${Math.max(0, 44 - Math.abs(previewDragDx) * 0.45)}px, -50%)`,
                }}
              >
                {themeLabel(
                  previewThemes[
                    (previewThemes.indexOf(previewTheme) + 1) %
                      previewThemes.length
                  ],
                )}{" "}
                ›
              </div>
            )}
            {previewDragDx > 8 && (
              <div
                aria-hidden
                className="pointer-events-none absolute left-0 top-1/2 z-10 -translate-y-1/2 rounded-r-full bg-black/75 py-2 pl-2 pr-3 text-xs font-semibold text-white"
                style={{
                  opacity: Math.min(1, Math.abs(previewDragDx) / 72),
                  transform: `translate(${-Math.max(0, 44 - Math.abs(previewDragDx) * 0.45)}px, -50%)`,
                }}
              >
                ‹{" "}
                {themeLabel(
                  previewThemes[
                    (previewThemes.indexOf(previewTheme) -
                      1 +
                      previewThemes.length) %
                      previewThemes.length
                  ],
                )}
              </div>
            )}
            <div
              aria-hidden={!showSwipeHint}
              className={`pointer-events-none absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-black/70 px-4 py-2 text-xs font-semibold text-white backdrop-blur transition-opacity duration-500 ${
                showSwipeHint ? "opacity-100" : "opacity-0"
              }`}
            >
              <MoveHorizontal
                className="theme-preview-hint-icon h-4 w-4"
                aria-hidden
              />
              Swipe to try themes
            </div>
          </div>
          <div className="px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2">
            <button
                type="button"
                disabled={saving || previewTheme === savedTheme}
                onClick={async () => {
                  await handleSave(previewTheme);
                  closePreview();
                }}
                className="min-h-11 w-full rounded-full bg-white px-5 text-sm font-bold text-black disabled:opacity-50"
              >
                {previewTheme === savedTheme
                  ? "This is your saved theme"
                  : saving
                    ? "Saving…"
                    : "Use this theme"}
              </button>
          </div>
        </div>
      )}
    </div>
  );
}
