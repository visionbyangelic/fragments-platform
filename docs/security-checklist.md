# Security checklist

Written 31 Dec 2026, after the six-route audit of how
vibe-coded apps get hacked. Code and migrations cover most
of it. This file holds the parts that need a dashboard, an
account, or a deliberate decision, so they are not lost.

## Done in code and migrations 028 to 030

- Anonymous writes are throttled in the database by caller
  address plus wall and action, reports capped separately.
- Suspended walls are closed in every public view, read
  function and select policy. Owner and admin keep access.
- Recovery email and password reset do one indexed lookup,
  rate limit first, and answer the same either way.
- Reset and recovery tokens are claimed atomically, so a
  link works once even under parallel taps.
- Signup and login claims are atomic. New passwords need
  8 characters. Existing shorter passwords still sign in.
- Owner row caps and poll or quiz option size caps.
- Share cards: missing walls get one generic card, fonts
  are cached per server instance.
- Fragment update emails start on. The newsletter starts
  off until the owner ticks it. That is the honest consent
  route; do not pre-tick it again.

## Needs Angelic, in order

1. Run migrations 028, 029 and 030 in the Supabase SQL
   editor, in that order, then deploy the matching code.
2. Supabase dashboard, Authentication settings:
   - Turn on captcha protection for auth endpoints if the
     plan allows it, and set the same provider as below.
   - Check the auth rate limits are at their defaults or
     stricter, especially sign-up, sign-in and email sends.
   - Set the minimum password length to 8, matching the app.
   - Confirm email confirmations and secure email change
     match how the app already behaves. Username-only
     accounts use the app's own recovery route, so do not
     enable anything that emails the hidden internal address.
3. Captcha for anonymous writes and signup. Rate limits
   are live without it. Turnstile is free: create a
   Cloudflare account, add a Turnstile widget for
   myfragment.link, put the site key in the browser build
   and the secret key in Vercel server env, then wire the
   check into signup and the composer after a small free
   allowance. This needs the account and keys first, which
   is why it is a setup step and not in this batch.
4. Rotate old guessable internal emails. Dry run first:
   `node scripts/rotate-internal-emails.mjs`, read the
   count, then re-run with `--apply` when ready. Username
   sign-in keeps working either way.
5. Rotate any key that ever shipped to a browser. The
   audit found none, so this is a standing rule, not a
   known exposure.

## Deferred on purpose

- CSP still allows inline scripts. Sessions live in
  localStorage, so a future cross-site scripting hole would
  matter more than it should. No user-content HTML sink was
  found. Removing the allowance needs nonce or hash based
  script policy across the server-rendered theme bootstrap,
  which is medium to large work. Revisit after launch, and
  treat any new dangerously-set HTML as a blocker until then.
- Distributed guessing across many addresses is slowed by
  per-address and per-name claims, not stopped. Captcha
  above is the real answer.
