import { supabase } from "@/integrations/supabase/client";
import { friendlyWriteError } from "@/lib/friendly-error";

// Time capsules: a title and a date, with contributions sealed until
// it. Anyone can contribute while it is sealed; nobody reads a
// contribution before the day — not even the owner. The public view
// reads the message as null until the reveal date, in the same shape
// as sealed fragments.

const sb = supabase as unknown as {
  from: (table: string) => any;
};

export type Capsule = {
  id: string;
  profile_id: string;
  title: string;
  reveal_date: string;
  created_at: string;
};

export type CapsuleContribution = {
  id: string;
  capsule_id: string;
  name: string | null;
  message: string | null;
  created_at: string;
};

export async function fetchCapsules(profileId: string): Promise<Capsule[]> {
  const { data, error } = await sb
    .from("capsules")
    .select("id, profile_id, title, reveal_date, created_at")
    .eq("profile_id", profileId)
    .order("reveal_date", { ascending: true });
  if (error) throw friendlyWriteError(error);
  return (data ?? []) as Capsule[];
}

export async function createCapsule(input: {
  profile_id: string;
  title: string;
  reveal_date: string;
}): Promise<Capsule> {
  const title = input.title.trim();
  if (title.length < 3 || title.length > 80) {
    throw new Error("Give the capsule a title (3 to 80 characters)");
  }
  const reveal = new Date(input.reveal_date);
  if (Number.isNaN(reveal.getTime()) || reveal <= new Date()) {
    throw new Error("Pick a future day for it to open");
  }
  const { data, error } = await sb
    .from("capsules")
    .insert({ profile_id: input.profile_id, title, reveal_date: reveal.toISOString() })
    .select("id, profile_id, title, reveal_date, created_at")
    .single();
  if (error) throw friendlyWriteError(error);
  return data as Capsule;
}

export async function deleteCapsule(capsuleId: string): Promise<void> {
  const { error } = await sb.from("capsules").delete().eq("id", capsuleId);
  if (error) throw friendlyWriteError(error);
}

export async function fetchCapsuleContributions(capsuleId: string): Promise<CapsuleContribution[]> {
  const { data, error } = await sb
    .from("capsule_contributions_public")
    .select("id, capsule_id, name, message, created_at")
    .eq("capsule_id", capsuleId)
    .order("created_at", { ascending: true });
  if (error) throw friendlyWriteError(error);
  return (data ?? []) as CapsuleContribution[];
}

export async function contributeToCapsule(input: {
  capsule_id: string;
  name: string | null;
  message: string;
  sender_username?: string | null;
  sender_visitor_id?: string | null;
}): Promise<string> {
  const clean = input.message.trim();
  if (clean.length < 1 || clean.length > 3000) {
    throw new Error("Write something to seal away (1 to 3000 characters)");
  }
  // The id is minted here, not read back: a sealed contribution is
  // not readable by its sender, so asking the database to return
  // the row would fail. The caller hands the id to the notify
  // route, which tells the owner something was sealed away
  // without ever quoting it. Naming id in the insert needs the
  // insert (id) grant in migration 019; 009 granted every other
  // column here and missed this one, which refused the whole
  // contribution with a column permission error.
  const id = crypto.randomUUID();
  const { error } = await sb.from("capsule_contributions").insert({
    id,
    capsule_id: input.capsule_id,
    // The form allows 60 characters, the database caps a name
    // at 40 (migration 017), same as fragments and questions.
    name: input.name?.trim().slice(0, 40) || null,
    message: clean,
    sender_username: input.sender_username ?? null,
    sender_visitor_id: input.sender_visitor_id ?? null,
  });
  if (error) throw friendlyWriteError(error);
  return id;
}
