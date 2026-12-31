# Supabase email templates

## Reset password

Paste `reset-password.html` into Supabase Dashboard → Authentication → Email Templates → Reset password. Subject: `Reset your password`.

The template uses Supabase's `{{ .ConfirmationURL }}` variable in both the button and fallback link. Do not replace it with the site URL: ConfirmationURL carries the one-time recovery token and the redirect passed by `resetPasswordForEmail`.

Set Authentication → Sign In / Providers → Email → Email OTP Expiration to `3600` seconds so the reset link expires after 1 hour, matching the copy. This setting is project-wide for Supabase email links/codes.
