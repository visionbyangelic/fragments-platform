// UFO profile picture upload (Angelic, 31 Dec 2026). The
// alien is the default; an owner may replace it with their
// own picture. Storage stays tiny on purpose: the picture
// is centre-cropped square, shrunk to 256px and re-encoded
// as JPEG under 60 KB in the browser before upload, into
// the avatars bucket whose server ceiling is 64 KiB JPEG
// only (migration 020). One fixed file per owner, replaced
// in place, so pictures never pile up.
import { supabase } from "@/integrations/supabase/client";

const SIZE = 256;
const MAX_BYTES = 60 * 1024;

async function squareJpeg(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  try {
    const side = Math.min(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = SIZE;
    canvas.height = SIZE;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Could not read that picture");
    ctx.drawImage(
      bitmap,
      (bitmap.width - side) / 2,
      (bitmap.height - side) / 2,
      side,
      side,
      0,
      0,
      SIZE,
      SIZE,
    );
    for (const quality of [0.85, 0.72, 0.6, 0.48, 0.36]) {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", quality),
      );
      if (blob && blob.size <= MAX_BYTES) return blob;
    }
    throw new Error("That picture is too detailed to shrink enough");
  } finally {
    bitmap.close();
  }
}

/** Uploads and returns the public URL, cache-busted so the
    new picture shows at once. Throws with a plain message. */
export async function uploadAvatar(userId: string, file: File): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Pick a picture file");
  }
  const blob = await squareJpeg(file);
  const path = `${userId}/ufo-avatar.jpg`;
  const { error } = await supabase.storage
    .from("avatars")
    .upload(path, blob, { contentType: "image/jpeg", upsert: true });
  if (error) throw new Error("Could not upload that picture. Try again.");
  const { data } = supabase.storage.from("avatars").getPublicUrl(path);
  return `${data.publicUrl}?v=${Date.now()}`;
}
