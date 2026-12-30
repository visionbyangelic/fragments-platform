// Served when the server itself fails to render. Most of
// those failures are transient (a deploy swapping under the
// request, a slow database read), so the page reloads itself
// once, same URL, before showing anything. The timestamp in
// sessionStorage stops a second auto-reload inside a minute,
// so a real outage lands on the plain page below instead of
// spinning. Try again clears the stamp and reloads fresh.
export function renderErrorPage(): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>This page didn't load</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>
      body { font: 15px/1.5 system-ui, -apple-system, sans-serif; background: #fafafa; color: #111; display: grid; place-items: center; min-height: 100vh; margin: 0; padding: 1.5rem; }
      .card { max-width: 28rem; width: 100%; text-align: center; padding: 2rem; }
      h1 { font-size: 1.25rem; margin: 0 0 0.5rem; }
      p { color: #4b5563; margin: 0 0 1.5rem; }
      .actions { display: flex; gap: 0.5rem; justify-content: center; flex-wrap: wrap; }
      a, button { padding: 0.5rem 1rem; border-radius: 0.375rem; font: inherit; cursor: pointer; text-decoration: none; border: 1px solid transparent; }
      .primary { background: #111; color: #fff; }
      .secondary { background: #fff; color: #111; border-color: #d1d5db; }
    </style>
    <script>
      console.error("[fragments] server render failed", location.pathname);
      try {
        var key = "fragments-ssr-retry:" + location.pathname;
        var last = Number(sessionStorage.getItem(key) || 0);
        if (Date.now() - last > 60000) {
          sessionStorage.setItem(key, String(Date.now()));
          document.documentElement.style.visibility = "hidden";
          location.reload();
        }
      } catch (e) { /* storage unavailable: show the page */ }
    </script>
  </head>
  <body>
    <div class="card">
      <h1>This page didn't load</h1>
      <p>Something went wrong on our end. You can try refreshing or head back home.</p>
      <div class="actions">
        <button class="primary" onclick="try{sessionStorage.removeItem('fragments-ssr-retry:'+location.pathname)}catch(e){};location.reload()">Try again</button>
        <a class="secondary" href="/">Go home</a>
      </div>
    </div>
  </body>
</html>`;
}
