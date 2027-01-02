import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Hero } from "@/components/Hero";
import { SimplicityHeader } from "@/components/SimplicityWall";
import { AlienHeader } from "@/components/AlienWall";
import { FragmentsPostHeader } from "@/components/FragmentsPostWall";
import { MascotHeader, type MascotTheme } from "@/components/MascotWall";
import { RecordsHeader, TimesHeader } from "@/components/EditorialWall";
import {
  ProfileGridBody,
  ProfileGridHeader,
  ProfileGridNav,
  type ProfileGridTab,
} from "@/components/ProfileGridWall";
import { SubmissionForm, type SentInfo } from "@/components/SubmissionForm";
import { FragmentCard } from "@/components/FragmentCard";
import { QASection } from "@/components/QASection";
import { SerendipityModal } from "@/components/SerendipityModal";
import { PollCard } from "@/components/PollCard";
import { LeaderboardList, QuizCard } from "@/components/QuizCard";
import { CapsuleSection } from "@/components/CapsuleSection";
import { SealedReadyCard } from "@/components/SealedReadyCard";
import { FavoritesStrip } from "@/components/FavoritesStrip";
import {
  fetchEntriesPage,
  fetchWallCounts,
  fetchSealedEntries,
  fetchOwnerSealedReadyEntries,
  isSealedReady,
  markSealedOpened,
  readOpenedSealedIds,
  subscribeToEntries,
  type Entry,
  type SealedEntry,
} from "@/lib/entries";
import { fetchQuestionsPage, subscribeToQuestions } from "@/lib/questions";
import { fetchLatestPoll, type Poll } from "@/lib/polls";
import { fetchActiveQuiz, fetchQuizSummary, type Quiz } from "@/lib/quizzes";
import { fetchCapsules, type Capsule } from "@/lib/capsules";
import { fetchReactions, type ReactionCounts } from "@/lib/reactions";
import { fetchRepliedFragments, fetchReplies, repliedFragmentIsPublic } from "@/lib/replies";
import { getVisitorId } from "@/lib/visitor";
import { shareOrCopyLink, wallShareUrl } from "@/lib/share";
import { parseSocialLinks, showSection } from "@/lib/social";
import { fetchProfileByUsername, reportWall, updateProfile, USERNAME_RE } from "@/lib/platform";
import { readOwnWallHint, useSession } from "@/hooks/use-session";
import { useTheme, applyThemeToDocument } from "@/context/ThemeContext";
import { CUSTOM_THEME_NAME, isThemeName, themeDef } from "@/lib/themes";
import { buildCustomThemeVars, parseCustomTheme } from "@/lib/custom-theme";
import { buildOverrideVars, parseThemeOverrides } from "@/lib/theme-overrides";
import { fragmentPalette, themeAllowsFragmentPalette } from "@/lib/fragment-palettes";
import { WallDecorations } from "@/components/WallDecorations";
import { carriedTheme } from "@/lib/pending-wall";
import {
  THEME_PREVIEW_SOURCE,
  isThemePreviewMessage,
  postThemePreviewMessage,
  type ThemePreviewAs,
} from "@/lib/theme-preview";
import { OG_IMAGE_VERSION, profileJsonLd, seoHead } from "@/lib/seo";
import {
  SHARE_ID_RE,
  fetchPublicFragment,
  fetchPublicQuestion,
  noteExcerpt,
  type PublicNote,
} from "@/lib/public-share";
import { applyWallpaperForTheme, clearWallpaperImage, isAvatarUrl, isWallpaperUrl } from "@/lib/wallpaper";
import { DEFAULT_AVATAR_URL } from "@/lib/default-wall";
import type { Decoration } from "@/lib/themes";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Flag,
  Lock,
  PenLine,
  X,
  MessageCircleQuestionMark as MessageCircleQuestion,
  Sparkles,
  Twitter,
  Trophy,
} from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/$username")({
  validateSearch: (
    search: Record<string, unknown>,
  ): {
    preview?: number;
    fragment?: string;
    qa?: string;
    themePreview?: string;
    previewAs?: "visitor" | "owner";
  } => ({
    preview: search.preview === undefined ? undefined : 1,
    // Manage wall theme preview: the owner's own wall wearing
    // a theme that is not saved yet, as visitor or owner.
    themePreview:
      typeof search.themePreview === "string" && isThemeName(search.themePreview)
        ? search.themePreview
        : undefined,
    previewAs:
      search.previewAs === "owner" || search.previewAs === "visitor"
        ? search.previewAs
        : undefined,
    // A shared note link: /<username>?fragment=<id> or
    // ?qa=<id>. The page stays the owner's wall; the share
    // thumbnail and meta show the note itself.
    fragment:
      typeof search.fragment === "string" && SHARE_ID_RE.test(search.fragment)
        ? search.fragment
        : undefined,
    qa:
      typeof search.qa === "string" && SHARE_ID_RE.test(search.qa)
        ? search.qa
        : undefined,
  }),
  loaderDeps: ({ search }) => ({
    fragment: search.fragment,
    qa: search.qa,
  }),
  // The loader exists for the share preview: a shared wall link
  // should say whose wall it is. It reads only the public profile
  // fields (name, handle, bio), never anything private, and any
  // failure falls back to the handle alone so the wall itself
  // still loads exactly as before. The wall component keeps its
  // own query for everything else.
  loader: async ({ params, deps }) => {
    // The server paint is a head start, never a gate. If the
    // database is slow, five seconds is the whole budget:
    // past it the loader returns nothing and the wall loads
    // client-side exactly as it did before server paint,
    // instead of hanging the request into an error page.
    const paint = (async () => {
    try {
      const profile = await fetchProfileByUsername(params.username);
      if (!profile || profile.suspended) return null;
      // The whole first paint rides along: profile, first page
      // of fragments and the counts, fetched side by side on
      // the server. The wall renders itself in the first HTML
      // instead of a loading card, then the client queries take
      // over quietly. Only public columns and the anonymous
      // entries view are read here, so nothing owner-only can
      // leak into the page; the owner refetches once signed in.
      const [firstPage, counts, sharedNote] = await Promise.all([
        fetchEntriesPage(profile.id, {
          featuredIds: profile.featured_entry_ids ?? [],
          excludeFavorites: profile.theme !== "profile-grid",
        }).catch(() => null),
        fetchWallCounts(profile.id).catch(() => null),
        // The shared note behind ?fragment= / ?qa=, public
        // views only, so the thumbnail meta can show the note
        // itself. A private or missing note is simply null and
        // the wall card takes over.
        (deps.fragment
          ? fetchPublicFragment(profile.username, deps.fragment)
          : deps.qa
            ? fetchPublicQuestion(profile.username, deps.qa)
            : Promise.resolve(null)
        ).catch(() => null) as Promise<PublicNote | null>,
      ]);
      return {
        username: profile.username,
        displayName: profile.display_name?.trim() || profile.username,
        bio: profile.bio?.replace(/\s+/g, " ").trim() || null,
        profile,
        firstPage,
        counts,
        sharedNote,
      };
    } catch {
      return null;
    }
    })();
    return Promise.race([
      paint,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 5_000)),
    ]);
  },
  staleTime: 60_000,
  head: ({ params, loaderData, match }) => {
    const handle = loaderData?.username ?? params.username;
    const name = loaderData?.displayName ?? `@${params.username}`;
    const title = loaderData
      ? `${name} (@${handle}) · Fragments`
      : `@${params.username} · Fragments`;
    const rawDescription =
      loaderData?.bio ||
      `Leave a message for ${name} on Fragments. Send a fragment, memory or question, signed or anonymous. No account needed.`;
    const description =
      rawDescription.length > 155
        ? `${rawDescription.slice(0, 152).replace(/\s+\S*$/, "")}…`
        : rawDescription;
    const preview = Boolean(
      (match.search as { preview?: number; themePreview?: string } | undefined)
        ?.preview ||
        (match.search as { themePreview?: string } | undefined)?.themePreview,
    );
    const themePreview = (
      match.search as { themePreview?: string } | undefined
    )?.themePreview;
    // Paint this wall's exact theme from the first frame.
    // The root boot script can only guess from what this
    // browser remembers, and a wrong guess painted the
    // Twitter hero unstyled on a purple Moonlight ground
    // until hydration sorted it out (30 Dec 2026). The
    // loader already knows the profile, so its theme,
    // card style, override marks and variables ride in a
    // head script that runs before the body paints.
    const paintProfile = loaderData?.profile;
    const paintTheme =
      themePreview && isThemeName(themePreview)
        ? themePreview
        : paintProfile && isThemeName(paintProfile.theme)
          ? paintProfile.theme
          : null;
    // Previewing a different theme paints it as designed:
    // saved tweaks from the current theme do not leak in.
    const paintOverrides =
      paintProfile && paintTheme === paintProfile.theme
        ? parseThemeOverrides(paintProfile.theme_overrides)
        : null;
    const paintCustom =
      paintTheme === CUSTOM_THEME_NAME && paintProfile
        ? parseCustomTheme(paintProfile.custom_theme)
        : null;
    const paintVars: Record<string, string> = {
      ...(paintCustom ? buildCustomThemeVars(paintCustom).vars : {}),
      ...(paintOverrides ? buildOverrideVars(paintOverrides, paintTheme).vars : {}),
    };
    const paintPalette =
      fragmentPalette(paintOverrides?.fragmentPalette) &&
      themeAllowsFragmentPalette(paintTheme)
        ? paintOverrides?.fragmentPalette
        : undefined;
    const paintScheme = paintOverrides
      ? buildOverrideVars(paintOverrides, paintTheme).colorScheme
      : paintCustom
        ? buildCustomThemeVars(paintCustom).colorScheme
        : null;
    const paintScript = paintTheme
      ? `try{var r=document.documentElement;r.setAttribute('data-theme',${JSON.stringify(paintTheme)});r.setAttribute('data-card-style',${JSON.stringify(paintOverrides?.cardStyle ?? themeDef(paintTheme)?.cardStyle ?? "rounded")});${paintOverrides?.font ? `r.setAttribute('data-override-font',${JSON.stringify(paintOverrides.font)});` : "r.removeAttribute('data-override-font');"}${paintOverrides?.cardStyle ? `r.setAttribute('data-override-card-style',${JSON.stringify(paintOverrides.cardStyle)});` : "r.removeAttribute('data-override-card-style');"}${paintOverrides?.decorations ? `r.setAttribute('data-override-decorations',${JSON.stringify(paintOverrides.decorations.join(" "))});` : "r.removeAttribute('data-override-decorations');"}${paintOverrides?.colors && Object.keys(paintOverrides.colors).length ? `r.setAttribute('data-override-colors',${JSON.stringify(Object.keys(paintOverrides.colors).join(" "))});` : "r.removeAttribute('data-override-colors');"}${paintPalette ? `r.setAttribute('data-fragment-palette',${JSON.stringify(paintPalette)});` : "r.removeAttribute('data-fragment-palette');"}var v=${JSON.stringify(paintVars)};for(var k in v)r.style.setProperty(k,v[k]);${paintScheme ? `r.style.colorScheme=${JSON.stringify(paintScheme)};` : ""}}catch(e){}`
      : null;
    const avatar = loaderData?.profile.timeline_avatar_url;
    // A shared note link previews the note itself: its words in
    // the thumbnail and description, and tapping lands on this
    // wall at that note. Only public notes reach loaderData.
    const note = loaderData?.sharedNote ?? null;
    const noteSender = note?.senderName?.trim() || "Anonymous";
    const seo = seoHead({
      title: note
        ? note.kind === "qa"
          ? `${noteExcerpt(note.text, 70)} · ${name} on Fragments`
          : `A fragment for ${name} · Fragments`
        : title,
      ogTitle: note
        ? note.kind === "qa"
          ? `Asked on ${name}'s wall`
          : `A fragment for ${name}`
        : `Leave ${name} a fragment.`,
      ogDescription: note
        ? note.kind === "qa"
          ? `“${noteExcerpt(note.text, 110)}”${note.answer ? ` ${name}: “${noteExcerpt(note.answer, 60)}”` : ""} Tap to see it on ${name}'s wall.`
          : `“${noteExcerpt(note.text, note.answer ? 90 : 120)}” — ${noteSender}.${note.answer ? ` ${name} replied: “${noteExcerpt(note.answer, 70)}”` : ""} Tap to see it on ${name}'s wall.`
        : `Signed or anonymous, sealed notes, polls, questions. Leave ${name} a fragment on their wall.`,
      description: note
        ? note.answer && note.kind === "fragment"
          ? `${noteExcerpt(note.text, 90)} ${name} replied: ${noteExcerpt(note.answer, 60)}`
          : noteExcerpt(note.text)
        : description,
      path: note
        ? `/${handle.toLowerCase()}?${note.kind === "qa" ? "qa" : "fragment"}=${note.id}`
        : `/${handle.toLowerCase()}`,
      type: note ? "article" : "profile",
      image: note
        ? `https://www.myfragment.link/api/og/${note.kind === "qa" ? "qa" : "fragment"}/${handle.toLowerCase()}/${note.id}?v=${OG_IMAGE_VERSION}`
        : `https://www.myfragment.link/api/og/${handle.toLowerCase()}?v=${OG_IMAGE_VERSION}`,
      imageAlt: note
        ? note.kind === "qa"
          ? `A question asked on ${name}'s wall: ${noteExcerpt(note.text, 100)}`
          : `A fragment for ${name}: ${noteExcerpt(note.text, 100)}${note.answer ? ` ${name} replied: ${noteExcerpt(note.answer, 60)}` : ""}`
        : `Leave a message for ${name} on Fragments`,
      keywords: `${name}, @${handle}, anonymous messages, ask me anything, Fragments wall`,
      noindex: preview,
      jsonLd: loaderData
        ? profileJsonLd({
            name,
            username: handle,
            description,
            image:
              avatar && avatar.startsWith("https://") ? avatar : null,
            sameAs: parseSocialLinks(loaderData.profile.social_links).map(
              (link) => link.url,
            ),
          })
        : undefined,
    });
    return {
      meta: [
        ...seo.meta,
        { property: "profile:username", content: handle },
      ],
      links: seo.links,
      scripts: [
        ...seo.scripts,
        ...(paintScript ? [{ children: paintScript }] : []),
      ],
    };
  },
  component: Wall,
});

function SealedCard({ entry, index }: { entry: SealedEntry; index: number }) {
  const opens = new Date(entry.reveal_date).toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  return (
    <div
      className="mb-3.5 break-inside-avoid animate-float-up"
      style={{ animationDelay: `${Math.min(index * 60, 600)}ms` }}
    >
      <div className="glass flex w-full items-center gap-3 rounded-2xl px-4 py-3.5 text-left">
        <Lock className="h-4 w-4 shrink-0 text-primary" aria-hidden />
        <div className="min-w-0">
          <p className="truncate text-[15px] font-medium leading-snug">
            Sealed until {opens}
          </p>
          <p className="truncate text-[13px] italic text-muted-foreground">
            from {entry.name?.trim() ? entry.name : "Anonymous"}
          </p>
        </div>
      </div>
    </div>
  );
}

function Wall() {
  const { username } = Route.useParams();
  const {
    fragment: sharedFragmentId,
    qa: sharedQaId,
    themePreview: initialThemePreview,
    previewAs: initialPreviewAs,
  } = Route.useSearch();
  // Theme preview v2: the address only opens the preview.
  // After that the picker swaps themes by message and this
  // wall repaints in place, with no reload and no scroll jump.
  const [liveThemePreview, setLiveThemePreview] = useState<string | undefined>(
    initialThemePreview,
  );
  const [livePreviewAs, setLivePreviewAs] = useState<ThemePreviewAs | undefined>(
    initialPreviewAs,
  );
  const themePreview = liveThemePreview;
  const previewAs = livePreviewAs;
  const [previewDragDx, setPreviewDragDx] = useState(0);
  const previewTouchRef = useRef<{
    x: number;
    y: number;
    at: number;
    axis: "undecided" | "horizontal" | "vertical";
    dx: number;
  } | null>(null);
  const suppressPreviewClickUntilRef = useRef(0);
  useEffect(() => {
    setLiveThemePreview(initialThemePreview);
    setLivePreviewAs(initialPreviewAs);
  }, [initialThemePreview, initialPreviewAs]);
  useEffect(() => {
    if (!initialThemePreview || window.parent === window) return;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.source !== window.parent) return;
      if (!isThemePreviewMessage(event.data)) return;
      if (event.data.type !== "set") return;
      if (!isThemeName(event.data.theme)) return;
      setLiveThemePreview(event.data.theme);
      setLivePreviewAs(event.data.previewAs);
    };
    window.addEventListener("message", onMessage);
    postThemePreviewMessage(window.parent, {
      source: THEME_PREVIEW_SOURCE,
      type: "ready",
    });
    return () => window.removeEventListener("message", onMessage);
  }, [initialThemePreview]);
  useEffect(() => {
    if (!initialThemePreview || !liveThemePreview || window.parent === window) return;
    postThemePreviewMessage(window.parent, {
      source: THEME_PREVIEW_SOURCE,
      type: "applied",
      theme: liveThemePreview,
      previewAs: livePreviewAs ?? "visitor",
    });
  }, [initialThemePreview, liveThemePreview, livePreviewAs]);
  const loaderData = Route.useLoaderData();
  const {
    profile: myProfile,
    user: sessionUser,
    initialised: sessionInitialised,
    profileStatus: sessionProfileStatus,
  } = useSession();
  const { setTheme } = useTheme();
  const formRef = useRef<HTMLDivElement>(null);
  const fragmentsRef = useRef<HTMLElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const footerRef = useRef<HTMLElement>(null);
  const [showPill, setShowPill] = useState(false);
  // Floating create entry dismissed for this browsing session
  // only; the footer band stays as the quiet backup. Starts
  // undismissed on server and client alike, then syncs from
  // storage in a layout effect: reading storage in the state
  // initializer made the first client render differ from the
  // server paint, which is a hydration mismatch and could
  // land the visitor on the error page as their first view.
  const [createDismissed, setCreateDismissed] = useState(false);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const scrolledForRef = useRef<string | null>(null);
  const themedFor = useRef<string | null>(null);
  const [serendipityOpen, setSerendipityOpen] = useState(false);
  const [tab, setTab] = useState<"board" | "ama" | "leaderboard">("board");
  const [openedSealedIds, setOpenedSealedIds] = useState<string[]>([]);
  const [justOpenedSealedIds, setJustOpenedSealedIds] = useState<string[]>([]);
  const [pgTab, setPgTab] = useState<ProfileGridTab>("grid");
  const [pgFavouritesOnly, setPgFavouritesOnly] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [reporting, setReporting] = useState(false);
  // Preview mode (the landing page's Preview wall button):
  // the wall renders exactly as itself, but the send box is
  // replaced with a claim invitation, so previewing never
  // collects a real fragment on the owner's wall. Same
  // hydration rule as above: off in the first render on
  // both sides, synced from the address before paint after
  // mount, with the boot script holding the send entries
  // invisible in the server paint meanwhile.
  const [previewMode, setPreviewMode] = useState(false);
  // This browser's remembered own wall, for holding the
  // visitor controls back while the session check settles.
  const [ownWallHint, setOwnWallHint] = useState<string | null>(null);
  useLayoutEffect(() => {
    try {
      setCreateDismissed(
        window.sessionStorage.getItem("fragments-create-dismissed") === "1",
      );
    } catch {
      /* storage unavailable: the entry simply stays */
    }
    setPreviewMode(
      new URLSearchParams(window.location.search).has("preview"),
    );
    // The hint only holds visitor controls while a session
    // could actually confirm ownership. Signed out, there
    // is nothing to wait for: the Create pill shows from
    // the first paint instead of popping in late once the
    // session check settles (30 Dec 2026).
    let hasStoredSession = false;
    try {
      for (let i = 0; i < window.localStorage.length; i++) {
        const key = window.localStorage.key(i);
        if (
          key?.startsWith("sb-") &&
          key.endsWith("-auth-token") &&
          window.localStorage.getItem(key)
        ) {
          hasStoredSession = true;
          break;
        }
      }
    } catch {
      /* storage unavailable: treat as signed out */
    }
    setOwnWallHint(
      hasStoredSession ? (readOwnWallHint()?.username ?? null) : null,
    );
  }, [username]);
  // Once preview mode is on, its paint hold has done its
  // job; the send entries are out of the render entirely.
  useLayoutEffect(() => {
    if (previewMode) document.documentElement.removeAttribute("data-preview");
  }, [previewMode]);
  // Non-critical reads (poll, quiz, capsules, reactions,
  // replies, questions, sealed) wait for an idle moment after
  // first paint, so the hero and fragments win the network.
  const [deferredReady, setDeferredReady] = useState(false);
  useEffect(() => {
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    };
    let done = false;
    const ready = () => { if (!done) { done = true; setDeferredReady(true); } };
    const t = setTimeout(ready, 600);
    const id = w.requestIdleCallback?.(ready, { timeout: 600 });
    return () => { clearTimeout(t); if (id !== undefined) window.cancelIdleCallback?.(id); };
  }, []);

  const { data: profile, isLoading: profileLoading, isError: profileError, refetch: refetchProfile } = useQuery({
    queryKey: ["profile", username],
    queryFn: () => fetchProfileByUsername(username),
    // Seeded by the loader: no second fetch, no loading card.
    initialData: loaderData?.profile ?? undefined,
    initialDataUpdatedAt: Date.now(),
    staleTime: 30_000,
    refetchOnMount: "always",
  });

  const profileId = profile?.id;
  // The theme this render wears: the previewed one inside
  // Manage wall, else the saved one. Everything below keys
  // off this, never profile.theme directly.
  const savedThemeName =
    profile && isThemeName(profile.theme) ? profile.theme : "moonlight";
  const wallThemeNameEarly =
    themePreview && isThemeName(themePreview) ? themePreview : savedThemeName;
  const themePreviewActive = Boolean(themePreview);
  const previewAsVisitor = themePreviewActive && previewAs !== "owner";
  // Paged wall reads (018): latest 50, Load more walks the
  // cursor. Search and Profile Grid favourites filter in the
  // database, so a viral wall never ships every fragment to
  // every visitor on every poll.
  const entriesQuery = useInfiniteQuery({
    queryKey: [
      "entries",
      profileId,
      wallThemeNameEarly === "profile-grid" && pgFavouritesOnly,
      wallThemeNameEarly !== "profile-grid",
      (profile?.featured_entry_ids ?? []).join(","),
    ],
    queryFn: ({ pageParam }) =>
      fetchEntriesPage(profileId!, {
        cursor: pageParam,
        featuredIds: profile?.featured_entry_ids ?? [],
        favouritesOnly:
          wallThemeNameEarly === "profile-grid" && pgFavouritesOnly,
        excludeFavorites: wallThemeNameEarly !== "profile-grid",
      }),
    initialPageParam: null as { created_at: string; id: string } | null,
    getNextPageParam: (last) => {
      if (!last.hasMore || last.entries.length === 0) return undefined;
      const tail = last.entries[last.entries.length - 1];
      return { created_at: tail.created_at, id: tail.id };
    },
    enabled: !!profileId,
    initialData:
      loaderData?.firstPage && loaderData.profile?.id === profileId
        ? { pages: [loaderData.firstPage], pageParams: [null] }
        : undefined,
    staleTime: 30_000,
  });
  const entries = entriesQuery.data?.pages.flatMap((pg) => pg.entries) ?? [];
  const entriesLoading = entriesQuery.isLoading;
  const entriesError = entriesQuery.isError;
  const refetch = entriesQuery.refetch;
  const { data: wallCounts = null } = useQuery({
    queryKey: ["wall-counts", profileId],
    queryFn: () => fetchWallCounts(profileId!),
    enabled: !!profileId,
    initialData:
      loaderData?.counts && loaderData.profile?.id === profileId
        ? loaderData.counts
        : undefined,
    staleTime: 30_000,
  });
  // Surprise me only earns its place on a wall with plenty to
  // draw from (Angelic, 31 Dec 2026): more than 20 fragments,
  // every theme. Below that the button is clutter.
  const fragmentTotal =
    wallCounts?.fragments ??
    entries.filter((e: Entry) => !e.is_private && e.is_visible).length;
  const showSurprise = fragmentTotal > 20;
  const { data: sealed = [], isLoading: sealedLoading, isError: sealedError, refetch: refetchSealed } = useQuery({
    queryKey: ["sealed", profileId],
    queryFn: () => fetchSealedEntries(profileId!),
    enabled: !!profileId && deferredReady,
  });
  // Owner only: due sealed fragments, pinned with an Open
  // button instead of buried by their original date. The
  // visitor preview never asks for these.
  const { data: sealedReadyServer = null, refetch: refetchSealedReady } = useQuery({
    queryKey: ["sealed-ready", profileId],
    queryFn: () => fetchOwnerSealedReadyEntries(profileId!),
    enabled:
      !!profileId && deferredReady && myProfile?.id === profileId && !previewAsVisitor,
  });
  useEffect(() => {
    setOpenedSealedIds(profileId ? readOpenedSealedIds(profileId) : []);
    setJustOpenedSealedIds([]);
  }, [profileId]);
  const questionsQuery = useInfiniteQuery({
    queryKey: ["questions", profileId],
    queryFn: ({ pageParam }) => fetchQuestionsPage(profileId!, pageParam),
    initialPageParam: null as { created_at: string; id: string } | null,
    getNextPageParam: (last) => {
      if (!last.hasMore || last.questions.length === 0) return undefined;
      const tail = last.questions[last.questions.length - 1];
      return { created_at: tail.created_at, id: tail.id };
    },
    enabled: !!profileId && deferredReady,
  });
  const questions =
    questionsQuery.data?.pages.flatMap((pg) => pg.questions) ?? [];
  const refetchQuestions = questionsQuery.refetch;
  const { data: latestPoll = null } = useQuery({
    queryKey: ["latest-poll", profileId],
    queryFn: () => fetchLatestPoll(profileId!).catch(() => null as Poll | null),
    enabled: !!profileId && deferredReady,
  });
  const { data: activeQuiz = null } = useQuery({
    queryKey: ["active-quiz", profileId],
    queryFn: () => fetchActiveQuiz(profileId!).catch(() => null as Quiz | null),
    enabled: !!profileId && deferredReady,
  });
  const { data: quizSummary, refetch: refetchQuizSummary } = useQuery({
    queryKey: ["quiz-summary", activeQuiz?.id],
    queryFn: () =>
      fetchQuizSummary(
        activeQuiz!.id,
        getVisitorId(),
        activeQuiz!.killer_question_id,
      ).catch(() => null),
    enabled: !!activeQuiz?.id,
  });
  const quizLeaderboard = quizSummary?.leaderboard ?? [];
  const { data: capsules = [], refetch: refetchCapsules } = useQuery({
    queryKey: ["capsules", profileId],
    queryFn: () => fetchCapsules(profileId!).catch(() => [] as Capsule[]),
    enabled: !!profileId && deferredReady,
  });
  const publicEntryIds = entries.map((e: Entry) => e.id);
  const { data: reactionsMap = new Map<string, ReactionCounts>(), refetch: refetchReactions } = useQuery({
    queryKey: ["reactions", profileId, publicEntryIds.join(",")],
    queryFn: () => fetchReactions(publicEntryIds, getVisitorId()).catch(() => new Map()),
    enabled: !!profileId && deferredReady && publicEntryIds.length > 0,
  });
  const { data: repliesMap = new Map<string, string>(), refetch: refetchReplies } = useQuery({
    queryKey: ["replies", profileId, publicEntryIds.join(",")],
    queryFn: () => fetchReplies(publicEntryIds).catch(() => new Map()),
    enabled: !!profileId && deferredReady && publicEntryIds.length > 0,
  });
  // Replied-to fragments for the Q/A tab, across the whole
  // wall, not just the loaded page of fragments.
  const { data: repliedFragments = [], refetch: refetchRepliedFragments } = useQuery({
    queryKey: ["replied-fragments", profileId],
    queryFn: () => fetchRepliedFragments(profileId!).catch(() => []),
    enabled: !!profileId && deferredReady,
  });
  const publicRepliedCount = repliedFragments.filter(repliedFragmentIsPublic).length;
  function openFragmentFromQa(entryId: string) {
    setTab("board");
    scrolledForRef.current = null;
    setHighlightId(entryId);
  }

  useEffect(() => {
    if (!profileId) return;
    const unsubEntries = subscribeToEntries(() => refetch(), profileId);
    const unsubQuestions = subscribeToQuestions(() => refetchQuestions(), profileId);
    return () => {
      unsubEntries();
      unsubQuestions();
    };
  }, [profileId, refetch, refetchQuestions]);

  // A wall wears its owner's theme. Visitors never change it — the
  // theme control in the header is the owner's alone.
  // The owner's signed view (sender names) is never in the
  // server paint; fetch it once the session says this is theirs.
  const ownerRefetchedFor = useRef<string | null>(null);
  useEffect(() => {
    if (
      profileId &&
      myProfile?.id === profileId &&
      ownerRefetchedFor.current !== profileId
    ) {
      ownerRefetchedFor.current = profileId;
      void refetch();
    }
  }, [profileId, myProfile?.id, refetch]);

  // Owner-pending: this browser remembers this wall as its
  // own, but the session check has not settled yet. Until it
  // does, visitor-only controls stay out of the render (and
  // the boot script already held them invisible in the
  // server paint), so the owner never watches Create your
  // wall, Report and the leave pill flash and vanish. The
  // hint grants nothing: owner actions still wait for the
  // confirmed profile, and a settled answer either way
  // lifts the hold at once.
  const sessionSettled =
    sessionInitialised &&
    (!sessionUser ||
      sessionProfileStatus === "found" ||
      sessionProfileStatus === "none" ||
      sessionProfileStatus === "error");
  const ownerConfirmed = Boolean(
    profile && myProfile && myProfile.id === profile.id,
  );
  const ownerPending = Boolean(
    profile &&
      ownWallHint &&
      ownWallHint.toLowerCase() === profile.username.toLowerCase() &&
      !ownerConfirmed &&
      !sessionSettled,
  );
  useLayoutEffect(() => {
    if (ownerPending) {
      document.documentElement.setAttribute("data-owner-pending", "1");
    } else {
      document.documentElement.removeAttribute("data-owner-pending");
    }
    return () =>
      document.documentElement.removeAttribute("data-owner-pending");
  }, [ownerPending]);

  // Theme before paint, not after: a layout effect on the
  // client, a plain effect while rendering on the server.
  const useIsomorphicLayoutEffect =
    typeof window !== "undefined" ? useLayoutEffect : useEffect;
  useIsomorphicLayoutEffect(() => {
    if (profile && themedFor.current !== `${profile.id}:${wallThemeNameEarly}`) {
      themedFor.current = `${profile.id}:${wallThemeNameEarly}`;
      const name = wallThemeNameEarly;
      if (!themePreviewActive) {
        try {
          window.localStorage.setItem(
            `fragments-wall-theme:${profile.username}`,
            name,
          );
        } catch {
          /* private mode: the wall still loads, just unremembered */
        }
      }
      const custom =
        name === CUSTOM_THEME_NAME ? parseCustomTheme(profile.custom_theme) : undefined;
      // A previewed theme wears itself as designed. Saved
      // tweaks belong to the saved theme and stay there;
      // only the fragment colour choice rides along where
      // the previewed theme offers it.
      const savedOverrides = parseThemeOverrides(profile.theme_overrides);
      const overrides =
        name === savedThemeName
          ? savedOverrides
          : savedOverrides?.fragmentPalette &&
              themeAllowsFragmentPalette(name)
            ? { fragmentPalette: savedOverrides.fragmentPalette }
            : null;
      setTheme(name, custom, overrides);
      applyThemeToDocument(name, custom, overrides);
    }
  }, [profile, setTheme, wallThemeNameEarly, savedThemeName, themePreviewActive]);

  // A wall with a wallpaper picture wears the picture instead of the
  // theme's background, and the words over it wear the owner's
  // picked text colour (white when nothing was picked). The effect
  // cleans up when the wall unmounts, so the picture never leaks
  // onto the next page.
  const wallpaperUrl = profile?.wallpaper_url ?? null;
  const wallpaperTextColor = profile?.wallpaper_text_color ?? null;
  const wallTheme = wallThemeNameEarly;
  useEffect(() => {
    // A full-look theme brings its own wallpaper; the owner's
    // picture steps aside for it and returns on any other theme.
    applyWallpaperForTheme(wallTheme, wallpaperUrl, wallpaperTextColor);
    return () => clearWallpaperImage();
  }, [wallTheme, wallpaperUrl, wallpaperTextColor]);

  // A shared quiz link (.../username#quiz) lands the visitor on the quiz card.
  // This effect sits up here with the other effects — never after the
  // loading early-returns below, or the hook count changes once the
  // profile loads and React throws error #310.
  useEffect(() => {
    if (window.location.hash !== "#quiz") return;
    document.getElementById("quiz")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [activeQuiz]);

  // A shared note link (.../username?fragment=<id> or ?qa=<id>,
  // older #fragment-<id> links too) lands on that note on the
  // owner's wall and rings it, the same ring a fresh send gets.
  // Only public notes carry a share link, and a private or
  // hidden id in a link simply finds nothing to ring.
  const permalinkForRef = useRef<string | null>(null);
  useEffect(() => {
    const hashId = window.location.hash.match(/^#fragment-([0-9a-f-]{36})$/i)?.[1];
    const id = sharedFragmentId ?? hashId;
    if (!id) return;
    if (permalinkForRef.current === id) return;
    if (!entries.some((e: Entry) => e.id === id && !e.is_private && e.is_visible)) return;
    permalinkForRef.current = id;
    setTab("board");
    scrolledForRef.current = null;
    setHighlightId(id);
  }, [entries, sharedFragmentId]);

  // A shared Q&A link opens the Q&A tab on the owner's wall,
  // scrolls to that question and rings it.
  const qaLinkForRef = useRef<string | null>(null);
  useEffect(() => {
    if (!sharedQaId) return;
    if (qaLinkForRef.current === sharedQaId) return;
    if (!questions.some((q) => q.id === sharedQaId && q.is_published)) return;
    qaLinkForRef.current = sharedQaId;
    setTab("ama");
    const timer = setTimeout(() => {
      const el = document.querySelector(`[data-qa-id="${sharedQaId}"]`);
      if (!el) return;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
      el.classList.add("fragment-just-sent");
      setTimeout(() => el.classList.remove("fragment-just-sent"), 3600);
    }, 350);
    return () => clearTimeout(timer);
  }, [questions, sharedQaId]);

  // The sticky leave-a-fragment pill, for long walls on a phone:
  // it appears once the hero has scrolled away, and steps aside
  // near the send form and the footer so it never covers either.
  // The form counts as near a little before it arrives, so the
  // pill is gone by the time the form is usable.
  useEffect(() => {
    const root = scrollRef.current;
    if (!root || !profileId) return;
    let pastHero = false;
    let formNear = false;
    let footerNear = false;
    const observer = new IntersectionObserver(
      (observed) => {
        for (const entry of observed) {
          if (entry.target === sentinelRef.current) {
            pastHero =
              !entry.isIntersecting &&
              entry.boundingClientRect.top < root.getBoundingClientRect().top;
          } else if (entry.target === formRef.current) {
            formNear = entry.isIntersecting;
          } else if (entry.target === footerRef.current) {
            footerNear = entry.isIntersecting;
          }
        }
        setShowPill(pastHero && !formNear && !footerNear);
      },
      { root, rootMargin: "0px 0px 120px 0px" },
    );
    for (const el of [sentinelRef.current, formRef.current, footerRef.current]) {
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [profileId, tab]);

  // The send moment: once the refreshed wall holds the fragment
  // that was just sent, scroll to it and ring it briefly. The
  // ring itself is one theme-neutral outline in styles.css, and
  // reduced motion gets an instant scroll and a still ring.
  useEffect(() => {
    if (!highlightId) return;
    const el = document.querySelector(`[data-fragment-id="${highlightId}"]`);
    if (el && scrolledForRef.current !== highlightId) {
      scrolledForRef.current = highlightId;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
    }
    const timer = setTimeout(() => setHighlightId(null), 3600);
    return () => clearTimeout(timer);
  }, [highlightId, entries]);

  if (profileLoading) {
    // Rare now (the loader seeds the profile), but when it
    // happens the wall arrives as itself: hero and card shapes
    // in this wall's remembered theme colours, set on the
    // document before paint by the boot script. No white card,
    // no words, nothing to read while waiting.
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label={`Opening @${username}'s wall`}
        className="wall-page h-[100dvh] max-h-[100dvh] overflow-hidden bg-background text-foreground"
      >
        <div className="mx-auto w-full max-w-6xl px-4 pt-10 sm:px-6">
          <div className="flex flex-col items-center gap-3">
            <div aria-hidden className="h-9 w-56 max-w-[70vw] animate-pulse rounded-full bg-muted-foreground/15" />
            <div aria-hidden className="h-4 w-40 max-w-[50vw] animate-pulse rounded-full bg-muted-foreground/15" />
            <div aria-hidden className="mt-2 h-11 w-64 max-w-[80vw] animate-pulse rounded-full bg-primary/50" />
          </div>
          <div className="mt-10 columns-1 gap-4 sm:columns-2 lg:columns-3">
            {[150, 210, 120, 180, 140, 200].map((h, i) => (
              <div
                key={i}
                aria-hidden
                className="glass mb-4 break-inside-avoid animate-pulse bg-muted-foreground/10 rounded-[var(--card-radius)]"
                style={{ height: h, animationDelay: `${i * 90}ms` }}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (profileError && !profile) {
    // A failed fetch is not an unclaimed name. Say so, and offer
    // the retry instead of inviting someone to claim a wall that
    // may already be loved.
    return (
      <div className="flex h-[100dvh] max-h-[100dvh] items-center justify-center overflow-hidden bg-background px-6 text-foreground">
        <div className="glass max-w-md rounded-4xl p-10 text-center text-card-foreground">
          <h1 className="font-serif text-4xl">This wall could not load</h1>
          <p className="mt-3 text-muted-foreground">
            Something went wrong reaching @{username}&rsquo;s wall.
            It may be your connection. The wall itself is fine.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => void refetchProfile()}
              className="inline-flex min-h-11 items-center rounded-full bg-primary px-6 font-medium text-primary-foreground transition hover:opacity-90"
            >
              Try again
            </button>
            <Link
              to="/"
              className="inline-flex min-h-11 items-center rounded-full border border-border bg-card/40 px-6 font-medium backdrop-blur transition hover:bg-card/70"
            >
              Go home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="flex h-[100dvh] max-h-[100dvh] items-center justify-center overflow-hidden px-6">
        <div className="glass max-w-md rounded-4xl p-10 text-center text-card-foreground">
          <h1 className="font-serif text-4xl">No wall here yet</h1>
          <p className="mt-3 text-muted-foreground">
            Nobody has claimed @{username} yet.
            {USERNAME_RE.test(username) ? " It could be yours." : ""}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              to="/signup"
              className="rounded-full bg-primary px-6 py-2.5 font-medium text-primary-foreground transition hover:opacity-90"
            >
              Claim this name
            </Link>
            <Link
              to="/"
              className="rounded-full border border-border bg-card/40 px-6 py-2.5 font-medium backdrop-blur transition hover:bg-card/70"
            >
              Go home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const actualIsOwner = myProfile?.id === profile.id;
  // Inside a Manage wall theme preview, Visitor view means
  // visitor: no Manage buttons, no private fragments, the
  // real Leave button. Owner view is the owner's real wall.
  const isOwner = actualIsOwner && !previewAsVisitor;
  // Preview only binds visitors: the owner opening their own
  // wall with ?preview=1 still gets their real wall.
  const isPreviewVisitor = previewMode && !actualIsOwner;
  const isProfileGrid = wallThemeNameEarly === "profile-grid";
  const isSimplicity = wallThemeNameEarly === "simplicity" || wallThemeNameEarly === "simple-white";
  const isSimpleWhite = wallThemeNameEarly === "simple-white";
  const isAlien = wallThemeNameEarly === "alien" || wallThemeNameEarly === "ufo";
  const isPost = wallThemeNameEarly === "fragments-post";
  // Mascot and editorial family (31 Dec 2026): fixed scenes,
  // no decorations, no picture controls, same wall below.
  const MASCOT_THEMES = [
    "fragments-reef",
    "fragments-garden",
    "fragments-desk",
    "fragments-bakery",
    "fragments-camp",
  ];
  const isMascot = MASCOT_THEMES.includes(wallThemeNameEarly);
  const isRecords = wallThemeNameEarly === "fragments-records";
  const isTimes = wallThemeNameEarly === "fragments-times";
  const isScene = isPost || isMascot || isRecords || isTimes;
  const sceneHeading =
    wallThemeNameEarly === "fragments-reef"
      ? "Drops"
      : wallThemeNameEarly === "fragments-garden"
        ? "Petals"
        : wallThemeNameEarly === "fragments-desk"
          ? "Notes"
          : wallThemeNameEarly === "fragments-bakery"
            ? "Treats"
            : wallThemeNameEarly === "fragments-camp"
              ? "Stories"
              : isRecords
                ? "Tracks"
                : isTimes
                  ? "Letters"
                  : "Letters";
  // Parsed once and handed to every header variant. Simple
  // Black and Instagram used to get none, so their owners'
  // Find me elsewhere links never showed (30 Dec 2026).
  const wallSocialLinks = showSection(profile.sections, "social")
    ? parseSocialLinks(profile.social_links)
    : [];
  const reactionsEnabled = profile.reactions_enabled ?? true;
  const ownerName = profile.display_name.trim() || profile.username;

  if (profile.suspended && !actualIsOwner && !myProfile?.is_platform_admin) {
    return (
      <div className="flex h-[100dvh] max-h-[100dvh] items-center justify-center overflow-hidden px-6">
        <div className="glass max-w-md rounded-4xl p-10 text-center text-card-foreground">
          <h1 className="font-serif text-4xl">This wall is unavailable</h1>
          <p className="mt-3 text-muted-foreground">
            @{profile.username} cannot be visited right now.
          </p>
          <Link
            to="/"
            className="mt-6 inline-block rounded-full bg-primary px-6 py-2.5 font-medium text-primary-foreground transition hover:opacity-90"
          >
            Go home
          </Link>
        </div>
      </div>
    );
  }

  const publicFragments = entries
    .filter((e: Entry) => !e.is_private && (isOwner || e.is_visible))
    // Featured fragments lead the wall, in the order picked.
    .sort((a: Entry, b: Entry) => {
      const rank = (id: string) => {
        const i = (profile.featured_entry_ids ?? []).indexOf(id);
        return i === -1 ? 100 : i;
      };
      return rank(a.id) - rank(b.id);
    });

  // Favorites have their own strip and See all shelf, so
  // Latest leaves public kept cards out. The database does
  // this in pagination after migration 034; this filter
  // keeps the same promise before it runs. Hidden kept
  // fragments stay here for the owner, dimmed as before.
  const shownFragments =
    wallThemeNameEarly === "profile-grid"
      ? publicFragments
      : publicFragments.filter(
          (e: Entry) => !(e.is_favorite && e.is_visible && !e.is_private),
        );
  const latestTotal = wallCounts
    ? Math.max(0, wallCounts.fragments - (wallCounts.favorites ?? 0))
    : null;
  const sealedReadyById = new Map<string, Entry>();
  for (const entry of sealedReadyServer ?? entries) {
    if (isSealedReady(entry)) sealedReadyById.set(entry.id, entry);
  }
  const sealedReady = isOwner
    ? [...sealedReadyById.values()]
        .filter(
          (entry) =>
            justOpenedSealedIds.includes(entry.id) ||
            !openedSealedIds.includes(entry.id),
        )
        .sort(
          (a, b) =>
            new Date(a.reveal_date ?? 0).getTime() -
            new Date(b.reveal_date ?? 0).getTime(),
        )
    : [];
  async function openSealedReady(entry: Entry) {
    setJustOpenedSealedIds((ids) =>
      ids.includes(entry.id) ? ids : [...ids, entry.id],
    );
    setOpenedSealedIds((ids) =>
      ids.includes(entry.id) ? ids : [...ids, entry.id],
    );
    await markSealedOpened(profileId!, entry.id);
    void refetchSealedReady();
  }

  const qaOn = showSection(profile.sections, "qa");
  // The leaderboard gets its own tab: the quiz card stays in the
  // wall flow, in your face, and the board lives here, where a
  // long list has room. The tab only shows while a quiz is live
  // and its board is public — or to the wall's owner.
  const showLeaderboardTab =
    !!activeQuiz &&
    showSection(profile.sections, "quiz") &&
    (activeQuiz.leaderboard_public || isOwner);
  const effectiveTab =
    (tab === "ama" && !qaOn) || (tab === "leaderboard" && !showLeaderboardTab)
      ? "board"
      : tab;

  async function toggleFeatured(entryId: string) {
    const current = profile!.featured_entry_ids ?? [];
    const removing = current.includes(entryId);
    if (!removing && current.length >= 5) {
      toast.error("You can feature up to 5 fragments. Unfeature one first.");
      return;
    }
    const next = removing
      ? current.filter((id) => id !== entryId)
      : [...current, entryId];
    try {
      await updateProfile(profile!.id, {
        featured_entry_ids: next,
        featured_entry_id: next[0] ?? null,
      });
      toast.success(
        removing
          ? "Featured fragment removed"
          : `Fragment featured on your wall (${next.length} of 5)`,
      );
      refetchProfile();
    } catch {
      toast.error("Could not change the featured fragment");
    }
  }

  // The wall's decorations: the owner's overrides win, else the
  // theme's own defaults.
  const wallThemeName = wallThemeNameEarly;
  const isTimeline = wallThemeName === "timeline";
  // Decorations only where invited: Twitter, Simple Black,
  // Simple White, and the classic colour walls. Every fixed
  // look wears its own scene with nothing drifting over the
  // words, buttons or cards (31 Dec 2026 screenshot review).
  const decorationsInvited =
    isTimeline ||
    isSimplicity ||
    !themeDef(wallThemeName)?.fullLook;
  const wallDecorations = !decorationsInvited
    ? []
    : wallThemeName === savedThemeName
      ? (parseThemeOverrides(profile.theme_overrides)?.decorations ??
        themeDef(wallThemeName)?.decorations ??
        [])
      : (themeDef(wallThemeName)?.decorations ?? []);

  function scrollToForm() {
    setTab("board");
    setPgTab("grid");
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
  }

  // Study Panel's side rail is real navigation, not decoration
  // (29 Dec 2026): its sewing buttons scroll to the fragments,
  // switch to Q&A, scroll to the send box, and copy the wall link.
  // Gate sits top-right. The rail only renders
  // on that theme; every other wall is untouched.
  function scrollToFragments() {
    setTab("board");
    setTimeout(
      () => fragmentsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
      50,
    );
  }

  async function shareWall() {
    try {
      const done = await shareOrCopyLink(
        wallShareUrl(profile!.username),
        `${ownerName} on Fragments`,
      );
      if (done === "copied") toast.success("Wall link copied");
    } catch {
      toast.error("Could not copy the link");
    }
  }

  async function submitReport() {
    setReporting(true);
    try {
      await reportWall(profile!.id, reportReason.trim() || null);
      toast.success("Reported. Thank you for flagging it.");
      setReportOpen(false);
      setReportReason("");
    } catch {
      toast.error("Could not send the report");
    } finally {
      setReporting(false);
    }
  }

  // A fragment just landed: refresh the wall now instead of
  // leaving the sender waiting for the 60 second poll, and if
  // theirs is on the public wall, take them to it. Sealed,
  // private and waiting-for-approval fragments are not on the
  // wall to scroll to; their toast already said so honestly.
  async function handleSent(info: SentInfo) {
    if (info.kind === "question") {
      // Safe questions post themselves, so take the asker to
      // theirs waiting in Q&A. A safety-held question is not
      // in the refreshed list, and then nothing moves: it is
      // private with the owner, exactly as it should be.
      const result = await refetchQuestions();
      const mine = result.data?.pages
        .flatMap((pg) => pg.questions)
        .find((q) => q.id === info.questionId && q.is_published);
      if (!mine) return;
      setDeferredReady(true);
      setTab("ama");
      setTimeout(() => {
        const el = document.querySelector(`[data-qa-id="${mine.id}"]`);
        if (!el) return;
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
        el.classList.add("fragment-just-sent");
        setTimeout(() => el.classList.remove("fragment-just-sent"), 3600);
      }, 350);
      return;
    }
    if (info.kind !== "fragment") return;
    const [result] = await Promise.all([refetch(), refetchSealed()]);
    if (!info.visibleOnWall || !info.entryId) return;
    scrolledForRef.current = null;
    setHighlightId(info.entryId);
    if (!result.data?.pages.some((pg) => pg.entries.some((e) => e.id === info.entryId))) {
      // Not in the refreshed list yet: ask once more shortly,
      // the highlight effect scrolls when it appears.
      setTimeout(() => void refetch(), 700);
    }
  }


  // Swipe anywhere on the wall to try the next theme, while
  // vertical scrolling stays the wall's own. The root allows
  // vertical pan only in preview, so a sideways drag reaches
  // these handlers instead of becoming browser overscroll.
  // Text fields, dialogs and sideways-scrolling rows keep
  // their own gestures.
  function previewGestureBlocked(target: EventTarget | null) {
    if (!(target instanceof Element)) return true;
    if (
      target.closest(
        'input, textarea, select, [contenteditable="true"], [role="dialog"], [data-no-theme-swipe]',
      )
    ) {
      return true;
    }
    let el: Element | null = target;
    while (el && el !== scrollRef.current) {
      if (el instanceof HTMLElement && el.scrollWidth > el.clientWidth + 4) {
        const overflowX = window.getComputedStyle(el).overflowX;
        if (overflowX === "auto" || overflowX === "scroll") return true;
      }
      el = el.parentElement;
    }
    return false;
  }
  function beginPreviewSwipe(x: number, y: number, target: EventTarget | null) {
    if (!themePreviewActive || window.parent === window) return;
    if (previewGestureBlocked(target)) return;
    previewTouchRef.current = {
      x,
      y,
      at: performance.now(),
      axis: "undecided",
      dx: 0,
    };
  }
  function movePreviewSwipe(x: number, y: number) {
    const touch = previewTouchRef.current;
    if (!touch) return;
    const dx = x - touch.x;
    const dy = y - touch.y;
    if (touch.axis === "undecided") {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 12) return;
      touch.axis =
        Math.abs(dx) > Math.abs(dy) * 1.25 ? "horizontal" : "vertical";
    }
    if (touch.axis !== "horizontal") return;
    touch.dx = dx;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setPreviewDragDx(reduced ? 0 : Math.max(-120, Math.min(120, dx)));
    postThemePreviewMessage(window.parent, {
      source: THEME_PREVIEW_SOURCE,
      type: "drag",
      dx,
    });
  }
  function endPreviewSwipe() {
    const touch = previewTouchRef.current;
    previewTouchRef.current = null;
    setPreviewDragDx(0);
    if (!touch || touch.axis !== "horizontal") return;
    postThemePreviewMessage(window.parent, {
      source: THEME_PREVIEW_SOURCE,
      type: "drag",
      dx: 0,
    });
    const elapsed = Math.max(1, performance.now() - touch.at);
    const velocity = Math.abs(touch.dx) / elapsed;
    if (Math.abs(touch.dx) > 56 || (Math.abs(touch.dx) > 28 && velocity > 0.45)) {
      suppressPreviewClickUntilRef.current = performance.now() + 350;
      postThemePreviewMessage(window.parent, {
        source: THEME_PREVIEW_SOURCE,
        type: "step",
        dir: touch.dx < 0 ? 1 : -1,
      });
    }
  }

  return (
    <div
      className="wall-page flex h-[100dvh] max-h-[100dvh] flex-col overflow-hidden [overscroll-behavior:none]"
      style={themePreviewActive ? { touchAction: "pan-y pinch-zoom" } : undefined}
      onTouchStart={(e) => {
        if (e.touches.length === 1) {
          beginPreviewSwipe(e.touches[0].clientX, e.touches[0].clientY, e.target);
        }
      }}
      onTouchMove={(e) => {
        if (e.touches.length === 1) {
          movePreviewSwipe(e.touches[0].clientX, e.touches[0].clientY);
        }
      }}
      onTouchEnd={endPreviewSwipe}
      onTouchCancel={endPreviewSwipe}
      onPointerDown={(e) => {
        if (e.pointerType === "mouse" && e.button === 0) {
          beginPreviewSwipe(e.clientX, e.clientY, e.target);
        }
      }}
      onPointerMove={(e) => {
        if (e.pointerType === "mouse" && previewTouchRef.current) {
          movePreviewSwipe(e.clientX, e.clientY);
        }
      }}
      onPointerUp={(e) => {
        if (e.pointerType === "mouse") endPreviewSwipe();
      }}
      onPointerCancel={(e) => {
        if (e.pointerType === "mouse") endPreviewSwipe();
      }}
      onClickCapture={(e) => {
        if (performance.now() < suppressPreviewClickUntilRef.current) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
    >
      <WallDecorations decorations={wallDecorations} />
      {/* One scroll area for the whole wall: hero, fragments and
          footer move together. With the hero and footer pinned
          outside the scroller, a tall hero left only a narrow
          strip that scrolled and the wall felt stuck (29 Dec 2026). */}
      {wallThemeName === "study-panel" && (
        <nav className="study-side-nav" aria-label="Wall">
          <span className="study-side-initial" aria-hidden>
            {ownerName.charAt(0).toUpperCase()}
          </span>
          <button type="button" onClick={scrollToFragments} aria-label="Fragments">
            <span className="study-button study-button-red" aria-hidden />
            <span className="study-side-label">Fragments</span>
          </button>
          {qaOn && (
            <button type="button" onClick={() => { setDeferredReady(true); setTab("ama"); }} aria-label="Q&A">
              <span className="study-button study-button-blue" aria-hidden />
              <span className="study-side-label">Q&amp;A</span>
            </button>
          )}
          {!isPreviewVisitor && (
            <button type="button" onClick={scrollToForm} aria-label="Leave a fragment" className="preview-hide">
              <span className="study-button study-button-pink" aria-hidden />
              <span className="study-side-label">Leave</span>
            </button>
          )}
          <button type="button" onClick={shareWall} aria-label="Share wall">
            <span className="study-button study-button-teal" aria-hidden />
            <span className="study-side-label">Share</span>
          </button>
        </nav>
      )}

      <div
        ref={scrollRef}
        className="relative min-h-0 flex-1 overflow-y-auto [overscroll-behavior:contain]"
        style={
          themePreviewActive
            ? {
                transform: `translateX(${previewDragDx * 0.32}px)`,
                transition:
                  previewDragDx === 0 ? "transform 180ms ease-out" : "none",
              }
            : undefined
        }
      >
      {isMascot || isRecords || isTimes ? (
        (() => {
          const sceneProps = {
            displayName: profile.display_name,
            username: profile.username,
            isOwner: isOwner || (ownerPending && !previewAsVisitor),
            bio: profile.bio,
            fragmentCount:
              wallCounts?.fragments ??
              entries.filter((e: Entry) => !e.is_private && e.is_visible).length,
            currentlyLabel: profile.currently_label,
            currentlyText: profile.currently_text,
            socialLinks: wallSocialLinks,
            myUsername: myProfile?.username ?? null,
            previewMode: isPreviewVisitor,
            onBegin: scrollToForm,
            onSerendipity: showSurprise ? () => setSerendipityOpen(true) : undefined,
            onShare: shareWall,
          };
          // Real fragments for the track list and letters box:
          // visible, not private, not still sealed, and a
          // sender name only when the sender signed it.
          const editorialFragments = publicFragments
            .filter(
              (e: Entry) =>
                e.is_visible &&
                !e.is_private &&
                !(e.reveal_date && new Date(e.reveal_date).getTime() > Date.now()) &&
                e.message.trim().length > 0,
            )
            .map((e: Entry) => ({
              id: e.id,
              message: e.message.trim(),
              sender:
                !e.sender_hidden && e.name?.trim() ? e.name.trim() : "anonymous",
            }));
          return isMascot ? (
            <MascotHeader theme={wallThemeName as MascotTheme} {...sceneProps} />
          ) : isRecords ? (
            <RecordsHeader {...sceneProps} fragments={editorialFragments} />
          ) : (
            <TimesHeader {...sceneProps} fragments={editorialFragments} />
          );
        })()
      ) : isPost ? (
        <FragmentsPostHeader
          displayName={profile.display_name}
          username={profile.username}
          isOwner={isOwner || (ownerPending && !previewAsVisitor)}
          bio={profile.bio}
          fragmentCount={
            wallCounts?.fragments ??
            entries.filter((e: Entry) => !e.is_private && e.is_visible).length
          }
          currentlyLabel={profile.currently_label}
          currentlyText={profile.currently_text}
          socialLinks={wallSocialLinks}
          myUsername={myProfile?.username ?? null}
          previewMode={isPreviewVisitor}
          onBegin={scrollToForm}
          onSerendipity={showSurprise ? () => setSerendipityOpen(true) : undefined}
          onShare={shareWall}
        />
      ) : isAlien ? (
        <AlienHeader
          variant={wallThemeName === "ufo" ? "ufo" : "alien"}
          displayName={profile.display_name}
          username={profile.username}
          isOwner={isOwner || (ownerPending && !previewAsVisitor)}
          bio={profile.bio}
          currentlyLabel={profile.currently_label}
          currentlyText={profile.currently_text}
          socialLinks={wallSocialLinks}
          avatarUrl={
            profile.timeline_avatar_url &&
            profile.timeline_avatar_url !== DEFAULT_AVATAR_URL &&
            isAvatarUrl(profile.timeline_avatar_url)
              ? profile.timeline_avatar_url
              : null
          }
          myUsername={myProfile?.username ?? null}
          previewMode={isPreviewVisitor}
          onBegin={scrollToForm}
          onSerendipity={showSurprise ? () => setSerendipityOpen(true) : undefined}
          onShare={shareWall}
        />
      ) : isSimplicity ? (
        <SimplicityHeader
          displayName={profile.display_name}
          username={profile.username}
          isOwner={isOwner || (ownerPending && !previewAsVisitor)}
          bio={profile.bio}
          currentlyLabel={profile.currently_label}
          currentlyText={profile.currently_text}
          socialLinks={wallSocialLinks}
          avatarUrl={
            profile.timeline_avatar_url && isAvatarUrl(profile.timeline_avatar_url)
              ? profile.timeline_avatar_url
              : null
          }
          myUsername={myProfile?.username ?? null}
          previewMode={isPreviewVisitor}
          onBegin={scrollToForm}
          onShare={shareWall}
        />
      ) : isProfileGrid ? (
        <ProfileGridHeader
          displayName={profile.display_name}
          username={profile.username}
          isOwner={isOwner || (ownerPending && !previewAsVisitor)}
          bio={profile.bio}
          socialLinks={wallSocialLinks}
          customPrompt={profile.custom_prompt}
          currentlyLabel={profile.currently_label}
          currentlyText={profile.currently_text}
          avatarUrl={
            profile.timeline_avatar_url && isAvatarUrl(profile.timeline_avatar_url)
              ? profile.timeline_avatar_url
              : null
          }
          stats={{
            fragments:
              wallCounts?.fragments ??
              entries.filter((e: Entry) => !e.is_private && e.is_visible).length,
            qa:
              (wallCounts?.qa ??
                questions.filter(
                  (q) => q.is_published && !q.safety_flag && !q.owner_hidden,
                ).length) +
              publicRepliedCount,
          }}
          favouritesOnly={pgFavouritesOnly}
          onToggleFavourites={() => {
            setPgFavouritesOnly(!pgFavouritesOnly);
            setPgTab("grid");
          }}
          onBegin={scrollToForm}
          onSerendipity={showSurprise ? () => setSerendipityOpen(true) : undefined}
          onShare={shareWall}
          onCopyLink={async () => {
            try {
              await navigator.clipboard.writeText(
                wallShareUrl(profile.username),
              );
              toast.success("Wall link copied");
            } catch {
              toast.error("Copy failed, long-press the link instead");
            }
          }}
          onReport={() => setReportOpen(true)}
          previewMode={isPreviewVisitor}
        />
      ) : (
      <Hero
        displayName={profile.display_name}
        username={profile.username}
        isOwner={isOwner || (ownerPending && !previewAsVisitor)}
        onBegin={scrollToForm}
        onSerendipity={showSurprise ? () => setSerendipityOpen(true) : undefined}
        isTimeline={isTimeline}
        hideFragmentCount={wallThemeName === "tech-terminal"}
        onShareProfile={shareWall}
        previewMode={isPreviewVisitor}
        myUsername={myProfile?.username ?? null}
        bio={profile.bio}
        currentlyLabel={profile.currently_label}
        currentlyText={profile.currently_text}
        timelineBannerUrl={
          wallThemeName === "timeline" &&
          profile.timeline_banner_url &&
          (profile.timeline_banner_url.startsWith("preset:") ||
            isWallpaperUrl(profile.timeline_banner_url))
            ? profile.timeline_banner_url
            : null
        }
        timelineAvatarUrl={
          wallThemeName === "timeline" &&
          profile.timeline_avatar_url &&
          isAvatarUrl(profile.timeline_avatar_url)
            ? profile.timeline_avatar_url
            : null
        }
        stats={{
          fragments:
            wallCounts?.fragments ??
            entries.filter((e: Entry) => !e.is_private && e.is_visible).length,
          sealed: wallCounts?.sealed ?? sealed.length,
        }}
        socialLinks={wallSocialLinks}
      />
      )}
      {/* Past this line the hero has scrolled away, which is when
          the sticky leave-a-fragment pill earns its place. */}
      <div ref={sentinelRef} aria-hidden className="h-px" />

      <SerendipityModal
        open={serendipityOpen}
        onOpenChange={setSerendipityOpen}
        profileId={profile.id}
      />

      {isPreviewVisitor && (
        <div className="visitor-only mx-auto w-full max-w-6xl px-4 pt-4 sm:px-6">
          {/* Words only here: the create invitation sits where
              the send box would be, and again in the footer.
              A third copy in this banner was repetition. */}
          <div className="glass rounded-3xl px-5 py-4">
            <p className="text-sm">
              <span className="font-semibold">You are previewing a wall.</span>{" "}
              <span className="text-muted-foreground">
                This is @{profile.username}'s real wall, and sending is off
                while you look around.
              </span>
            </p>
          </div>
        </div>
      )}

      <main ref={fragmentsRef} className={isProfileGrid ? "mx-auto w-full max-w-[680px] px-0 pb-24 pt-0" : isSimplicity || isAlien || isScene ? "mx-auto w-full max-w-[680px] px-4 pb-24 pt-5" : "mx-auto w-full max-w-6xl px-4 pb-24 pt-4 sm:px-6 sm:py-7"}>
        <div className={isProfileGrid ? "hidden" : isTimeline || isSimplicity || isAlien || isScene ? "mb-3 flex justify-start" : "mb-6 flex justify-center"}>
          <div
            role="tablist"
            aria-label="Wall sections"
            className="wall-tabs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={effectiveTab === "board"}
              onClick={() => setTab("board")}
              className={`wall-tab ${effectiveTab === "board" ? "is-active" : ""}`}
            >
              Fragments
            </button>
            {qaOn && (
              <button
                type="button"
                role="tab"
                aria-selected={effectiveTab === "ama"}
                onClick={() => { setDeferredReady(true); setTab("ama"); }}
                className={`wall-tab ${effectiveTab === "ama" ? "is-active" : ""}`}
              >
                <MessageCircleQuestion className="h-4 w-4" aria-hidden />
                Q&A
              </button>
            )}
            {showLeaderboardTab && (
              <button
                type="button"
                role="tab"
                aria-selected={effectiveTab === "leaderboard"}
                onClick={() => setTab("leaderboard")}
                className={`wall-tab ${effectiveTab === "leaderboard" ? "is-active" : ""}`}
              >
                <Trophy className="h-4 w-4" aria-hidden />
                Leaderboard
              </button>
            )}
          </div>
        </div>

        {effectiveTab === "board" ? (
          <>
            {sealedReady.map((entry) => (
              <SealedReadyCard
                key={entry.id}
                entry={entry}
                onOpen={(opened) => void openSealedReady(opened)}
              />
            ))}
            {!isProfileGrid && (
              <FavoritesStrip
                profileId={profile.id}
                ownerName={ownerName}
                wallUsername={profile.username}
                wallTheme={wallThemeName}
                customTheme={parseCustomTheme(profile.custom_theme)}
                featuredIds={profile.featured_entry_ids ?? []}
                isOwner={isOwner}
                reactionsEnabled={reactionsEnabled}
                highlightedId={highlightId}
                onChanged={() => {
                  void refetch();
                  void refetchReactions();
                  void refetchReplies();
                  void refetchRepliedFragments();
                }}
              />
            )}
            {isProfileGrid && (
              <ProfileGridBody
                tab={pgTab}
                onTab={setPgTab}
                entries={shownFragments}
                sealed={showSection(profile.sections, "sealed") ? sealed : []}
                answeredQuestions={
                  qaOn
                    ? questions.filter(
                        (q) =>
                          q.is_published && !q.safety_flag && !q.owner_hidden,
                      )
                    : []
                }
                poll={showSection(profile.sections, "poll") ? latestPoll : null}
                quiz={showSection(profile.sections, "quiz") ? activeQuiz : null}
                reactionsMap={reactionsMap}
                repliesMap={repliesMap}
                reactionsEnabled={reactionsEnabled}
                favouritesOnly={pgFavouritesOnly}
                isOwner={isOwner}
                ownerName={ownerName}
                onReacted={() => {
                  refetchReactions();
                  refetchReplies();
                  refetchRepliedFragments();
                }}
                onChanged={() => void refetch()}
                qaNode={
                  <QASection
                    questions={questions}
                    repliedFragments={repliedFragments}
                    onOpenFragment={openFragmentFromQa}
                    isOwner={isOwner}
                    ownerName={ownerName}
                              wallUsername={profile.username}
                    wallTheme={wallThemeName}
                    customTheme={parseCustomTheme(profile.custom_theme)}
                    previewMode={isPreviewVisitor}
                  />
                }
                pollNode={
                  latestPoll ? (
                    <PollCard poll={latestPoll} visitorId={getVisitorId()} />
                  ) : null
                }
                quizNode={
                  activeQuiz ? (
                    <QuizCard
                      quiz={activeQuiz}
                      visitorId={getVisitorId()}
                      wallUsername={profile.username}
                      ownerName={profile.display_name}
                      wallTheme={wallThemeName}
                      customTheme={parseCustomTheme(profile.custom_theme)}
                      isOwner={isOwner}
                      onShowLeaderboard={() => {
                        refetchQuizSummary();
                        setTab("leaderboard");
                      }}
                    />
                  ) : null
                }
              />
            )}
            {isProfileGrid && entriesQuery.hasNextPage && (
              <div className="mb-10 px-4 text-center">
                <p className="mb-3 text-[13px] text-white/70">
                  Showing {shownFragments.length}
                  {wallCounts && !pgFavouritesOnly
                    ? ` of ${wallCounts.fragments}`
                    : ""}{" "}
                  fragments. Older ones are below.
                </p>
                <button
                  type="button"
                  disabled={entriesQuery.isFetchingNextPage}
                  onClick={() => void entriesQuery.fetchNextPage()}
                  className="min-h-11 rounded-full border border-white/25 bg-white/10 px-6 text-sm font-medium text-white transition hover:bg-white/20 disabled:opacity-60"
                >
                  {entriesQuery.isFetchingNextPage ? "Loading…" : "Load more fragments"}
                </button>
              </div>
            )}
            {!isProfileGrid && (
              <>
            {latestPoll && showSection(profile.sections, "poll") && (
              <div className="mx-auto mb-6 max-w-2xl">
                <PollCard poll={latestPoll} visitorId={getVisitorId()} />
              </div>
            )}

            {activeQuiz && showSection(profile.sections, "quiz") && (
              <div id="quiz" className="mx-auto mb-6 max-w-2xl">
                <QuizCard
                  quiz={activeQuiz}
                  visitorId={getVisitorId()}
                  wallUsername={profile.username}
                  ownerName={profile.display_name}
                  wallTheme={wallThemeName}
                  customTheme={parseCustomTheme(profile.custom_theme)}
                  isOwner={isOwner}
                  onShowLeaderboard={() => {
                    // Fresh board before the player sees it — the
                    // attempts query caches, so ask for the latest.
                    refetchQuizSummary();
                    setTab("leaderboard");
                  }}
                />
              </div>
            )}

            {profile.qotd?.trim() && (
              <div className="frag-card glass mx-auto mb-6 max-w-2xl rounded-[var(--card-radius)] p-6 text-center sm:p-7">
                <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
                  Question of the day
                </p>
                <p className="mt-3 font-serif text-2xl leading-snug">{profile.qotd}</p>
                <p className="mt-2 text-sm text-muted-foreground">
                  Answer it below, as a fragment.
                </p>
              </div>
            )}

            {(entriesError || sealedError) && (
              <div
                role="alert"
                className="frag-card glass mx-auto mb-6 max-w-md rounded-[var(--card-radius)] p-6 text-center"
              >
                <p className="font-serif text-2xl leading-snug">
                  The fragments could not load
                </p>
                <p className="mt-2 text-sm text-muted-foreground">
                  {shownFragments.length > 0 || sealed.length > 0
                    ? "What you see below may be missing the newest pieces."
                    : "This wall is not empty, we just could not reach its fragments. It may be your connection."}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    void refetch();
                    void refetchSealed();
                  }}
                  className="mt-4 inline-flex min-h-11 items-center rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground transition hover:opacity-90"
                >
                  Try again
                </button>
              </div>
            )}

            {showSection(profile.sections, "guestbook") && shownFragments.length > 0 && (isTimeline || isScene) && (
              <h2 className={isTimeline ? "timeline-signatures mb-3 text-left font-serif text-[20px] font-extrabold leading-tight sm:text-2xl" : "mb-3 text-left text-[20px] font-semibold leading-tight"}>
                {isTimeline ? "Signatures" : sceneHeading}
              </h2>
            )}

            {shownFragments.length === 0 && sealed.length === 0 ? (
              !(entriesLoading || sealedLoading || entriesError || sealedError) &&
              (isOwner ? (
                <div className="frag-card glass mx-auto mb-16 max-w-md rounded-[var(--card-radius)] p-6 text-center sm:p-7">
                  <p className="font-serif text-2xl leading-snug">
                    Your wall is quiet, for now.
                  </p>
                  <p className="mt-2 text-sm text-muted-foreground">
                    A wall comes alive when people find it. Share your
                    link and the first fragment will not be far behind.
                  </p>
                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={shareWall}
                      className="min-h-11 rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground transition hover:opacity-90"
                    >
                      Share my link
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(
                            wallShareUrl(profile.username),
                          );
                          toast.success("Your link is copied");
                        } catch {
                          toast.error("Copy failed, long-press the link instead");
                        }
                      }}
                      className="min-h-11 rounded-full border border-border bg-card px-6 text-sm font-medium text-card-foreground transition hover:bg-secondary"
                    >
                      Copy link
                    </button>
                  </div>
                  <p className="mt-4 truncate text-xs text-muted-foreground">
                    myfragment.link/{profile.username}
                  </p>
                </div>
              ) : (
                <div className="visitor-only mb-16 text-center">
                  <p className="font-serif text-2xl leading-snug">
                    Nothing here yet.
                  </p>
                  <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
                    Every wall starts with one fragment. Yours could be
                    the first thing {ownerName} finds here.
                  </p>
                  {!previewMode && profile.wall_open && (
                    <button
                      type="button"
                      onClick={scrollToForm}
                      className="mt-5 min-h-11 rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground transition hover:opacity-90"
                    >
                      Leave the first fragment
                    </button>
                  )}
                </div>
              ))
            ) : (
              (
              <div className="mb-14 columns-1 gap-4 sm:columns-2 lg:columns-3">
                {showSection(profile.sections, "sealed") &&
                  sealed.map((entry, i) => (
                    <SealedCard key={entry.id} entry={entry} index={i} />
                  ))}
                {shownFragments.map((entry: Entry, i: number) => (
                  <FragmentCard
                    key={entry.id}
                    entry={entry}
                    index={i}
                    isOwner={isOwner}
                              ownerName={ownerName}
                    reactions={reactionsMap.get(entry.id)}
                    reactionsEnabled={reactionsEnabled}
                    reply={repliesMap.get(entry.id) ?? null}
                    onReacted={() => {
                      refetchReactions();
                      refetchReplies();
                      refetchRepliedFragments();
                    }}
                    highlighted={highlightId === entry.id}
                    featured={(profile.featured_entry_ids ?? []).includes(entry.id)}
                    onFeature={undefined}
                    wallUsername={profile.username}
                    wallTheme={wallThemeName}
                    customTheme={parseCustomTheme(profile.custom_theme)}
                  />
                ))}
              </div>
              )
            )}
            {/* Load more only exists past a full page of 50, so
                a short wall never shows it. The hint says how
                much of the wall is on screen. */}
            {entriesQuery.hasNextPage && (
              <div className="mb-14 text-center">
                <p className="mb-3 text-sm text-muted-foreground">
                  {`Showing ${shownFragments.length}${latestTotal !== null ? ` of ${latestTotal}` : ""} latest fragments. Older ones are below.`}
                </p>
                <button
                  type="button"
                  disabled={entriesQuery.isFetchingNextPage}
                  onClick={() => void entriesQuery.fetchNextPage()}
                  className="min-h-11 rounded-full border border-border bg-card px-6 text-sm font-medium text-card-foreground transition hover:bg-secondary disabled:opacity-60"
                >
                  {entriesQuery.isFetchingNextPage
                    ? "Loading…"
                    : "Load more fragments"}
                </button>
              </div>
            )}

              </>
            )}
            {capsules.length > 0 && (
              <CapsuleSection
                capsules={capsules}
                profileId={profile.id}
                wallOpen={profile.wall_open}
                myUsername={myProfile?.username ?? null}
                isOwner={isOwner}
                onDeleted={() => void refetchCapsules()}
              />
            )}

            <div ref={formRef} className="preview-hide mx-auto max-w-2xl scroll-mt-24">
              <div className="mb-6 text-center">
                <h2 className="font-serif text-3xl sm:text-4xl text-gradient">
                  {isPreviewVisitor ? "Your wall could look like this" : "Leave a fragment"}
                </h2>
                {!isPreviewVisitor && (
                  <p className="mt-3 text-muted-foreground">
                    {profile.custom_prompt?.trim() ||
                      `Leave ${ownerName} a note, or ask a question they can answer.`}
                  </p>
                )}
              </div>
              {isPreviewVisitor ? (
                <div className="glass rounded-2xl p-8 text-center">
                  <p className="text-muted-foreground">
                    This is where visitors leave their words. Yours could
                    look like this too, in your own theme.
                  </p>
                  <Link
                    to="/signup"
                    search={
                      carriedTheme(wallThemeName)
                        ? { theme: wallThemeName }
                        : undefined
                    }
                    className="mt-5 inline-flex min-h-11 items-center rounded-full bg-primary px-6 font-medium text-primary-foreground transition hover:opacity-90"
                  >
                    Create your wall
                  </Link>
                </div>
              ) : profile.wall_open ? (
                <SubmissionForm profileId={profile.id} ownerName={ownerName} qaEnabled={qaOn} approveMode={profile.approve_mode ?? false} onSent={(info) => void handleSent(info)} />
              ) : (
                <div className="glass rounded-2xl p-8 text-center text-muted-foreground">
                  This wall is closed to new fragments for now.
                </div>
              )}
            </div>
          </>
        ) : effectiveTab === "leaderboard" ? (
          <div className="mx-auto max-w-2xl">
            <div className="frag-card glass mb-5 break-inside-avoid rounded-[var(--card-radius)] p-6 sm:p-7">
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
                {activeQuiz?.title}
              </p>
              {activeQuiz && !activeQuiz.leaderboard_public && isOwner && (
                <p className="mt-2 text-sm text-muted-foreground">
                  Only you can see this board — flip it public in Manage wall to show everyone.
                </p>
              )}
              {quizLeaderboard.length === 0 ? (
                <p className="mt-5 text-sm text-muted-foreground">
                  No one has played yet. Be the first to take the quiz.
                </p>
              ) : (
                <LeaderboardList entries={quizLeaderboard} visitorId={getVisitorId()} />
              )}
            </div>
          </div>
        ) : (
          <>
            <QASection
              questions={questions}
              repliedFragments={repliedFragments}
              onOpenFragment={openFragmentFromQa}
              isOwner={isOwner}
              ownerName={ownerName}
                  wallUsername={profile.username}
              wallTheme={wallThemeName}
              customTheme={parseCustomTheme(profile.custom_theme)}
              previewMode={isPreviewVisitor}
            />
            {questionsQuery.hasNextPage && (
              <div className="mb-14 text-center">
                <p className="mb-3 text-sm text-muted-foreground">
                  Showing {questions.length} questions so far. Older
                  ones are below.
                </p>
                <button
                  type="button"
                  disabled={questionsQuery.isFetchingNextPage}
                  onClick={() => void questionsQuery.fetchNextPage()}
                  className="min-h-11 rounded-full border border-border bg-card px-6 text-sm font-medium text-card-foreground transition hover:bg-secondary disabled:opacity-60"
                >
                  {questionsQuery.isFetchingNextPage
                    ? "Loading…"
                    : "Load more questions"}
                </button>
              </div>
            )}
          </>
        )}
      </main>

      <footer ref={footerRef} className="shrink-0 border-t border-border px-4 py-4 text-center text-sm text-muted-foreground">
        {/* Short create band for visitors (Angelic, 30 Dec
            2026), then the footer proper kept to two things:
            report this wall, and follow her on X. */}
        {!isOwner && !ownerPending && !themePreviewActive && (
          <div
            className="visitor-only glass mx-auto mb-5 max-w-2xl rounded-3xl px-5 py-5"
            style={{ color: "var(--card-foreground)" }}
          >
            <div className="font-serif text-xl">
              {myProfile
                ? `This is @${profile.username}'s wall`
                : "Love this look?"}
            </div>
            <div className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed opacity-80">
              {myProfile
                ? "Yours is waiting."
                : carriedTheme(wallThemeName)
                  ? `Create your wall and it starts in ${themeDef(wallThemeName)?.label}, just like this one.`
                  : "Create your wall, just like this one."}
            </div>
            {myProfile ? (
              <Link
                to="/$username"
                params={{ username: myProfile.username }}
                className="mt-4 inline-flex min-h-11 items-center rounded-full bg-primary px-6 font-medium text-primary-foreground transition hover:opacity-90"
              >
                Go to my wall
              </Link>
            ) : (
              <Link
                to="/signup"
                search={
                  carriedTheme(wallThemeName)
                    ? { theme: wallThemeName }
                    : undefined
                }
                className="mt-4 inline-flex min-h-11 items-center rounded-full bg-primary px-6 font-medium text-primary-foreground transition hover:opacity-90"
              >
                Create your wall
              </Link>
            )}
          </div>
        )}
        <div className="flex flex-wrap justify-center gap-3">
          {!isOwner && !ownerPending && !themePreviewActive && (
            <button
              type="button"
              onClick={() => setReportOpen(true)}
              className="visitor-only inline-flex min-h-11 items-center gap-1.5 rounded-full border border-border bg-card/40 px-4 py-1.5 text-xs font-medium backdrop-blur transition hover:bg-card/70"
            >
              <Flag className="h-3.5 w-3.5" aria-hidden /> Report wall
            </button>
          )}
          <a
            href="https://x.com/visionbyangelic"
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-border bg-card/40 px-4 py-1.5 text-xs font-medium backdrop-blur transition hover:bg-card/70"
          >
            Follow @visionbyangelic on X
          </a>
        </div>
      </footer>
      {isProfileGrid && <div aria-hidden className="h-20" />}

      <Dialog open={reportOpen} onOpenChange={setReportOpen}>
        <DialogContent className="glass border-none sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif text-2xl">Report this wall</DialogTitle>
            <DialogDescription>
              Tell the Fragments team what is wrong with @{profile.username}.
              The wall's owner will not see this report.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
            placeholder="What happened? (optional)"
            rows={4}
            maxLength={500}
            className="bg-background/70"
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setReportOpen(false)} className="rounded-full">
              Cancel
            </Button>
            <Button onClick={submitReport} disabled={reporting} className="rounded-full">
              {reporting ? "Sending…" : "Send report"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      </div>

      {/* Floating create entry (Angelic, 30 Dec 2026): nobody
          scrolls to the footer of a wall with two hundred
          fragments, so the way in floats where a visitor can
          always see it. Bottom right, stacked above the sticky
          leave pill on phones, clear of the Study Panel rail on
          the left. Dismissible for the session. Signed-in visitors go to their own
          wall, the owner never sees it. */}
      {!isOwner && !ownerPending && !myProfile && !previewMode && !themePreviewActive && (!createDismissed || isSimplicity || isTimeline || isAlien || isScene) && !isProfileGrid && (
        <div
          className={`visitor-only preview-hide fixed right-3 z-50 flex items-center overflow-hidden rounded-full border shadow-lg transition-[bottom] duration-300 motion-reduce:transition-none sm:bottom-6 sm:right-6 ${
            // Raised only while the sticky Leave pill is showing
            // underneath. When that pill hides near the form or
            // footer, this one drops to the bottom edge instead
            // of hovering over a fragment's Share row.
            showPill
              ? "bottom-[calc(env(safe-area-inset-bottom,0px)+68px)]"
              : "bottom-[calc(env(safe-area-inset-bottom,0px)+12px)]"
          } ${
            isSimpleWhite
              ? "border-black bg-white text-black shadow-[0_10px_36px_rgba(0,0,0,0.18)]"
              : isSimplicity
                ? "border-white bg-white text-black shadow-[0_10px_36px_rgba(255,255,255,0.28)]"
                : isScene
                ? "border-[var(--m-outline,#1d3461)] bg-[var(--m-card,#fffdf4)] text-[var(--m-card-ink,#1d3461)] shadow-[3px_4px_0_var(--m-shadow,#1d3461)]"
                : isAlien
                ? "border-white bg-white text-[#052716] shadow-[0_12px_30px_rgba(0,0,0,0.55)]"
                : isTimeline
                  ? "border-[#1d9bf0] bg-white text-[#0f1419] shadow-[0_10px_36px_rgba(29,155,240,0.35)]"
                : "border-border bg-card text-card-foreground"
          }`}
        >
          <Link
              to="/signup"
              search={
                carriedTheme(wallThemeName)
                  ? { theme: wallThemeName }
                  : undefined
              }
              className={`inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap py-2 pl-4 text-[13px] font-semibold transition hover:opacity-80 ${isSimplicity || isTimeline || isAlien || isScene ? "pr-4" : "pr-2"}`}
            >
              <Sparkles className={`h-4 w-4 ${isSimplicity || isAlien || isScene ? "text-[var(--m-cta,#d93a35)]" : "text-primary"}`} aria-hidden />
              Create your wall
            </Link>
          {!isSimplicity && !isTimeline && !isAlien && !isScene && (
          <button
            type="button"
            aria-label="Hide create your wall"
            onClick={() => {
              setCreateDismissed(true);
              try {
                window.sessionStorage.setItem(
                  "fragments-create-dismissed",
                  "1",
                );
              } catch {
                // Session storage can be unavailable; hiding for
                // this page view still works.
              }
            }}
            className="mr-1 grid h-8 w-8 flex-none place-items-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" aria-hidden />
          </button>
          )}
        </div>
      )}

      {/* Sticky leave-a-fragment pill: phones only, visitors
          only, theme primary colours so it belongs on every
          wall. It sits clear of the Study Panel side rail by
          shifting its centre right on that theme, respects the
          safe area, and hides near the form and footer (the
          observer above), so it never covers their actions. */}
      {profile.wall_open && !isOwner && !ownerPending && !previewMode && !isProfileGrid && (
        <button
          type="button"
          onClick={scrollToForm}
          aria-hidden={!showPill}
          tabIndex={showPill ? 0 : -1}
          className={`visitor-only preview-hide fixed z-50 inline-flex min-h-11 -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 text-[13px] font-semibold shadow-lg transition-all duration-300 motion-reduce:transition-none ${
            isSimpleWhite
              ? "border-black bg-[#0a0a0a] text-white shadow-[0_10px_36px_rgba(0,0,0,0.25)]"
              : isSimplicity
                ? "border-white bg-white text-black shadow-[0_10px_36px_rgba(255,255,255,0.28)]"
                : isScene
                ? "border-[var(--m-outline,#1d3461)] bg-[var(--m-cta,#d93a35)] text-[var(--m-cta-ink,#ffffff)] shadow-[3px_4px_0_var(--m-shadow,#1d3461)]"
                : isAlien
                ? "border-[#baffd0] bg-gradient-to-br from-[#baffd0] to-[#57e88b] text-[#042716] shadow-[0_0_34px_rgba(57,255,136,0.45)]"
                : isTimeline
                  ? "border-[#1d9bf0] bg-[#1d9bf0] text-white shadow-[0_10px_36px_rgba(29,155,240,0.4)]"
                : "border-transparent bg-primary text-primary-foreground sm:hidden"
          } ${
            showPill
              ? "translate-y-0 opacity-100"
              : "pointer-events-none translate-y-3 opacity-0"
          }`}
          style={{
            bottom: "calc(env(safe-area-inset-bottom, 0px) + 12px)",
            left:
              wallThemeName === "study-panel"
                ? "calc(50% + 26px)"
                : "50%",
          }}
        >
          <PenLine className="h-4 w-4" aria-hidden />
          Leave a fragment
        </button>
      )}
      {isProfileGrid && (
        <ProfileGridNav
          isOwner={isOwner || (ownerPending && !previewAsVisitor)}
          myUsername={myProfile?.username ?? (ownerPending ? profile.username : null)}
          createTheme={carriedTheme(wallThemeName)}
          previewMode={isPreviewVisitor}
          onWall={() => {
            setPgTab("grid");
            scrollToFragments();
          }}
          onBegin={scrollToForm}
          onQa={() => {
            setPgTab("qa");
            scrollToFragments();
          }}
        />
      )}
    </div>
  );
}
