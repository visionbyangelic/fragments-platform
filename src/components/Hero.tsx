import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import {
  Bookmark,
  Facebook,
  Ghost,
  Globe,
  Instagram,
  Linkedin,
  Music,
  Music2,
  ArrowUpRight,
  Sparkles,
  Twitch,
  Twitter,
  Youtube,
} from "lucide-react";
import type { SocialLink, SocialPlatform } from "@/lib/social";
import { coverPresetFromValue, coverStyle, textCoverFromValue } from "@/lib/covers";

interface Props {
  displayName: string;
  username: string;
  isOwner: boolean;
  onBegin: () => void;
  /** Opens Serendipity, the random-memory dialog. It lives up
      here beside Leave a fragment, not only in the footer,
      so visitors find it without scrolling the whole wall. */
  onSerendipity?: () => void;
  /** The owner's theme control (the palette button in the header).
      Visitors get none: a wall wears its owner's theme, and only the
      owner changes it. */
  themeControl?: ReactNode;
  /** The owner's short introduction, shown under the wall's name. */
  bio?: string | null;
  /** Validated social links, shown as "Find me elsewhere". */
  socialLinks?: SocialLink[];
  /** One short line under the name, when the owner set one. */
  tagline?: string | null;
  /** The owner's own words about themselves, in a small card. */
  about?: string | null;
  /** What is welcome on this wall, in a small card. */
  rules?: string | null;
  /** A "currently" line: a label like "listening to" and the
      thing itself. Words only, never a player. */
  currentlyLabel?: string | null;
  currentlyText?: string | null;
  /** Real counts from what the wall already fetched. Zeroes
      are hidden, and an all-zero row does not render. */
  stats?: { fragments: number; sealed: number; reactions: number };
  /** Timeline only: the owner's banner and profile picture.
      The wall passes these only while it wears Timeline, so
      every other theme stays picture-free. Null keeps the
      theme's own blue cover and gradient circle. */
  timelineBannerUrl?: string | null;
  timelineAvatarUrl?: string | null;
  /** The theme a visitor carries into signup when they tap
      create, so their wall is born wearing this wall's look.
      Null when the look is retired and not offered. */
  createTheme?: string | null;
  /** A signed-in visitor's own wall name: the top button
      takes them home to it instead of selling them a second. */
  myUsername?: string | null;
  /** Timeline wears the compact profile actions from the
      approved v3 preview: Share profile for everybody,
      Gate for the owner, no middle stat pills. */
  isTimeline?: boolean;
  onShareProfile?: () => void;
}

const SOCIAL_ICONS: Record<SocialPlatform, typeof Instagram> = {
  instagram: Instagram,
  tiktok: Music2,
  x: Twitter,
  facebook: Facebook,
  snapchat: Ghost,
  youtube: Youtube,
  pinterest: Bookmark,
  linkedin: Linkedin,
  spotify: Music,
  twitch: Twitch,
  website: Globe,
};

const SOCIAL_LABELS: Record<SocialPlatform, string> = {
  instagram: "Instagram",
  tiktok: "TikTok",
  x: "X",
  facebook: "Facebook",
  snapchat: "Snapchat",
  youtube: "YouTube",
  pinterest: "Pinterest",
  linkedin: "LinkedIn",
  spotify: "Spotify",
  twitch: "Twitch",
  website: "Website",
};

export function Hero({ displayName, username, isOwner, onBegin, onSerendipity, themeControl, bio, socialLinks, tagline, about, rules, currentlyLabel, currentlyText, stats, timelineBannerUrl, timelineAvatarUrl, createTheme, myUsername, isTimeline = false, onShareProfile }: Props) {
  const name = displayName.trim() || username;
  const statItems = stats
    ? [
        [stats.fragments, stats.fragments === 1 ? "fragment" : "fragments"],
        [stats.sealed, "sealed"],
        [stats.reactions, stats.reactions === 1 ? "reaction" : "reactions"],
      ].filter(([count]) => (count as number) > 0)
    : [];
  const currently = currentlyText?.trim()
    ? `${currentlyLabel?.trim() || "currently"} ${currentlyText.trim()}`
    : null;
  return (
    <header className="relative shrink-0 overflow-hidden">
      {/* The owner's wallpaper picture paints the hero too, fading
          out toward the bottom so it carries on down the page.
          Removing this layer in the simple redesign changed how
          every wallpaper wall looked, so it stays. */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: "var(--wallpaper-overlay, none), var(--wallpaper-image, var(--gradient-aura)), var(--gradient-sanctuary)",
          backgroundSize: "var(--wallpaper-size, var(--wall-pattern-size, auto)), var(--wallpaper-size, var(--wall-pattern-size, auto)), auto",
          maskImage: "linear-gradient(to bottom, black 60%, transparent 100%)",
          WebkitMaskImage: "linear-gradient(to bottom, black 60%, transparent 100%)",
        }}
      />
      <nav className="relative z-10 mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6 sm:py-4">
        {/* Home is obvious, not a footer secret (Angelic,
            30 Dec 2026): just the wordmark top-left on every
            wall, no house icon, no word home beside it.
            Tapping it returns to the landing page. Themes
            dress it in their own type through header nav. */}
        <Link
          to="/"
          aria-label="Fragments home"
          className="inline-flex min-h-11 items-center font-serif text-lg font-semibold tracking-tight underline-offset-4 transition hover:underline"
        >
          Fragments
        </Link>
        <div className="flex items-center gap-2">
          {isTimeline ? null : isOwner ? (
            <Link
              to="/gate"
              className="inline-flex min-h-10 items-center rounded-lg border border-border bg-card px-3.5 py-1.5 text-[13px] font-medium transition hover:bg-secondary"
            >
              Your gate
            </Link>
          ) : myUsername ? (
            <Link
              to="/$username"
              params={{ username: myUsername }}
              className="inline-flex min-h-10 items-center rounded-lg border border-border bg-card px-3.5 py-1.5 text-[13px] font-medium transition hover:bg-secondary"
            >
              My wall
            </Link>
          ) : (
            <Link
              to="/signup"
              search={createTheme ? { theme: createTheme } : undefined}
              className="inline-flex min-h-10 items-center rounded-lg border border-border bg-card px-3.5 py-1.5 text-[13px] font-medium transition hover:bg-secondary"
            >
              Create your wall
            </Link>
          )}
          {themeControl}
        </div>
      </nav>

      <div className="relative z-10 mx-auto max-w-3xl px-4 pb-4 pt-2 text-center sm:px-6 sm:pb-7 sm:pt-8">
        {timelineBannerUrl &&
          (textCoverFromValue(timelineBannerUrl) ? (
            <div
              className="timeline-cover"
              style={{ background: textCoverFromValue(timelineBannerUrl)!.swatch.background }}
            >
              <span
                className="timeline-cover-text timeline-cover-text--own"
                style={{ color: textCoverFromValue(timelineBannerUrl)!.swatch.color }}
              >
                {textCoverFromValue(timelineBannerUrl)!.text}
              </span>
            </div>
          ) : coverPresetFromValue(timelineBannerUrl) ? (
            <div
              aria-hidden
              className="timeline-cover"
              style={coverStyle(coverPresetFromValue(timelineBannerUrl)!.name)}
            >
              {coverPresetFromValue(timelineBannerUrl)!.text && (
                <span className="timeline-cover-text">
                  {coverPresetFromValue(timelineBannerUrl)!.text}
                </span>
              )}
            </div>
          ) : timelineBannerUrl.startsWith("preset:") ? null : (
            <img src={timelineBannerUrl} alt="" className="timeline-cover" />
          ))}
        {timelineAvatarUrl && (
          <img src={timelineAvatarUrl} alt="" className="timeline-avatar" />
        )}
        {isTimeline && (
          <div className="timeline-profile-actions">
            {isOwner && (
              <Link to="/gate" className="timeline-profile-action">
                Gate
              </Link>
            )}
            <button
              type="button"
              onClick={onShareProfile}
              className="timeline-profile-action timeline-profile-action--share"
            >
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
              Share profile
            </button>
          </div>
        )}
        <h1 className="font-serif text-[32px] leading-[1.08] sm:text-5xl">{name}</h1>
        {/* A div, not a p: every full theme styles the handle
            as the hero's first p and the bio as its second, so a
            tagline p would steal the handle's clothes and push
            the bio card onto the handle. */}
        {tagline?.trim() && (
          <div className="profile-tagline mt-2 text-sm font-semibold tracking-wide text-primary">
            {tagline.trim()}
          </div>
        )}
        <p className="mt-2 text-sm text-muted-foreground">@{username}</p>
        <p className="mx-auto mt-3 max-w-xl text-[15px] leading-relaxed sm:text-base text-muted-foreground">
          {bio?.trim() ||
            "Leave something behind, signed or anonymous."}
        </p>
        {!isTimeline && (currently || statItems.length > 0) && (
          <div className="mt-3.5 flex flex-wrap items-center justify-center gap-1.5">
            {currently && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-[11px] font-medium text-card-foreground">
                <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-primary" />
                {currently}
              </span>
            )}
            {statItems.map(([count, label]) => (
              <span
                key={label as string}
                className="inline-flex items-baseline gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-[11px] text-card-foreground"
              >
                <span className="font-serif text-sm font-semibold">{count}</span>
                <span className="opacity-70">{label}</span>
              </span>
            ))}
          </div>
        )}
        {(about?.trim() || rules?.trim()) && (
          <div
            className={`mx-auto mt-4 grid max-w-2xl gap-3 text-left ${
              about?.trim() && rules?.trim() ? "sm:grid-cols-2" : ""
            }`}
          >
            {about?.trim() && (
              <section className="frag-card glass rounded-[var(--card-radius)] p-4">
                <h3 className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
                  About
                </h3>
                <p className="mt-2 whitespace-pre-wrap text-[15px] leading-relaxed">
                  {about.trim()}
                </p>
              </section>
            )}
            {rules?.trim() && (
              <section className="frag-card glass rounded-[var(--card-radius)] p-4">
                <h3 className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
                  Rules of this wall
                </h3>
                <p className="mt-2 whitespace-pre-wrap text-[15px] leading-relaxed">
                  {rules.trim()}
                </p>
              </section>
            )}
          </div>
        )}
        {socialLinks && socialLinks.length > 0 && (
          <div className={isTimeline ? "timeline-socials" : "mt-5"}>
            {!isTimeline && (
              <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-muted-foreground">
                Find me elsewhere
              </p>
            )}
            <div className={isTimeline ? "timeline-social-row" : "mt-2.5 flex flex-wrap justify-center gap-1.5"}>
              {socialLinks.map((link) => {
                const Icon = SOCIAL_ICONS[link.platform];
                return (
                  <a
                    key={link.platform + link.url}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={SOCIAL_LABELS[link.platform]}
                    title={SOCIAL_LABELS[link.platform]}
                    data-platform={link.platform}
                    className={isTimeline ? "timeline-social" : "inline-flex min-h-10 items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium transition hover:bg-secondary"}
                  >
                    <Icon className={isTimeline ? "h-4 w-4" : "h-3.5 w-3.5"} aria-hidden />
                    {!isTimeline && SOCIAL_LABELS[link.platform]}
                  </a>
                );
              })}
            </div>
          </div>
        )}
        <div className={isTimeline ? "timeline-hero-actions" : "mt-5 flex flex-wrap items-center justify-center gap-2.5"}>
          <button
            onClick={onBegin}
            className={isTimeline ? "timeline-leave inline-flex min-h-10 items-center justify-center rounded-full bg-primary px-5 py-2 text-sm font-bold text-primary-foreground transition hover:opacity-90" : "inline-flex min-h-11 items-center rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition hover:opacity-90"}
          >
            Leave a fragment
          </button>
          {onSerendipity && (
            <button
              type="button"
              onClick={onSerendipity}
              className={isTimeline ? "serendipity-trigger timeline-surprise inline-flex min-h-10 items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-[13px] font-bold text-card-foreground transition hover:bg-secondary" : "serendipity-trigger inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-card px-4 py-2.5 text-sm font-medium text-card-foreground transition hover:bg-secondary"}
            >
              <Sparkles className="h-4 w-4" aria-hidden />
              Surprise me
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
