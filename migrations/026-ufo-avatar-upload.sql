-- 026: UFO owners may add a profile picture (31 Dec 2026).
-- The alien stays the default; a picture replaces it.
-- Migration 023 dropped every storage insert policy when
-- uploads left the app. This restores insert and update
-- for one exact file in the avatars bucket only, so a
-- signed-in account cannot fill storage with many small
-- files. The bucket already caps files at 64 KiB JPEG
-- (migration 020), and the app shrinks to 256px under
-- 60 KB first. Wallpapers stay closed. No delete policy:
-- removing the picture from the wall brings the alien
-- back and the small file simply waits, replaced in
-- place next time.

drop policy if exists "owners upload avatars" on storage.objects;
create policy "owners upload avatars" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and name = auth.uid()::text || '/ufo-avatar.jpg');

drop policy if exists "owners replace avatars" on storage.objects;
create policy "owners replace avatars" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and name = auth.uid()::text || '/ufo-avatar.jpg')
  with check (bucket_id = 'avatars' and name = auth.uid()::text || '/ufo-avatar.jpg');
