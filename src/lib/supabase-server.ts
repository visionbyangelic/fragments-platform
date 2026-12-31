import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

// Server clients are made fresh for every request, never
// shared. The generated client.server.ts keeps one client
// for the life of the server instance, and signInWithPassword
// stores that person's session on it. The next request then
// ran as the last person who signed in, not as the service
// role: a fresh sign-up's profile insert hit the browser
// column grants and row policy and failed with a 500, and
// recovery-email writes to server-only tables failed too.
// A fresh client per request cannot carry a session over.

function serverUrl(): string {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  if (!url) throw new Error("Missing SUPABASE_URL");
  return url;
}

const noSession = {
  auth: {
    storage: undefined,
    persistSession: false,
    autoRefreshToken: false,
  },
} as const;

// Service role: bypasses row security and column grants.
// Only for trusted server routes, never for signing a
// person in (that session would stick to this client).
export function createAdminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY");
  return createClient<Database>(serverUrl(), key, noSession);
}

// A throwaway client for signing one person in and handing
// their tokens back. Its session dies with the request.
export function createSignInClient() {
  const key =
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("Missing SUPABASE_PUBLISHABLE_KEY");
  return createClient<Database>(serverUrl(), key, noSession);
}
