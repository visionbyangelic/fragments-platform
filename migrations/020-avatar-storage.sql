-- 020: profile pictures get their own small bucket (30 Dec 2026).
--
-- Profile pictures used to share the wallpapers bucket, whose
-- 10 MB ceiling exists for wall backgrounds. The app now crops
-- a profile picture square, caps it at 384px and re-encodes it
-- under 60 KB before upload; this bucket makes that a server
-- rule too, so no client bug can store a heavy picture.
-- JPEG only, 64 KiB ceiling, one folder per owner, public read
-- like wallpapers. Existing profile pictures in the wallpapers
-- bucket are untouched and keep working; new uploads land here.
-- There is deliberately no owner delete policy: replacing or
-- removing a profile picture never deletes the stored picture.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 65536, array['image/jpeg'])
on conflict (id) do update
  set public = true,
      file_size_limit = 65536,
      allowed_mime_types = array['image/jpeg'];

drop policy if exists "avatars are public" on storage.objects;
create policy "avatars are public" on storage.objects for select
  using (bucket_id = 'avatars');
drop policy if exists "owners upload avatars" on storage.objects;
create policy "owners upload avatars" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "owners delete avatars" on storage.objects;
