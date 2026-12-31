-- 025: our own password reset (31 Dec 2026).
--
-- Supabase's reset email sends people through a long
-- project-address redirect before they reach Fragments.
-- Instead: /api/password-reset stores only a hash of a
-- one-time token here, emails a short
-- myfragment.link/reset?token=... link through Resend,
-- and the reset page swaps the password server-side.
-- Links live for 1 hour and work once.
--
-- Only the service role touches this table. No grants to
-- anon/authenticated on purpose.

create table if not exists public.password_reset_tokens (
  token_hash text primary key,
  auth_user_id uuid not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists password_reset_tokens_user_idx
  on public.password_reset_tokens (auth_user_id, created_at desc);

alter table public.password_reset_tokens enable row level security;
revoke all on public.password_reset_tokens from anon, authenticated;
