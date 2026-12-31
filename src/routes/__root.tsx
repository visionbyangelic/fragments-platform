import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useState, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import {
  clearRecovery,
  isStaleChunkError,
  nextRecovery,
  reloadFresh,
  reportPageError,
} from "../lib/error-recovery";
import { Toaster } from "@/components/ui/sonner";
import { applyThemeToDocument, ThemeProvider, useTheme } from "@/context/ThemeContext";
import { DEFAULT_THEME } from "@/lib/themes";

function NotFoundComponent() {
  return (
    <div className="flex h-[100dvh] max-h-[100dvh] items-center justify-center overflow-hidden bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  const router = useRouter();
  // Staged recovery (see lib/error-recovery): a first failure
  // retries quietly, a failure that survives it reloads once
  // for fresh assets on the same URL, and only a failure that
  // survives both earns this page. A stale chunk after a
  // deploy goes straight to the reload, because re-rendering
  // cannot resurrect a chunk the server has deleted.
  const [recovering, setRecovering] = useState(true);
  useEffect(() => {
    reportPageError(error, "root-error-boundary");
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
    const action = nextRecovery(error);
    if (action === "show-error") {
      setRecovering(false);
      return;
    }
    const t = setTimeout(() => {
      if (action === "hard-reload") {
        reloadFresh();
      } else {
        router.invalidate();
        reset();
      }
    }, 60);
    return () => clearTimeout(t);
    // Runs once for this failure; re-running would loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);

  if (recovering) {
    return (
      <div
        role="status"
        aria-busy="true"
        className="flex h-[100dvh] max-h-[100dvh] items-center justify-center overflow-hidden bg-background px-4"
      >
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <span aria-hidden className="h-2 w-2 animate-pulse rounded-full bg-primary" />
          Opening Fragments…
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-[100dvh] max-h-[100dvh] items-center justify-center overflow-hidden bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              // A manual tap always gets fresh assets, and a
              // clean ladder, never the same broken chunks.
              clearRecovery();
              reloadFresh();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Fragments: one link for everything people want to tell you" },
      {
        name: "description",
        content:
          "Create your own wall with one link. Friends leave messages signed or anonymous, ask questions, vote in polls, take quizzes and seal notes for later.",
      },
      { name: "author", content: "Fragments" },
      {
        name: "google-site-verification",
        content: "bE0cEw4zr-kbPbPs1ALdgxf72Hi1U5XJ6wsRV10lsmk",
      },
      { name: "application-name", content: "Fragments" },
      { name: "theme-color", content: "#a91458" },
      { name: "color-scheme", content: "light dark" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: "Fragments" },
      { name: "apple-mobile-web-app-status-bar-style", content: "default" },
    ],
    scripts: [
      {
        // Before first paint: the wall's remembered theme, plus
        // two paint holds. data-owner-pending when the wall in
        // the address is this browser's remembered own wall, so
        // visitor-only controls stay hidden until the session
        // check settles instead of flashing at the owner.
        // data-preview on a ?preview=1 wall, so the send box
        // stays hidden until preview mode is on. The wall
        // clears both once it knows; styles.css holds the
        // matching .visitor-only / .preview-hide rules.
        children:
          "try{var ok=['cherry','cloud','moonlight','matcha','love-letter','y2k','lavender','sunshine','dark-academia','ocean','pixel','minimal','custom','dusk','pink-dream','midnight','vintage','lagoon','ember','forest','peach','starry','dreamy-pink-sky','sunset-blaze','noir-gold','desert-dunes','mint-cloud','rosewood','arctic','dreamy-rose','match-day','money-moves','coquette','whimsi','phone-diary','strawberry-lemonade','sakura','tech-terminal','library','reading-room','study-panel','timeline','profile-grid','simplicity','simple-white','alien','ufo','fragments-post','fragments-reef','fragments-garden','fragments-desk','fragments-bakery','fragments-camp','fragments-records','fragments-times','retro-arcade','aquarium'];var pub=['/','/login','/signup','/reset-password','/reset'];var site=pub.indexOf(location.pathname)>=0||location.pathname.split('/').filter(Boolean).length>1;var seg=location.pathname.split('/').filter(Boolean);var t=site?'moonlight':(seg.length===1?localStorage.getItem('fragments-wall-theme:'+decodeURIComponent(seg[0]).toLowerCase()):null)||localStorage.getItem('fragments-theme');document.documentElement.setAttribute('data-theme',ok.indexOf(t)>=0?t:'moonlight');if(t==='custom'&&location.pathname==='/gate'){var v=JSON.parse(localStorage.getItem('fragments-custom-vars')||'null');if(v){for(var k in v)document.documentElement.style.setProperty(k,v[k])}}if(location.pathname==='/gate'){var o=JSON.parse(localStorage.getItem('fragments-theme-overrides')||'null');if(o){var ov=JSON.parse(localStorage.getItem('fragments-override-vars')||'null');if(ov){if(['simplicity','simple-white','timeline','profile-grid','alien','ufo'].indexOf(t)<0){['--frag-blush','--frag-lavender','--frag-lilac','--frag-sky','--frag-mint','--frag-peach','--frag-accent','--frag-muted','--frag-plain','--frag-border','--frag-foreground'].forEach(function(k){delete ov[k]})}for(var k in ov)document.documentElement.style.setProperty(k,ov[k])}var sc=localStorage.getItem('fragments-override-scheme');if(sc)document.documentElement.style.colorScheme=sc;if(o.cardStyle){document.documentElement.setAttribute('data-card-style',o.cardStyle);document.documentElement.setAttribute('data-override-card-style',o.cardStyle)}if(o.font)document.documentElement.setAttribute('data-override-font',o.font);if(o.decorations)document.documentElement.setAttribute('data-override-decorations',o.decorations.join(' '));if(o.colors)document.documentElement.setAttribute('data-override-colors',Object.keys(o.colors).join(' '));if(o.fragmentPalette&&['simplicity','simple-white','timeline','profile-grid','alien','ufo'].indexOf(t)>=0)document.documentElement.setAttribute('data-fragment-palette',o.fragmentPalette)}}if(seg.length===1&&!site){var own=JSON.parse(localStorage.getItem('fragments-own-wall')||'null');var tok=false;for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(k&&k.indexOf('sb-')===0&&k.slice(-11)==='-auth-token'&&localStorage.getItem(k))tok=true}if(tok&&own&&own.username&&own.username.toLowerCase()===decodeURIComponent(seg[0]).toLowerCase())document.documentElement.setAttribute('data-owner-pending','1');if(new URLSearchParams(location.search).has('preview'))document.documentElement.setAttribute('data-preview','1')}}catch(e){document.documentElement.setAttribute('data-theme','moonlight')}",
      },
    ],
    links: [
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "icon", href: "/favicon.ico", sizes: "16x16 32x32 48x48" },
      { rel: "icon", href: "/favicon-16.png", type: "image/png", sizes: "16x16" },
      { rel: "icon", href: "/favicon-32.png", type: "image/png", sizes: "32x32" },
      { rel: "icon", href: "/favicon-48.png", type: "image/png", sizes: "48x48" },
      { rel: "icon", href: "/icon-192.png", type: "image/png", sizes: "192x192" },
      { rel: "icon", href: "/icon-512.png", type: "image/png", sizes: "512x512" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png", sizes: "180x180" },
      { rel: "manifest", href: "/manifest.webmanifest" },
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400&family=Inter:wght@400;500;600;700;800&family=Caveat:wght@400;600;700&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  useEffect(() => {
    // A chunk that fails outside a render (a tap that lazy
    // loads a route after a deploy deleted its chunk) never
    // reaches the error boundary. Catch it here and reload
    // once for fresh assets, same URL. The ladder in
    // error-recovery stops a second reload in the window.
    const onPreloadError = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      reportPageError(detail ?? new Error("vite preload error"), "vite-preload");
      event.preventDefault();
      if (nextRecovery(detail ?? new Error("Failed to fetch dynamically imported module")) === "hard-reload") {
        reloadFresh();
      }
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      if (!isStaleChunkError(event.reason)) return;
      reportPageError(event.reason, "unhandled-rejection");
      if (nextRecovery(event.reason) === "hard-reload") reloadFresh();
    };
    window.addEventListener("vite:preloadError", onPreloadError);
    window.addEventListener("unhandledrejection", onRejection);
    // Rendered and stayed up: the recovery ladder resets.
    const healthy = setTimeout(clearRecovery, 5_000);
    return () => {
      window.removeEventListener("vite:preloadError", onPreloadError);
      window.removeEventListener("unhandledrejection", onRejection);
      clearTimeout(healthy);
    };
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <SiteThemeGuard />
        {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
        <Outlet />
        <Toaster position="top-center" containerAriaLabel="Notifications" />
      </ThemeProvider>
    </QueryClientProvider>
  );
}

// Pages that belong to the site itself, not to a wall: the homepage,
// login, signup and the password reset. They always wear
// the site's own theme (Moonlight) — never the last wall theme the
// browser happened to remember. Before this, changing a wall's theme
// repainted the homepage too, because the theme lives on the
// document and in localStorage, and nothing on those pages ever set
// it back. Walls (one path segment) and the gate wear their own
// themes, so they are left alone; anything deeper than one segment
// cannot be a wall, so it counts as a site page too. The reset runs
// in a layout effect, before paint, so there is no flash of the
// wrong theme on the way in.
const SITE_THEME_PATHS = ["/", "/login", "/signup", "/reset-password", "/reset"];

function SiteThemeGuard() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { setTheme } = useTheme();
  useLayoutEffect(() => {
    const segments = pathname.split("/").filter(Boolean);
    const isSitePage = SITE_THEME_PATHS.includes(pathname) || segments.length > 1;
    if (!isSitePage) return;
    applyThemeToDocument(DEFAULT_THEME);
    setTheme(DEFAULT_THEME, null, null);
  }, [pathname, setTheme]);
  return null;
}
