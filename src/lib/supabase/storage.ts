import { createClient } from "./client";

export const BRAND_ASSETS_BUCKET = "brand-assets";

/**
 * Uploads a brand asset or reference image into the user's scoped Supabase Storage folder.
 * Requires the `brand-assets` bucket RLS policies (SELECT + INSERT + UPDATE for upsert).
 */
export async function uploadBrandAsset(
  userId: string,
  file: File,
  folder = "materials"
) {
  const supabase = createClient();
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const path = `${userId}/${folder}/${Date.now()}-${safeName}`;

  const { data, error } = await supabase.storage
    .from(BRAND_ASSETS_BUCKET)
    .upload(path, file, {
      cacheControl: "3600",
      upsert: true,
    });

  if (error) {
    throw error;
  }

  return data.path;
}

/**
 * Generates a short-lived signed URL for a private file in the `brand-assets` bucket.
 */
export async function getBrandAssetSignedUrl(
  path: string,
  expiresInSeconds = 3600
) {
  const supabase = createClient();
  const { data, error } = await supabase.storage
    .from(BRAND_ASSETS_BUCKET)
    .createSignedUrl(path, expiresInSeconds);

  if (error) {
    throw error;
  }

  return data.signedUrl;
}
