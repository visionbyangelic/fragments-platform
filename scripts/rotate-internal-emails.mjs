// Rotate guessable internal emails to unguessable ones.
//
// Username-only accounts sign in through a hidden internal
// address. New accounts get a random UUID address, but older
// accounts may carry a guessable one built from the username.
// Anyone who guesses that address can aim password guesses
// straight at Supabase Auth, skipping the login throttle.
//
// Dry run by default: prints counts only, never addresses.
// To actually rotate, pass --apply. Needs SUPABASE_URL and
// SUPABASE_SERVICE_ROLE_KEY in the environment. Run by hand,
// once, after Angelic approves. Username sign-in keeps
// working because /api/login looks the address up server
// side from the profile, whatever it currently is.

import { createClient } from "@supabase/supabase-js";

const INTERNAL_DOMAIN = "@no-email.myfragment.link";
const UUID_LOCAL =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const apply = process.argv.includes("--apply");

const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY first.");
  process.exit(1);
}

const admin = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});

let scanned = 0;
let guessable = 0;
let rotated = 0;
let failed = 0;

for (let page = 1; page <= 100; page++) {
  const { data, error } = await admin.auth.admin.listUsers({
    page,
    perPage: 200,
  });
  if (error) {
    console.error("User scan failed:", error.message);
    process.exit(1);
  }
  const users = data?.users ?? [];
  for (const user of users) {
    scanned++;
    const email = (user.email ?? "").toLowerCase();
    if (!email.endsWith(INTERNAL_DOMAIN)) continue;
    const local = email.slice(0, -INTERNAL_DOMAIN.length);
    if (UUID_LOCAL.test(local)) continue;
    guessable++;
    if (!apply) continue;
    const fresh = `${crypto.randomUUID()}${INTERNAL_DOMAIN}`;
    const { error: updateError } = await admin.auth.admin.updateUserById(
      user.id,
      { email: fresh, email_confirm: true },
    );
    if (updateError) {
      failed++;
      console.error("Rotation failed for one account:", updateError.message);
    } else {
      rotated++;
    }
  }
  if (users.length < 200) break;
}

console.log(
  apply
    ? `Scanned ${scanned} accounts. Guessable internal addresses: ${guessable}. Rotated: ${rotated}. Failed: ${failed}.`
    : `Scanned ${scanned} accounts. Guessable internal addresses: ${guessable}. Dry run only, nothing changed. Re-run with --apply to rotate.`,
);
