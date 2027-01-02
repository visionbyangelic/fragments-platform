import { useEffect, useRef, useState } from "react";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Star } from "lucide-react";
import { FragmentCard } from "@/components/FragmentCard";
import { SenderMark } from "@/components/SenderMark";
import {
  colorStyle,
  fetchFavoriteEntriesPage,
  type Entry,
} from "@/lib/entries";
import { fetchReactions, type ReactionCounts } from "@/lib/reactions";
import { fetchReplies } from "@/lib/replies";
import { getVisitorId } from "@/lib/visitor";
import type { CustomTheme } from "@/lib/custom-theme";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

// Favorites is the unlimited kept shelf. Featured stays a
// separate five: a featured favorite leads this strip and
// wears its Featured mark here, while a featured fragment
// that is not kept still leads Latest. Public favorites are
// left out of Latest by the database page read, so no card
// shows twice on one wall view. Unkeeping one returns it to
// Latest in its original date place.
export function FavoritesStrip({
  profileId,
  ownerName,
  wallUsername,
  wallTheme,
  customTheme,
  featuredIds,
  isOwner,
  reactionsEnabled,
  highlightedId,
  onChanged,
}: {
  profileId: string;
  ownerName: string;
  wallUsername: string;
  wallTheme: string;
  customTheme?: CustomTheme | null;
  featuredIds: string[];
  isOwner: boolean;
  reactionsEnabled: boolean;
  highlightedId?: string | null;
  onChanged: () => void;
}) {
  const [seeAllOpen, setSeeAllOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const seeAllRefs = useRef(new Map<string, HTMLDivElement>());
  const queryClient = useQueryClient();
  const featuredKey = featuredIds.join(",");
  const stripQuery = useQuery({
    queryKey: ["favorites-strip", profileId, featuredKey],
    queryFn: () =>
      fetchFavoriteEntriesPage(profileId, { limit: 12, featuredIds }),
    staleTime: 30_000,
  });
  const allQuery = useInfiniteQuery({
    queryKey: ["favorites-all", profileId],
    queryFn: ({ pageParam }) =>
      fetchFavoriteEntriesPage(profileId, { cursor: pageParam, limit: 50 }),
    initialPageParam: null as { created_at: string; id: string } | null,
    getNextPageParam: (last) => {
      if (!last.hasMore || last.entries.length === 0) return undefined;
      const tail = last.entries[last.entries.length - 1];
      return { created_at: tail.created_at, id: tail.id };
    },
    enabled: seeAllOpen,
    staleTime: 30_000,
  });

  const stripEntries = stripQuery.data?.entries ?? [];
  const count = stripQuery.data?.count ?? 0;
  const allEntries =
    allQuery.data?.pages.flatMap((page) => page.entries) ?? [];
  const allCount = allQuery.data?.pages[0]?.count ?? count;
  const visibleIds = (seeAllOpen ? allEntries : stripEntries).map((e) => e.id);

  const { data: reactionsMap = new Map<string, ReactionCounts>(), refetch: refetchReactions } =
    useQuery({
      queryKey: ["favorites-reactions", profileId, visibleIds.join(",")],
      queryFn: () =>
        fetchReactions(visibleIds, getVisitorId()).catch(() => new Map()),
      enabled: visibleIds.length > 0,
    });
  const { data: repliesMap = new Map<string, string>(), refetch: refetchReplies } =
    useQuery({
      queryKey: ["favorites-replies", profileId, visibleIds.join(",")],
      queryFn: () => fetchReplies(visibleIds).catch(() => new Map()),
      enabled: visibleIds.length > 0,
    });

  useEffect(() => {
    if (!seeAllOpen || !selectedId) return;
    const node = seeAllRefs.current.get(selectedId);
    if (node) node.scrollIntoView({ block: "center" });
  }, [seeAllOpen, selectedId, allEntries.length]);

  function openSeeAll(id: string | null = null) {
    setSelectedId(id);
    setSeeAllOpen(true);
  }

  function changed() {
    void queryClient.invalidateQueries({ queryKey: ["favorites-strip"] });
    void queryClient.invalidateQueries({ queryKey: ["favorites-all"] });
    void queryClient.invalidateQueries({ queryKey: ["entries"] });
    void queryClient.invalidateQueries({ queryKey: ["wall-counts"] });
    void refetchReactions();
    void refetchReplies();
    onChanged();
  }

  // No public favorites, no strip. The wall stays exactly
  // as it was until the owner keeps something public.
  if (!stripQuery.data || count === 0 || stripEntries.length === 0) return null;

  const heading =
    wallTheme === "tech-terminal" ? "$ favorites" : "Favorites";
  const subheading =
    wallTheme === "fragments-records"
      ? `Kept tracks by ${ownerName}`
      : wallTheme === "fragments-post"
        ? `Letters ${ownerName} kept`
        : wallTheme === "fragments-garden"
          ? `Petals ${ownerName} kept`
          : `Kept by ${ownerName}`;

  return (
    <section
      aria-label="Favorites"
      data-favorites-theme={wallTheme}
      className="favorites-strip mb-8"
    >
      <div className="mb-2.5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-1.5 text-[18px] font-semibold leading-tight">
            <Star className="h-4 w-4 shrink-0 fill-current text-primary" aria-hidden />
            <span>{heading}</span>
          </h2>
          <p className="mt-0.5 text-[12.5px] leading-tight text-muted-foreground">
            {subheading}
          </p>
        </div>
        <button
          type="button"
          onClick={() => openSeeAll()}
          className="inline-flex min-h-9 shrink-0 items-center gap-0.5 rounded-full border border-border bg-card px-3 text-[13px] font-medium text-card-foreground shadow-[var(--shadow-soft)] transition hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          See all {count}
          <ChevronRight className="h-4 w-4" aria-hidden />
        </button>
      </div>

      <div
        data-no-theme-swipe
        className="favorites-rail -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:-mx-1 sm:px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {stripEntries.map((entry, index) => (
          <FavoritePreviewCard
            key={entry.id}
            entry={entry}
            index={index}
            featured={featuredIds.includes(entry.id)}
            highlighted={highlightedId === entry.id}
            wallTheme={wallTheme}
            onOpen={() => openSeeAll(entry.id)}
          />
        ))}
      </div>

      <Dialog open={seeAllOpen} onOpenChange={setSeeAllOpen}>
        <DialogContent className="flex max-h-[calc(100dvh-1.5rem)] w-[calc(100vw-1.5rem)] max-w-3xl flex-col gap-0 overflow-hidden bg-background p-0 text-foreground [padding-bottom:env(safe-area-inset-bottom)] sm:max-h-[92dvh] sm:rounded-[var(--card-radius)] [&>button]:right-3 [&>button]:top-3 [&>button]:grid [&>button]:h-9 [&>button]:w-9 [&>button]:place-items-center [&>button]:rounded-full [&>button]:bg-secondary [&>button]:opacity-100">
          <DialogHeader className="shrink-0 border-b border-border/60 px-4 pb-3 pr-14 pt-4 text-left sm:px-5">
            <DialogTitle className="flex items-center gap-2 text-[17px]">
              <Star className="h-4 w-4 fill-current text-primary" aria-hidden />
              Favorites
            </DialogTitle>
            <DialogDescription className="text-[13px]">
              Kept by {ownerName} · {allCount}
            </DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3 custom-scrollbar sm:px-4">

          {allQuery.isLoading ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              Opening Favorites…
            </p>
          ) : allEntries.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              No public favorites yet.
            </p>
          ) : (
            <>
              <div className="columns-1 gap-3 sm:columns-2">
                {allEntries.map((entry, index) => (
                  <div
                    key={entry.id}
                    ref={(node) => {
                      if (node) seeAllRefs.current.set(entry.id, node);
                      else seeAllRefs.current.delete(entry.id);
                    }}
                    className={selectedId === entry.id ? "rounded-[var(--card-radius)] ring-2 ring-primary ring-offset-2 ring-offset-background" : ""}
                  >
                  <FragmentCard
                    entry={entry}
                    compact
                    index={index}
                    isOwner={isOwner}
                    editMode={isOwner}
                    ownerName={ownerName}
                    reactions={reactionsMap.get(entry.id)}
                    reactionsEnabled={reactionsEnabled}
                    reply={repliesMap.get(entry.id) ?? null}
                    onReacted={changed}
                    featured={featuredIds.includes(entry.id)}
                    highlighted={highlightedId === entry.id || selectedId === entry.id}
                    wallUsername={wallUsername}
                    wallTheme={wallTheme}
                    customTheme={customTheme}
                  />
                  </div>
                ))}
              </div>
              {allQuery.hasNextPage && (
                <div className="pb-2 text-center">
                  <p className="mb-3 text-sm text-muted-foreground">
                    Showing {allEntries.length} of {allCount} favorites.
                  </p>
                  <button
                    type="button"
                    disabled={allQuery.isFetchingNextPage}
                    onClick={() => void allQuery.fetchNextPage()}
                    className="min-h-11 rounded-full border border-border bg-card px-6 text-sm font-medium text-card-foreground transition hover:bg-secondary disabled:opacity-60"
                  >
                    {allQuery.isFetchingNextPage
                      ? "Loading…"
                      : "Load more favorites"}
                  </button>
                </div>
              )}
            </>
          )}
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function FavoritePreviewCard({
  entry,
  index,
  featured,
  highlighted,
  wallTheme,
  onOpen,
}: {
  entry: Entry;
  index: number;
  featured: boolean;
  highlighted?: boolean;
  wallTheme: string;
  onOpen: () => void;
}) {
  const displayName = entry.name?.trim() ? entry.name : "Anonymous";
  const date = new Date(entry.created_at).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const themeMark =
    wallTheme === "fragments-records"
      ? `Track ${String(index + 1).padStart(2, "0")}`
      : wallTheme === "tech-terminal"
        ? `kept_${String(index + 1).padStart(2, "0")}.txt`
        : wallTheme === "library"
          ? "Kept on the shelf"
          : wallTheme === "ufo"
            ? "Signal kept"
            : null;

  const cardRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (highlighted) {
      cardRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
    }
  }, [highlighted]);
  return (
    <button
      ref={cardRef}
      type="button"
      onClick={onOpen}
      data-fragment-color={entry.color}
      style={colorStyle(entry.color)}
      className={`frag-card group relative flex h-[168px] w-[42%] min-w-[150px] max-w-[240px] shrink-0 snap-start flex-col overflow-hidden rounded-[var(--card-radius)] p-3.5 text-left shadow-[var(--shadow-soft)] transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-glow)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:w-[220px] ${
        wallTheme === "ufo" ? "shadow-[0_0_24px_var(--primary)]" : ""
      } ${highlighted ? "fragment-just-sent" : ""}`}
      aria-label={`Open this favorite from ${displayName}`}
    >
      {wallTheme === "fragments-post" && (
        <span
          aria-hidden
          className="absolute inset-x-0 top-0 h-1.5 opacity-70"
          style={{
            background:
              "repeating-linear-gradient(45deg, var(--primary) 0 10px, transparent 10px 20px, var(--foreground) 20px 30px, transparent 30px 40px)",
          }}
        />
      )}
      <span className="mb-1.5 flex h-4 shrink-0 items-center gap-1.5">
        <Star
          className={`h-3.5 w-3.5 shrink-0 ${featured ? "fill-current opacity-70" : "fill-current opacity-45"}`}
          aria-label={featured ? "Featured favorite" : undefined}
          aria-hidden={!featured}
        />
        {themeMark && (
          <span className="truncate text-[10.5px] font-medium uppercase tracking-wide opacity-55">
            {themeMark}
          </span>
        )}
      </span>
      <span className="min-h-0 flex-1 overflow-hidden [mask-image:linear-gradient(to_bottom,black_78%,transparent_100%)]">
        <span className="block whitespace-pre-wrap break-words font-serif text-[14.5px] leading-[1.42] line-clamp-4">
          {entry.message}
        </span>
      </span>
      <span className="mt-2 flex shrink-0 items-center gap-1.5 border-t border-black/5 pt-2">
        <span className="grid h-6 w-6 shrink-0 place-items-center overflow-hidden [&_.sender-mark]:h-6 [&_.sender-mark]:w-6 [&_.sender-mark]:text-[11px]">
          <SenderMark name={entry.name} />
        </span>
        <span className="min-w-0 flex-1 truncate text-[12px] italic opacity-75">
          {displayName}
        </span>
        <time dateTime={entry.created_at} className="shrink-0 text-[11px] opacity-60">
          {date}
        </time>
      </span>
    </button>
  );
}
