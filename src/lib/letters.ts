import { supabase } from "@/integrations/supabase/client";
import { friendlyWriteError } from "@/lib/friendly-error";

// Dear Future Me letters. A letter is written, stored, and
// waits in Manage wall with an Open button when its day comes.
// The daily digest email also carries a one-time reminder
// notice for owners with a real email and notifications on.
// The letter itself is never put in email.

const sb = supabase as unknown as {
  from: (table: string) => any;
};

export type Letter = {
  id: string;
  profile_id: string;
  letter: string;
  deliver_date: string;
  opened: boolean;
  created_at: string;
};

export async function fetchLetters(profileId: string): Promise<Letter[]> {
  const { data, error } = await sb
    .from("letters")
    .select("id, profile_id, letter, deliver_date, opened, created_at")
    .eq("profile_id", profileId)
    .order("deliver_date", { ascending: true });
  if (error) throw friendlyWriteError(error);
  return (data ?? []) as Letter[];
}

export async function createLetter(input: {
  profile_id: string;
  letter: string;
  deliver_date: string;
}): Promise<Letter> {
  const clean = input.letter.trim();
  if (clean.length < 1 || clean.length > 5000) {
    throw new Error("Write a real letter (1 to 5000 characters)");
  }
  const deliver = new Date(input.deliver_date);
  if (Number.isNaN(deliver.getTime()) || deliver <= new Date()) {
    throw new Error("Pick a future day for it to arrive");
  }
  const { data, error } = await sb
    .from("letters")
    .insert({ profile_id: input.profile_id, letter: clean, deliver_date: deliver.toISOString() })
    .select("id, profile_id, letter, deliver_date, opened, created_at")
    .single();
  if (error) throw friendlyWriteError(error);
  return data as Letter;
}


export async function markLetterOpened(id: string): Promise<void> {
  const { error } = await sb
    .from("letters")
    .update({ opened: true })
    .eq("id", id);
  if (error) throw friendlyWriteError(error);
}
