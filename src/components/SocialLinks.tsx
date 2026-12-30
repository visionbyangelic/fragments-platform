import {
  Bookmark,
  Facebook,
  Ghost,
  Github,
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

// One renderer for "Find me elsewhere" on every wall header.
// Simple Black and Instagram have their own headers, and both
// used to receive no social links at all, so an owner's links
// silently vanished on those themes (Angelic, 30 Dec 2026).
// The pill colours are explicit in readability-finish.css:
// card surface with card ink, never inherited header colour,
// so a dark theme cannot paint dark words on a dark pill.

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
  github: Github,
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
  github: "GitHub",
  website: "Website",
};

interface Props {
  links?: SocialLink[];
  /** Timeline wears icon circles only, no heading, no words. */
  iconOnly?: boolean;
  /** Profile-style headers align left like the bio above. */
  align?: "center" | "left";
}

export function SocialLinks({ links, iconOnly = false, align = "center" }: Props) {
  if (!links || links.length === 0) return null;
  return (
    <div className={iconOnly ? "timeline-socials" : align === "left" ? "wall-socials wall-socials--left mt-5" : "wall-socials mt-5"}>
      {!iconOnly && <p className="wall-social-heading">Find me elsewhere</p>}
      <div
        className={
          iconOnly
            ? "timeline-social-row"
            : align === "left"
              ? "mt-2.5 flex flex-wrap gap-1.5"
              : "mt-2.5 flex flex-wrap justify-center gap-1.5"
        }
      >
        {links.map((link) => {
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
              className={
                iconOnly
                  ? "timeline-social"
                  : "wall-social-link inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition"
              }
            >
              <Icon className={iconOnly ? "h-4 w-4" : "h-3.5 w-3.5"} aria-hidden />
              {!iconOnly && SOCIAL_LABELS[link.platform]}
            </a>
          );
        })}
      </div>
    </div>
  );
}
