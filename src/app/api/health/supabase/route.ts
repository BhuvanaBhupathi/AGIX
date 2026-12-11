import { NextResponse } from "next/server";
import { createClient, isSupabaseServerConfigured } from "@/lib/supabase/server";

export async function GET() {
  if (!isSupabaseServerConfigured) {
    return NextResponse.json(
      {
        connected: false,
        reason: "Supabase URL or publishable key is not configured.",
      },
      { status: 503 }
    );
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getClaims();

    if (error && error.message !== "Auth session missing!") {
      return NextResponse.json(
        {
          connected: false,
          url: process.env.NEXT_PUBLIC_SUPABASE_URL,
          error: error.message,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      connected: true,
      url: process.env.NEXT_PUBLIC_SUPABASE_URL,
      authenticated: Boolean(data?.claims),
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Unknown Supabase error";
    return NextResponse.json(
      { connected: false, error: message },
      { status: 500 }
    );
  }
}
