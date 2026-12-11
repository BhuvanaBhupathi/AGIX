import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "./database.types";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const supabasePublishableKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "";

export const isSupabaseConfigured = Boolean(
  supabaseUrl.trim().length > 0 && supabasePublishableKey.trim().length > 0
);

/**
 * Creates a typed Supabase client for Client Components.
 */
export function createClient() {
  if (!isSupabaseConfigured) {
    throw new Error(
      "Supabase environment variables (NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) are not configured."
    );
  }

  return createBrowserClient<Database>(supabaseUrl, supabasePublishableKey);
}
