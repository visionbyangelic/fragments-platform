-- 012: profile richness, without a picture (29 Dec 2026).
--
-- A wall had a name, a handle and a bio, and that was the whole
-- person. This adds the words around them, all optional, all
-- written by the owner in the gate's Profile tab:
--
-- 1. tagline: one short line under the name.
-- 2. about: a small card saying who this wall belongs to.
-- 3. rules: a small card saying what is welcome here.
-- 4. currently_label + currently_text: one "currently" line,
--    like "listening to" and the song, or "reading" and the
--    book. Words only, no player and no embed.
--
-- There is deliberately no avatar or banner column. The wall
-- wears its theme, and the owner's wallpaper picture already
-- paints the hero where a theme allows one.
--
-- Lengths are capped here as well as in the gate, so the API
-- cannot be used to stuff a wall with an essay. The stats row
-- on the wall needs no columns: it counts fragments, sealed
-- notes and reactions that are already fetched.
--
-- Safe to run more than once. The matching app code works
-- before this runs (the public profile fetch falls back to the
-- older column list, and saving these fields fails on its own
-- with an honest message), so deploy order is not fragile,
-- but the Profile tab extras only save once this has applied.

begin;

alter table public.profiles
  add column if not exists tagline text,
  add column if not exists about text,
  add column if not exists rules text,
  add column if not exists currently_label text,
  add column if not exists currently_text text;

alter table public.profiles
  drop constraint if exists profiles_tagline_length,
  drop constraint if exists profiles_about_length,
  drop constraint if exists profiles_rules_length,
  drop constraint if exists profiles_currently_label_length,
  drop constraint if exists profiles_currently_text_length;
alter table public.profiles
  add constraint profiles_tagline_length
    check (tagline is null or char_length(tagline) <= 80),
  add constraint profiles_about_length
    check (about is null or char_length(about) <= 500),
  add constraint profiles_rules_length
    check (rules is null or char_length(rules) <= 500),
  add constraint profiles_currently_label_length
    check (currently_label is null or char_length(currently_label) <= 30),
  add constraint profiles_currently_text_length
    check (currently_text is null or char_length(currently_text) <= 120);

-- Column grants, additive on top of 009 and 010. These five are
-- public because they are the profile: a visitor's browser reads
-- them to paint the hero. They say nothing about who sent
-- anything. Only the signed-in owner can write them, through
-- the same row policy that already guards the other profile
-- fields. my_profile and all_profiles_admin return whole rows,
-- so the new columns reach the gate with no function change.
grant select (tagline, about, rules, currently_label, currently_text)
  on public.profiles to anon, authenticated;
grant update (tagline, about, rules, currently_label, currently_text)
  on public.profiles to authenticated;

commit;
