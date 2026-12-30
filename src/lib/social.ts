// Social links: links only, never uploads — a photo upload would
// eat the free storage tier, a link costs nothing. Most platforms
// take just a username: type your handle and the link is built for
// you (instagram.com/you, tiktok.com/@you, and so on). Two do not:
// Spotify profiles live under an opaque user id, not a handle, and
// almost nobody knows their LinkedIn /in/ slug by heart — those two
// need the full profile link pasted in. Every url is checked before
// it is shown: https only, and the host must belong to the platform
// it claims to be.

export type SocialPlatform =
  | "instagram"
  | "tiktok"
  | "x"
  | "facebook"
  | "snapchat"
  | "youtube"
  | "pinterest"
  | "linkedin"
  | "spotify"
  | "twitch"
  | "github"
  | "website";

export const SOCIAL_PLATFORMS: {
  platform: SocialPlatform;
  label: string;
  hosts: string[] | null;
  /** How a bare username becomes a link: {u} is the handle. Null
      means the platform takes full links only (a bare username
      has nowhere to go). */
  usernameUrl: ((u: string) => string) | null;
  /** What the field shows before anything is typed: "yourname"
      where a username works, a paste-your-link prompt where a
      full link is needed. */
  placeholder: string;
  /** A stricter handle shape for platforms whose usernames do
      not allow every character in the shared pattern. */
  usernameRe?: RegExp;
}[] = [
  { platform: "instagram", label: "Instagram", hosts: ["instagram.com", "www.instagram.com"], usernameUrl: (u) => `https://instagram.com/${u}`, placeholder: "yourname" },
  { platform: "tiktok", label: "TikTok", hosts: ["tiktok.com", "www.tiktok.com"], usernameUrl: (u) => `https://tiktok.com/@${u}`, placeholder: "yourname" },
  { platform: "x", label: "X", hosts: ["x.com", "twitter.com", "www.x.com", "www.twitter.com"], usernameUrl: (u) => `https://x.com/${u}`, placeholder: "yourname" },
  { platform: "facebook", label: "Facebook", hosts: ["facebook.com", "www.facebook.com", "fb.com", "www.fb.com"], usernameUrl: (u) => `https://facebook.com/${u}`, placeholder: "yourname" },
  { platform: "snapchat", label: "Snapchat", hosts: ["snapchat.com", "www.snapchat.com"], usernameUrl: (u) => `https://snapchat.com/add/${u}`, placeholder: "yourname" },
  { platform: "youtube", label: "YouTube", hosts: ["youtube.com", "www.youtube.com", "youtu.be"], usernameUrl: (u) => `https://youtube.com/@${u}`, placeholder: "yourname" },
  { platform: "pinterest", label: "Pinterest", hosts: ["pinterest.com", "www.pinterest.com"], usernameUrl: (u) => `https://pinterest.com/${u}`, placeholder: "yourname" },
  { platform: "linkedin", label: "LinkedIn", hosts: ["linkedin.com", "www.linkedin.com"], usernameUrl: null, placeholder: "paste your profile link" },
  { platform: "spotify", label: "Spotify", hosts: ["open.spotify.com", "spotify.com"], usernameUrl: null, placeholder: "paste your profile link" },
  { platform: "twitch", label: "Twitch", hosts: ["twitch.tv", "www.twitch.tv"], usernameUrl: (u) => `https://twitch.tv/${u}`, placeholder: "yourname" },
  { platform: "github", label: "GitHub", hosts: ["github.com", "www.github.com"], usernameUrl: (u) => `https://github.com/${u}`, placeholder: "yourname", usernameRe: /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/ },
  { platform: "website", label: "Website", hosts: null, usernameUrl: null, placeholder: "https://your site" },
];

export type SocialLink = { platform: SocialPlatform; url: string };

export function isSocialPlatform(value: unknown): value is SocialPlatform {
  return SOCIAL_PLATFORMS.some((p) => p.platform === value);
}

const USERNAME_RE = /^[A-Za-z0-9._-]+$/;

/** A social entry becomes a full https link, or null when it cannot.
    Three shapes are accepted, in order:
    - a full link to the platform (https://instagram.com/you);
    - a bare host and path (instagram.com/you) — the scheme is added;
    - just the username (you, or @you) — the platform's link is built.
    A full link that points at the wrong platform is still rejected,
    and a username with spaces or strange characters is rejected. */
export function validateSocialUrl(platform: SocialPlatform, raw: string): string | null {
  const def = SOCIAL_PLATFORMS.find((p) => p.platform === platform);
  if (!def) return null;
  const input = raw.trim();
  if (!input) return null;

  const check = (candidate: string): string | null => {
    let parsed: URL;
    try {
      parsed = new URL(candidate);
    } catch {
      return null;
    }
    if (parsed.protocol !== "https:") return null;
    if (def.hosts && !def.hosts.includes(parsed.hostname.toLowerCase())) return null;
    if (platform === "github") {
      // Find me elsewhere is a profile link, not a repository.
      const parts = parsed.pathname.split("/").filter(Boolean);
      if (parts.length !== 1 || !def.usernameRe?.test(parts[0]) || parts[0].includes("--")) return null;
      return `https://github.com/${parts[0]}`;
    }
    return parsed.toString();
  };

  // A full link, or one missing only its scheme.
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(input)) return check(input);
  if (input.includes("/")) return check(`https://${input.replace(/^\/+/, "")}`);

  // A bare domain for a website (mysite.com) — the one row with no
  // username to build from.
  if (!def.usernameUrl && input.includes(".") && !/\s/.test(input)) {
    return check(`https://${input}`);
  }

  // Just a username — @you and you are the same handle.
  const handle = input.replace(/^@+/, "");
  if (!def.usernameUrl) return null;
  if (!(def.usernameRe ?? USERNAME_RE).test(handle) || (platform === "github" && handle.includes("--"))) return null;
  return check(def.usernameUrl(handle));
}

export function parseSocialLinks(value: unknown): SocialLink[] {
  if (!Array.isArray(value)) return [];
  const out: SocialLink[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null) continue;
    const { platform, url } = item as { platform?: unknown; url?: unknown };
    if (!isSocialPlatform(platform) || typeof url !== "string") continue;
    const clean = validateSocialUrl(platform, url);
    if (clean) out.push({ platform, url: clean });
  }
  return out;
}

/** Which wall sections show. Absent means shown — old walls keep everything. */
export type WallSections = {
  poll?: boolean;
  quiz?: boolean;
  guestbook?: boolean;
  qa?: boolean;
  social?: boolean;
  sealed?: boolean;
};

export function showSection(sections: WallSections | null | undefined, key: keyof WallSections): boolean {
  return sections?.[key] !== false;
}
