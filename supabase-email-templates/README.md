# Supabase email templates

## Reset password

No dashboard paste needed anymore. Fragments sends its own
reset email through Resend (`src/lib/password-reset-email-template.ts`)
with a short `myfragment.link/reset?token=...` link, so people
never land on the long Supabase project address. Tokens live
1 hour, work once, and only their hash is stored
(migration `025-password-reset.sql`).

`reset-password.html` is kept only as a record of the design.
Supabase's own reset email is no longer used by the sign-in
page, so its template and Email OTP Expiration setting no
longer matter for password resets.
