// Server-side rate limiting for the auth routes, backed by
// the claim_rate_limit database function (migration 028).
// The claim is atomic, so parallel requests cannot all slip
// past the same count the way count-then-insert tallies did.
//
// Until 028 runs, the function does not exist and this falls
// back to the old login_attempts tally, so deploying the app
// code before the migration keeps the old protection instead
// of none.

export function callerIp(request: Request): string {
  const real = request.headers.get("x-real-ip");
  if (real) return real.trim();
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded.split(",").map((p) => p.trim()).filter(Boolean);
    if (parts.length) return parts[parts.length - 1];
  }
  return "unknown";
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text),
  );
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// Claim one slot in a bucket. True means inside the
// allowance. The bucket name is the tally key; callers hash
// anything personal before it goes in.
export async function claimRateLimit(
  admin: any,
  bucket: string,
  limit: number,
  windowSeconds: number,
): Promise<boolean> {
  try {
    const { data, error } = await admin.rpc("claim_rate_limit", {
      p_bucket: bucket,
      p_limit: limit,
      p_window_seconds: windowSeconds,
    });
    if (!error && typeof data === "boolean") return data;
  } catch {
    // Fall through to the legacy tally below.
  }
  // Legacy path, pre-028: count then insert in login_attempts.
  // Raceable, which is why 028 exists, but better than open.
  try {
    const since = new Date(Date.now() - windowSeconds * 1000).toISOString();
    const { count } = await admin
      .from("login_attempts")
      .select("id", { count: "exact", head: true })
      .eq("identifier", bucket)
      .gte("created_at", since);
    if ((count ?? 0) >= limit) return false;
    await admin
      .from("login_attempts")
      .insert({ identifier: bucket, success: true })
      .then(() => undefined, () => undefined);
    return true;
  } catch {
    // A lost tally never blocks a real person.
    return true;
  }
}

// Find the account holding an email without scanning every
// auth user. One indexed lookup through migration 030, with
// the old scan as fallback until it runs. The address never
// leaves the server either way.
export async function lookupAuthUserByEmail(
  admin: any,
  address: string,
): Promise<{ id: string; emailConfirmed: boolean } | null> {
  try {
    const { data, error } = await admin.rpc(
      "lookup_auth_user_by_email_hash",
      { p_email_hash: await sha256Hex(address) },
    );
    if (!error && Array.isArray(data)) {
      const row = data[0];
      if (!row) return null;
      return {
        id: row.auth_user_id,
        emailConfirmed: row.email_confirmed === true,
      };
    }
  } catch {
    // Fall through to the scan below.
  }
  for (let page = 1; page <= 20; page++) {
    const { data: list, error: listError } = await admin.auth.admin
      .listUsers({ page, perPage: 200 })
      .catch((e: unknown) => ({ data: null, error: e }));
    if (listError) {
      console.error("[auth-lookup] user scan failed", listError);
      return null;
    }
    const users = list?.users ?? [];
    const found = users.find(
      (u: any) =>
        typeof u.email === "string" && u.email.toLowerCase() === address,
    );
    if (found) {
      return { id: found.id, emailConfirmed: Boolean(found.email_confirmed_at) };
    }
    if (users.length < 200) break;
  }
  return null;
}
