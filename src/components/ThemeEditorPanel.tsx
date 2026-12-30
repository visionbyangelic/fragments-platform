import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useTheme } from "@/context/ThemeContext";
import { useSession } from "@/hooks/use-session";
import { CUSTOM_THEME_NAME, isThemeName, themeDef, themeLabel, type ThemeName } from "@/lib/themes";
import { DEFAULT_CUSTOM_THEME, parseCustomTheme, type CustomTheme } from "@/lib/custom-theme";
import { parseThemeOverrides, type ThemeOverrides } from "@/lib/theme-overrides";
import { updateProfile, type Profile } from "@/lib/platform";
import { deleteWallpaperByUrl, themeOwnsWallpaper, uploadTimelineImage, uploadWallpaper, WALLPAPER_TEXT_COLORS } from "@/lib/wallpaper";
import { loadAllFonts } from "@/lib/fonts";
import { COVER_PRESETS, TEXT_COVER_MAX, TEXT_COVER_SWATCHES, coverPresetFromValue, coverStyle, encodeTextCover, textCoverFromValue, type CoverPresetName, type TextCoverSwatchName } from "@/lib/covers";
import { ThemePicker, ThemeSaveBar } from "@/components/ThemePicker";
import { DEFAULT_AVATAR_URL } from "@/lib/default-wall";
import { ThemeEditor } from "@/components/ThemeEditor";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import type { Decoration } from "@/lib/themes";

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

  // The wallpaper is a separate setting from the theme draft: it
  // saves the moment it is picked or removed, not with "Save theme".
  const [wallpaperBusy, setWallpaperBusy] = useState(false);
  const [wallpaperError, setWallpaperError] = useState<string | null>(null);
  const wallpaperFileRef = useRef<HTMLInputElement>(null);

  async function handleWallpaperFile(file: File | undefined) {
    if (!file || wallpaperBusy) return;
    if (!profile.auth_user_id) {
      setWallpaperError("Sign in again — your account could not be confirmed.");
      return;
    }
    const previous = profile.wallpaper_url;
    setWallpaperBusy(true);
    setWallpaperError(null);
    try {
      const url = await uploadWallpaper(file, profile.auth_user_id);
      await updateProfile(profile.id, { wallpaper_url: url });
      if (previous) await deleteWallpaperByUrl(previous);
      toast.success(
        themeOwnsWallpaper(draftTheme)
          ? "Wallpaper saved. It shows on themes without their own background"
          : "Wallpaper set — open your wall to see it",
      );
      refreshProfile(session);
      onSaved?.();
    } catch (e) {
      setWallpaperError(
        e instanceof Error ? e.message : "That picture could not be used.",
      );
    } finally {
      setWallpaperBusy(false);
    }
  }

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

  // Timeline's banner and profile picture: shown only while
  // Timeline is the draft theme, saved the moment they are
  // picked like the wallpaper. They render on Timeline alone;
  // other themes stay picture-free and the pictures wait.
  const [timelineBusy, setTimelineBusy] = useState<"banner" | "avatar" | null>(null);
  const [timelineError, setTimelineError] = useState<string | null>(null);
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
  const avatarFileRef = useRef<HTMLInputElement>(null);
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

  async function handleTimelineFile(kind: "banner" | "avatar", file: File | undefined) {
    if (!file || timelineBusy) return;
    if (!profile.auth_user_id) {
      setTimelineError("Sign in again — your account could not be confirmed.");
      return;
    }
    const previous = timelineUrls[kind];
    setTimelineBusy(kind);
    setTimelineError(null);
    try {
      const url = await uploadTimelineImage(file, profile.auth_user_id, kind);
      await updateProfile(profile.id, {
        [kind === "banner" ? "timeline_banner_url" : "timeline_avatar_url"]: url,
      });
      // Profile pictures are never deleted. Replacing one only
      // points the profile at the new compressed picture; the
      // old stored file is left exactly as it was.
      if (kind === "banner" && previous) await deleteWallpaperByUrl(previous);
      setTimelineUrls((u) => ({ ...u, [kind]: url }));
      toast.success(
        kind === "banner" ? "Banner set — open your wall to see it" : "Profile picture set",
      );
      refreshProfile(session);
      onSaved?.();
    } catch (e) {
      setTimelineError(
        e instanceof Error ? e.message : "That picture could not be used.",
      );
    } finally {
      setTimelineBusy(null);
    }
  }

  async function handleRemoveTimeline(kind: "banner" | "avatar") {
    const previous = timelineUrls[kind];
    if (!previous || timelineBusy) return;
    setTimelineBusy(kind);
    setTimelineError(null);
    try {
      await updateProfile(profile.id, {
        [kind === "banner" ? "timeline_banner_url" : "timeline_avatar_url"]:
          kind === "avatar" ? DEFAULT_AVATAR_URL : null,
      });
      // Removing a profile picture only clears it from the
      // profile. The stored picture itself is not deleted.
      if (kind === "banner") await deleteWallpaperByUrl(previous);
      setTimelineUrls((u) => ({
        ...u,
        [kind]: kind === "avatar" ? DEFAULT_AVATAR_URL : null,
      }));
      toast.success(
        kind === "banner" ? "Banner removed" : "Back to the default picture",
      );
      refreshProfile(session);
      onSaved?.();
    } catch {
      setTimelineError("Could not remove that picture — try again.");
    } finally {
      setTimelineBusy(null);
    }
  }

  // Covers are preset artworks, not uploads: picking one saves
  // "preset:<name>" in the banner column and deletes any old
  // uploaded banner file, so storage never piles up.
  async function chooseCover(name: CoverPresetName | null) {
    await chooseCoverValue(name ? `preset:${name}` : null);
  }

  async function chooseCoverValue(value: string | null) {
    if (timelineBusy) return;
    const previous = timelineUrls.banner;
    if (previous === value) return;
    setTimelineBusy("banner");
    setTimelineError(null);
    try {
      await updateProfile(profile.id, { timeline_banner_url: value });
      if (previous && !previous.startsWith("preset:")) {
        await deleteWallpaperByUrl(previous);
      }
      setTimelineUrls((u) => ({ ...u, banner: value }));
      toast.success(value ? "Cover set — open your wall to see it" : "Cover removed");
      refreshProfile(session);
      onSaved?.();
    } catch {
      setTimelineError("Could not save that cover — try again.");
    } finally {
      setTimelineBusy(null);
    }
  }

  const dirty =
    draftTheme !== savedTheme ||
    JSON.stringify(draftCustom) !== JSON.stringify(savedCustom) ||
    JSON.stringify(draftOverrides) !== JSON.stringify(savedOverrides);

  // Live preview while this panel is up: the page behind it wears the draft.
  useEffect(() => {
    setTheme(
      draftTheme,
      draftTheme === CUSTOM_THEME_NAME ? draftCustom : undefined,
      draftOverrides,
    );
    onPreviewDecorations?.(
      draftOverrides?.decorations ?? themeDef(draftTheme)?.decorations ?? [],
    );
  }, [draftTheme, draftCustom, draftOverrides, setTheme, onPreviewDecorations]);

  // A freshly loaded profile resets the draft to what is saved.
  useEffect(() => {
    setDraftTheme(savedTheme);
    setDraftCustom(savedCustom);
    setDraftOverrides(savedOverrides);
  }, [savedTheme, savedCustom, savedOverrides]);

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
  }

  async function handleSave() {
    setSaving(true);
    try {
      await updateProfile(profile.id, {
        theme: draftTheme,
        // The saved Custom palette is never deleted by picking
        // a preset. It waits, exactly as saved (or as just
        // edited), for the day Custom is picked again.
        custom_theme: draftCustom,
        theme_overrides: draftOverrides,
      });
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
          {savedTheme === "timeline"
            ? "Twitter with the shared cat cover and glasses-cat picture. They are one shared file each, not stored per wall."
            : "Pick a layout below. Pictures and fine-tuning are optional."}
        </p>
      </section>

      <ThemePicker
        value={draftTheme}
        savedValue={savedTheme}
        onChange={setDraftTheme}
        customTheme={draftCustom}
        simple
      />

      {(draftTheme === "timeline" || draftTheme === "profile-grid" || draftTheme === "simplicity") && (
        <div className="space-y-3 rounded-3xl border border-border bg-background/40 p-4">
          <p className="text-sm font-medium">{draftTheme === "timeline" ? "Pictures (optional)" : "Profile picture (optional)"}</p>
          <p className="text-xs text-muted-foreground">
            {draftTheme === "timeline"
              ? "Your wall starts with the shared cat cover and glasses-cat picture, one file for everybody. Change either only if you want your own. Your own profile picture is shrunk before upload."
              : draftTheme === "simplicity"
              ? "Simple Black is black and white with your profile picture. It starts with the shared glasses-cat picture, one file for everybody. Change it only if you want your own; yours is shrunk before upload."
              : "Your wall starts with the shared glasses-cat picture, one file for everybody. Change it only if you want your own; yours is shrunk before upload and shared with Twitter."}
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
                      disabled={timelineBusy !== null}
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
                  disabled={timelineBusy !== null}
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
                  Your uploaded banner is still on. Pick a cover above to replace it.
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
                    disabled={timelineBusy !== null || !coverText.trim()}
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
            <Button
              variant="secondary"
              disabled={timelineBusy !== null}
              onClick={() => avatarFileRef.current?.click()}
              className="rounded-full"
            >
              {timelineBusy === "avatar"
                ? "Uploading…"
                : timelineUrls.avatar === DEFAULT_AVATAR_URL
                  ? "Use my own picture"
                  : timelineUrls.avatar
                    ? "Change profile picture"
                    : "Add a profile picture"}
            </Button>
            {timelineUrls.avatar && timelineUrls.avatar !== DEFAULT_AVATAR_URL ? (
              <Button
                variant="ghost"
                disabled={timelineBusy !== null}
                onClick={() => handleRemoveTimeline("avatar")}
                className="rounded-full"
              >
                Use default picture
              </Button>
            ) : null}
          </div>
          <input
            ref={avatarFileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif"
            className="hidden"
            onChange={(e) => {
              handleTimelineFile("avatar", e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          {timelineError ? (
            <p className="text-xs text-destructive">{timelineError}</p>
          ) : null}
        </div>
      )}

      <details
        className="group rounded-3xl border border-border bg-background/40"
        open={draftTheme === CUSTOM_THEME_NAME || undefined}
      >
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
          <span>
            <span className="block text-sm font-semibold">Make it yours</span>
            <span className="mt-0.5 block text-xs text-muted-foreground">
              Colours, typography, decorations, cards and wallpaper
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
          {draftTheme !== CUSTOM_THEME_NAME ? (
            <button
              type="button"
              onClick={() => setDraftTheme(CUSTOM_THEME_NAME)}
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
      />

      {draftTheme !== savedTheme && draftOverrides && (
        <p className="text-xs leading-relaxed text-muted-foreground">
          Your saved tweaks come with you to this theme, the same
          way they do from the wall's theme sheet. Nothing is
          deleted. Use Reset to theme defaults below if you want
          this theme exactly as it comes.
        </p>
      )}

      <div className="space-y-3 rounded-3xl border border-border bg-background/40 p-4">
        <p className="text-sm font-medium">Wallpaper</p>
        <p className="text-xs text-muted-foreground">
          Put one of your own pictures behind the whole wall instead of
          the theme's background. Your theme's colours, fonts and
          decorations stay exactly as they are.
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
          <Button
            variant="secondary"
            disabled={wallpaperBusy}
            onClick={() => wallpaperFileRef.current?.click()}
            className="rounded-full"
          >
            {wallpaperBusy
              ? "Uploading…"
              : profile.wallpaper_url
                ? "Change picture"
                : "Choose a picture"}
          </Button>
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
        <input
          ref={wallpaperFileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            handleWallpaperFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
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
        ) : (
          <p className="text-xs text-muted-foreground">
            Add a picture first — then pick the colour of the words over it.
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          Pictures are shrunk to fit before upload, so the wall still
          loads fast for visitors.
        </p>
      </div>

        </div>
      </details>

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
        onSave={handleSave}
        onCancel={handleCancel}
        onReset={() => setDraftOverrides(null)}
        resetDisabled={!draftOverrides}
      />
    </div>
  );
}
