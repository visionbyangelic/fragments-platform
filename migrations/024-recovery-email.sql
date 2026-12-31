-- 024: recovery email confirmation (31 Dec 2026).
--
-- Username-only accounts carry a hidden internal address that
-- receives no mail. Supabase's own email-change flow can ask
-- that unreachable address to confirm too (secure email
-- change), and its built-in mailer is rate limited, so adding
-- a recovery email could fail or never arrive. Fragments now
-- confirms the new address itself: /api/recovery-email stores
-- only a hash of a one-time token here, emails the link via
-- Resend, and swaps the address server-side on the tap.
--
-- Only the service role touches this table. No grants to
-- anon/authenticated on purpose.

create table if not exists public.recovery_email_tokens (
  token_hash text primary key,
  auth_user_id uuid not null,
  email text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists recovery_email_tokens_user_idx
  on public.recovery_email_tokens (auth_user_id, created_at desc);

alter table public.recovery_email_tokens enable row level security;
revoke all on public.recovery_email_tokens from anon, authenticated;
