// Username-only accounts still need an address inside Supabase
// Auth, because Supabase signs people in by email. So the server
// creates them with a hidden internal address on a subdomain
// that receives no mail. It is never shown to anyone, never
// emailed, and the owner replaces it with a real address in
// their gate whenever they want password recovery.
export const INTERNAL_EMAIL_DOMAIN = "no-email.myfragment.link";

export function internalEmailFor(username: string): string {
  return `${username}@${INTERNAL_EMAIL_DOMAIN}`;
}

export function isInternalEmail(email: string | null | undefined): boolean {
  return Boolean(email?.toLowerCase().endsWith(`@${INTERNAL_EMAIL_DOMAIN}`));
}

// The address safe to show the owner: their real one, or
// nothing when the account is username-only.
export function visibleEmail(
  email: string | null | undefined,
): string | null {
  if (!email || isInternalEmail(email)) return null;
  return email;
}
