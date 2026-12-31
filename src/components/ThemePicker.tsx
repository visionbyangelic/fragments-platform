import {
  CLASSIC_LAYOUT_ID,
  CUSTOM_THEME_NAME,
  THEME_LAYOUTS,
  isClassicPreset,
  isLegacyTheme,
  isPickerHiddenTheme,
  layoutForTheme,
  themeDef,
  themeLabel,
  type ThemeDef,
  type ThemeLayout,
  type ThemeName,
} from "@/lib/themes";
import { buildCustomThemeVars, type CustomTheme } from "@/lib/custom-theme";
import { Check, Eye, Paintbrush, Search } from "lucide-react";
import { useEffect, useMemo, useState, type CSSProperties } from "react";

interface Props {
  /** The look being previewed right now (the draft). */
  value: ThemeName;
  /** The look actually saved on the wall. Anything previewed
      that differs from this is labelled Previewing, never
      Current. Defaults to value for callers with no draft. */
  savedValue?: ThemeName;
  onChange: (theme: ThemeName) => void;
  /** The owner's own colours, for the Custom editor's preview. */
  customTheme: CustomTheme;
  /** Where the custom colours get edited, in this caller's
      words. The editor is a tool, not a theme tile. */
  customHint?: string;
  /** Gate Look screen: layouts first, no search or Custom row.
      Custom colours live under Make it yours there. */
  simple?: boolean;
}

// What a tile is, honestly: the saved look (Current), the
// unsaved look on screen (Previewing), or the saved look while
// something else is being tried (Saved).
type TileState = "current" | "previewing" | "saved" | null;

function stateFor(name: string, value: ThemeName, saved: ThemeName): TileState {
  if (name === value) return value === saved ? "current" : "previewing";
  if (name === saved) return "saved";
  return null;
}

function StateBadge({ state }: { state: TileState }) {
  if (!state) return null;
  const label = state === "current" ? "Current" : state === "previewing" ? "Previewing" : "Saved";
  return (
    <span
      className={`absolute left-1.5 top-1.5 z-10 flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold shadow ${
        state === "saved"
          ? "bg-background/90 text-foreground"
          : "bg-primary text-primary-foreground"
      }`}
    >
      {state === "previewing" && <Eye className="h-2.5 w-2.5" aria-hidden />}
      {label}
    </span>
  );
}

// One miniature wall, compact: the theme's real CSS variables
// behind a small fragment card, name underneath.
function Preview({
  name,
  cardStyle,
  vars,
}: {
  name: string;
  cardStyle?: string;
  vars?: CSSProperties;
}) {
  return (
    <div data-theme={name} data-card-style={cardStyle} style={vars}>
      <div
        className="h-[76px] p-2 sm:h-[92px]"
        style={{
          backgroundImage: "var(--gradient-aura), var(--gradient-sanctuary)",
          backgroundSize: "var(--wall-pattern-size, auto), auto",
        }}
      >
        <p
          className="truncate font-serif text-[13px] leading-tight"
          style={{ color: "var(--foreground)" }}
        >
          Your wall
        </p>
        <div
          className="frag-card mt-1.5 p-1.5"
          style={{
            background: "var(--frag-blush)",
            color: "var(--frag-foreground)",
            borderRadius: "var(--card-radius)",
          }}
        >
          <p className="truncate font-serif text-[11px] leading-snug">A kind word lives here</p>
        </div>
        <div
          className="mt-1.5 inline-block rounded-full px-2 py-0.5 text-[9px] font-medium"
          style={{
            background: "var(--primary)",
            color: "var(--primary-foreground)",
          }}
        >
          Leave a fragment
        </div>
      </div>
    </div>
  );
}

function LayoutTile({
  layout,
  previewTheme,
  state,
  onClick,
}: {
  layout: ThemeLayout;
  /** The theme whose colours paint this tile. For Classic that
      is the chosen colour preset, so the tile wears it. */
  previewTheme: ThemeDef;
  state: TileState;
  onClick: () => void;
}) {
  const selected = state === "current" || state === "previewing";
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      aria-label={
        state === "current"
          ? `${layout.label}, current layout`
          : state === "previewing"
            ? `${layout.label}, previewing, not saved yet`
            : layout.label
      }
      className={`group relative overflow-hidden rounded-2xl text-left ring-2 transition ${
        selected ? "ring-primary" : "ring-transparent hover:ring-border"
      }`}
    >
      <StateBadge state={state} />
      <div className="pointer-events-none">
        <Preview name={previewTheme.name} cardStyle={previewTheme.cardStyle} />
      </div>
      <div className="flex items-center justify-between gap-1 bg-card px-2 py-1.5">
        <p className="min-w-0 truncate text-xs font-medium leading-tight">{layout.label}</p>
        {selected && (
          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Check className="h-2.5 w-2.5" />
          </span>
        )}
      </div>
      <span className="sr-only">{layout.blurb}</span>
    </button>
  );
}

// A colour preset: deliberately a swatch chip, not a miniature
// wall, so it reads as a colourway of Classic rather than as
// another layout competing with the twelve above.
function PresetChip({ t, state, onClick }: { t: ThemeDef; state: TileState; onClick: () => void }) {
  const selected = state === "current" || state === "previewing";
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      aria-label={
        state === "current"
          ? `${t.label}, current colour`
          : state === "previewing"
            ? `${t.label}, previewing, not saved yet`
            : t.label
      }
      className={`relative overflow-hidden rounded-2xl text-left ring-2 transition ${
        selected ? "ring-primary" : "ring-transparent hover:ring-border"
      }`}
      // Inline, so a theme's pill-button finish cannot
      // stretch the chip into an oval.
      style={{ borderRadius: 16 }}
    >
      <StateBadge state={state} />
      <span
        data-theme={t.name}
        data-card-style={t.cardStyle}
        className="block rounded-2xl px-2.5 pb-2 pt-3"
        style={{
          backgroundImage: "var(--gradient-aura), var(--gradient-sanctuary)",
          backgroundSize: "var(--wall-pattern-size, auto), auto",
          borderRadius: 16,
        }}
      >
        <span className="flex items-center gap-1">
          <span className="h-3 w-3 rounded-full" style={{ background: "var(--primary)" }} />
          <span className="h-3 w-3 rounded-full" style={{ background: "var(--accent)" }} />
          <span
            className="h-3 w-3 rounded-full border"
            style={{ background: "var(--card)", borderColor: "var(--border)" }}
          />
        </span>
        <span
          className="mt-2 block truncate font-serif text-sm leading-tight"
          style={{ color: "var(--foreground)" }}
        >
          {t.label}
        </span>
        {t.retired && (
          <span
            className="mt-0.5 block text-[10px] leading-tight opacity-75"
            style={{ color: "var(--foreground)" }}
          >
            Yours to keep, no longer offered
          </span>
        )}
      </span>
      {selected && (
        <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <Check className="h-3 w-3" />
        </span>
      )}
    </button>
  );
}

// The sticky bar that follows the owner through the picker and
// the editor below it: what is being previewed, that it is not
// saved yet, and the Save that keeps it. It only exists once
// something has actually changed; with nothing to save it used
// to float over the layouts for no reason (31 Dec 2026). It
// pins just above the manager's bottom menu, which sits
// outside the scrolling area, and the spacer after it lets
// the last layouts scroll clear of it.
export function ThemeSaveBar({
  previewLabel,
  savedLabel,
  dirty,
  saving,
  onSave,
  onCancel,
  onReset,
  resetDisabled,
}: {
  previewLabel: string;
  savedLabel: string;
  dirty: boolean;
  saving: boolean;
  onSave: () => void;
  onCancel: () => void;
  onReset?: () => void;
  resetDisabled?: boolean;
}) {
  if (!dirty && !saving) return null;
  return (
    <>
    <div className="sticky bottom-3 z-30 mt-6 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-3xl border border-border bg-card/95 px-4 py-3 shadow-lg backdrop-blur">
      <p className="min-w-0 flex-1 text-xs leading-snug text-muted-foreground" role="status">
        <span className="font-semibold text-foreground">Previewing {previewLabel}</span>
        {" — not saved yet. Saved: "}
        {savedLabel}.
      </p>
      {onReset && (
        <button
          type="button"
          onClick={onReset}
          disabled={resetDisabled || saving}
          className="min-h-10 rounded-full px-3 text-xs font-medium text-muted-foreground transition hover:text-foreground disabled:opacity-40"
        >
          Reset tweaks
        </button>
      )}
      <button
        type="button"
        onClick={onCancel}
        disabled={!dirty || saving}
        className="min-h-10 rounded-full border border-border px-4 text-sm font-medium transition hover:bg-secondary disabled:opacity-40"
      >
        Cancel
      </button>
      <button
        type="button"
        onClick={onSave}
        disabled={!dirty || saving}
        className="min-h-10 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition disabled:opacity-40"
      >
        {saving ? "Saving…" : "Save theme"}
      </button>
    </div>
    {/* Room to scroll the last layouts clear of the pinned bar. */}
    <div aria-hidden className="h-24" />
    </>
  );
}

// The theme picker, compressed: twelve layouts first, colour
// presets under Classic Wall, and the Custom editor as its own
// row underneath, because it is an editor, not a thirteenth
// theme. Every id a wall can already hold still resolves and
// still renders exactly as before; this only changes how the
// choices are presented. The draft is labelled Previewing
// until it is saved, and the saved look keeps its own badge.
export function ThemePicker({
  value,
  savedValue,
  onChange,
  customTheme,
  customHint = "Build the wall from your own three colours, below.",
  simple = false,
}: Props) {
  const saved = savedValue ?? value;
  const [query, setQuery] = useState("");

  // The Classic colour to wear when Classic is tapped: the one
  // being previewed if Classic is already up, else the saved
  // one if the wall lives there, else Whimsi.
  const [classicPreset, setClassicPreset] = useState<ThemeName>(() =>
    isClassicPreset(value) ? value : isClassicPreset(saved) ? saved : "whimsi",
  );
  useEffect(() => {
    if (isClassicPreset(value)) setClassicPreset(value);
  }, [value]);

  const activeLayout = layoutForTheme(value);
  const savedLayout = layoutForTheme(saved);

  // A wall wearing a legacy theme keeps it pinned at the top
  // of the picker as its current look, full tile, always
  // reachable while previewing anything else. It is not
  // compressed into the preset grid and never disappears:
  // Dusk on /deon stays Dusk, and its owner can always tap
  // straight back to it. The same goes for a retired
  // colourway from the main list.
  const savedDef = themeDef(saved);
  const pinnedSaved =
    savedDef &&
    (isLegacyTheme(saved) || savedDef.retired || isPickerHiddenTheme(saved))
      ? savedDef
      : undefined;

  // Presets on offer. The pinned look is not repeated here;
  // a retired draft (only reachable by already wearing it)
  // is added so it stays visible too.
  const presets = useMemo(() => {
    const classic = THEME_LAYOUTS.find((l) => l.id === CLASSIC_LAYOUT_ID)!;
    const ids = classic.presets.filter((id) => id !== pinnedSaved?.name);
    if (isClassicPreset(value) && !ids.includes(value) && value !== pinnedSaved?.name) {
      ids.push(value);
    }
    return ids.map((id) => themeDef(id)).filter((t): t is ThemeDef => !!t);
  }, [value, pinnedSaved]);

  const q = query.trim().toLowerCase();
  const matches = (label: string, blurb: string) =>
    !q || label.toLowerCase().includes(q) || blurb.toLowerCase().includes(q);
  const shownPresets = presets.filter((t) => matches(t.label, t.blurb));
  const shownLayouts = THEME_LAYOUTS.filter(
    (l) => matches(l.label, l.blurb) || (l.id === CLASSIC_LAYOUT_ID && shownPresets.length > 0),
  );
  const showPresets =
    shownPresets.length > 0 && (q !== "" || activeLayout?.id === CLASSIC_LAYOUT_ID);
  const showCustom = !simple && matches("Custom editor", "your own colours custom");
  const previewing = value !== saved;
  const customVars = buildCustomThemeVars(customTheme).vars as CSSProperties;

  function pickLayout(layout: ThemeLayout) {
    onChange(layout.theme ?? classicPreset);
  }

  function pickPreset(name: ThemeName) {
    setClassicPreset(name);
    onChange(name);
  }

  return (
    <div>
      {!simple && (
      <div className="sticky top-0 z-20 -mx-1 bg-background/95 px-1 pb-2 pt-1 backdrop-blur">
        <div className="flex items-center gap-2 rounded-full border border-border bg-card px-3.5">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search layouts and colours…"
            aria-label="Search layouts and colours"
            className="min-h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
          />
        </div>
        <p className="px-2 pt-2 text-xs text-muted-foreground" role="status">
          {previewing ? (
            <>
              <Eye className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden />
              Previewing{" "}
              <span className="font-semibold text-foreground">
                {value === CUSTOM_THEME_NAME ? "your custom colours" : themeLabel(value)}
              </span>
              {" — not saved yet. Saved: "}
              <span className="font-semibold text-foreground">
                {saved === CUSTOM_THEME_NAME ? "your custom colours" : themeLabel(saved)}
              </span>
              .
            </>
          ) : (
            <>
              Current:{" "}
              <span className="font-semibold text-foreground">
                {saved === CUSTOM_THEME_NAME ? "your custom colours" : themeLabel(saved)}
              </span>
              . Tap a layout to preview it.
            </>
          )}
        </p>
      </div>
      )}

      {shownLayouts.length === 0 && !showPresets && !showCustom && !pinnedSaved ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Nothing matches that. Try another word.
        </p>
      ) : (
        <>
          {pinnedSaved && matches(pinnedSaved.label, pinnedSaved.blurb) && (
            <>
              <p className="mb-2 mt-2 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                Your current look
              </p>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3">
                <LayoutTile
                  layout={{
                    id: pinnedSaved.name,
                    label: pinnedSaved.label,
                    blurb: pinnedSaved.blurb,
                    theme: pinnedSaved.name,
                    presets: [pinnedSaved.name],
                  }}
                  previewTheme={pinnedSaved}
                  state={stateFor(pinnedSaved.name, value, saved)}
                  onClick={() => onChange(pinnedSaved.name as ThemeName)}
                />
                <p className="col-span-2 self-center text-xs leading-relaxed text-muted-foreground sm:col-span-3">
                  {pinnedSaved.label} is the look your wall already
                  wears. It stays yours exactly as it is; tap it any
                  time to come back to it.
                </p>
              </div>
            </>
          )}
          <p className={`mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground ${simple ? "mt-0" : "mt-6"}`}>
            Layouts
          </p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3">
            {shownLayouts.map((layout) => {
              const previewTheme =
                layout.theme === null
                  ? (themeDef(classicPreset) ?? presets[0])
                  : themeDef(layout.theme);
              if (!previewTheme) return null;
              // A layout tile carries the state of the look it
              // would save; Classic also shows Saved when the
              // wall lives there under another colour.
              let state: TileState =
                layout.theme === null
                  ? activeLayout?.id === CLASSIC_LAYOUT_ID
                    ? previewing
                      ? "previewing"
                      : "current"
                    : savedLayout?.id === CLASSIC_LAYOUT_ID
                      ? "saved"
                      : null
                  : stateFor(layout.theme, value, saved);
              if (layout.theme !== null && state === null && savedLayout?.id === layout.id) {
                state = "saved";
              }
              if (
                layout.theme === null &&
                pinnedSaved &&
                (state === "saved" || (state === "current" && value === saved))
              ) {
                state = null;
              }
              return (
                <LayoutTile
                  key={layout.id}
                  layout={layout}
                  previewTheme={previewTheme}
                  state={state}
                  onClick={() => pickLayout(layout)}
                />
              );
            })}
          </div>

          {showPresets ? (
            <>
              <p className="mb-1 mt-6 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                Classic Wall colours
              </p>
              <p className="mb-2 text-xs text-muted-foreground">
                One wall shape, {presets.length} colour presets. Picking one previews it on your
                wall straight away.
              </p>
              <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                {shownPresets.map((t) => (
                  <PresetChip
                    key={t.name}
                    t={t}
                    state={stateFor(t.name, value, saved)}
                    onClick={() => pickPreset(t.name)}
                  />
                ))}
              </div>
            </>
          ) : (
            activeLayout &&
            activeLayout.theme !== null && (
              <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
                {activeLayout.label} is a complete layout with its own colours. Classic Wall is the
                one with colour presets
                {["alien", "ufo", "fragments-post", "fragments-reef", "fragments-garden", "fragments-desk", "fragments-bakery", "fragments-camp", "fragments-records", "fragments-times"].includes(value)
                  ? "; this fixed look wears itself exactly as designed."
                  : ["timeline", "simplicity", "simple-white"].includes(value)
                    ? "; decorations can be added under Make it yours."
                    : "; it can still be fine-tuned under Make it yours."}
              </p>
            )
          )}

          {showCustom && (
            <button
              type="button"
              onClick={() => onChange(CUSTOM_THEME_NAME)}
              aria-pressed={value === CUSTOM_THEME_NAME}
              className={`relative mt-6 flex w-full items-center gap-3 overflow-hidden rounded-3xl border border-dashed border-border bg-card/60 px-4 py-3 text-left transition hover:bg-card ${
                value === CUSTOM_THEME_NAME ? "ring-2 ring-primary" : ""
              }`}
            >
              <span
                data-theme={CUSTOM_THEME_NAME}
                style={customVars}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
                aria-hidden
              >
                <span
                  className="flex h-11 w-11 items-center justify-center rounded-full"
                  style={{
                    background: "var(--primary)",
                    color: "var(--primary-foreground)",
                  }}
                >
                  <Paintbrush className="h-5 w-5" />
                </span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                  Custom editor
                  {value === CUSTOM_THEME_NAME && (
                    <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold text-primary-foreground">
                      {previewing ? "Previewing" : "Current"}
                    </span>
                  )}
                  {value !== CUSTOM_THEME_NAME && saved === CUSTOM_THEME_NAME && (
                    <span className="rounded-full bg-background px-2 py-0.5 text-[10px] font-semibold text-foreground">
                      Saved
                    </span>
                  )}
                </span>
                <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                  Not a preset theme. {customHint}
                </span>
              </span>
              <span className="shrink-0 text-xs font-semibold text-primary">
                {value === CUSTOM_THEME_NAME ? "Editing" : "Open editor"}
              </span>
            </button>
          )}
        </>
      )}
    </div>
  );
}
