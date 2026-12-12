import { NextResponse } from "next/server";
import { createClient, isSupabaseServerConfigured } from "@/lib/supabase/server";

/**
 * Handles Supabase Auth PKCE code exchange for OAuth (Google) and Magic Link / Email verification callbacks.
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const nextRaw = searchParams.get("next") || "/home";
  // Strictly prevent open-redirect attacks by requiring single leading slash
  const next = nextRaw.startsWith("/") && !nextRaw.startsWith("//") ? nextRaw : "/home";

  if (code && isSupabaseServerConfigured) {
    try {
      const supabase = await createClient();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        return NextResponse.redirect(`${origin}${next}`);
      }
    } catch {
      // Fall through to auth error redirect
    }
  }

  return NextResponse.redirect(`${origin}/auth?error=auth_callback_failed`);
}
