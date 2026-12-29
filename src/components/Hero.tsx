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
  Twitch,
  Twitter,
  Youtube,
} from "lucide-react";
import type { SocialLink, SocialPlatform } from "@/lib/social";

interface Props {
  displayName: string;
  username: string;
  isOwner: boolean;
  onBegin: () => void;
  /** The owner's theme control (the palette button in the header).
      Visitors get none: a wall wears its owner's theme, and only the
      owner changes it. */
  themeControl?: ReactNode;
  /** The owner's short introduction, shown under the wall's name. */
  bio?: string | null;
  /** Validated social links, shown as "Find me elsewhere". */
  socialLinks?: SocialLink[];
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

export function Hero({ displayName, username, isOwner, onBegin, themeControl, bio, socialLinks }: Props) {
  const name = displayName.trim() || username;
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
      <nav className="relative z-10 mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-3 sm:px-6 sm:py-5">
        <Link to="/" className="font-serif text-xl tracking-tight">
          Fragments
        </Link>
        <div className="flex items-center gap-2">
          {isOwner ? (
            <Link
              to="/gate"
              className="rounded-lg border border-border bg-card px-4 py-2 text-sm font-medium transition hover:bg-secondary"
            >
              Your gate
            </Link>
          ) : (
            <Link
              to="/signup"
              className="rounded-lg border border-border bg-card px-4 py-2 text-sm font-medium transition hover:bg-secondary"
            >
              Get your own wall
            </Link>
          )}
          {themeControl}
        </div>
      </nav>

      <div className="relative z-10 mx-auto max-w-3xl px-5 pb-5 pt-3 text-center sm:px-6 sm:pb-8 sm:pt-10">
        <h1 className="font-serif text-4xl leading-tight sm:text-6xl">{name}</h1>
        <p className="mt-2 text-sm text-muted-foreground">@{username}</p>
        <p className="mx-auto mt-5 max-w-xl text-lg leading-relaxed text-muted-foreground">
          {bio?.trim() ||
            "Leave something behind, signed or anonymous."}
        </p>
        {socialLinks && socialLinks.length > 0 && (
          <div className="mt-8">
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
              Find me elsewhere
            </p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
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
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium transition hover:bg-secondary"
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden />
                    {SOCIAL_LABELS[link.platform]}
                  </a>
                );
              })}
            </div>
          </div>
        )}
        <button
          onClick={onBegin}
          className="mt-8 rounded-lg bg-primary px-6 py-3 font-medium text-primary-foreground transition hover:opacity-90"
        >
          Leave a fragment
        </button>
      </div>
    </header>
  );
}
