-- 014: Timeline banner and profile picture (30 Dec 2026).
--
-- Angelic's ruling: the Timeline theme is a profile feed, so
-- it should let people add a banner image and a profile
-- picture, like the feed it echoes. This is the one stated
-- exception to "no avatar anywhere on a wall": the pictures
-- render only while the wall wears Timeline, every other
-- theme stays picture-free, and the stored pictures simply
-- wait if the owner switches away and back.
--
-- The files live in the same public "wallpapers" storage
-- bucket as wall wallpaper, one folder per owner; these
-- columns hold their public URLs. Null means the theme's
-- own blue cover and gradient circle, exactly as before.
--
-- Safe to run more than once. The matching app code works
-- before this runs (the public profile fetch falls back to
-- the older column list, and saving a picture fails on its
-- own with an honest message), so deploy order is not
-- fragile, but the pictures only save once this has applied.

begin;

alter table public.profiles
  add column if not exists timeline_banner_url text,
  add column if not exists timeline_avatar_url text;

alter table public.profiles
  drop constraint if exists profiles_timeline_banner_url_length,
  drop constraint if exists profiles_timeline_avatar_url_length;
alter table public.profiles
  add constraint profiles_timeline_banner_url_length
    check (timeline_banner_url is null or char_length(timeline_banner_url) <= 500),
  add constraint profiles_timeline_avatar_url_length
    check (timeline_avatar_url is null or char_length(timeline_avatar_url) <= 500);

-- Column grants, additive on top of 009, 010 and 012. Public
-- because a visitor's browser reads them to paint the
-- Timeline hero; only the signed-in owner can write them,
-- through the same row policy as the other profile fields.
-- my_profile and all_profiles_admin return whole rows, so
-- the new columns reach the gate with no function change.
grant select (timeline_banner_url, timeline_avatar_url)
  on public.profiles to anon, authenticated;
grant update (timeline_banner_url, timeline_avatar_url)
  on public.profiles to authenticated;

commit;
