import { NextResponse } from "next/server";
import { createClient, isSupabaseServerConfigured } from "@/lib/supabase/server";

export interface AuthenticatedStudioUser {
  id: string;
  email: string;
}

/**
 * Resolves the verified Supabase Auth user from SSR cookies or Authorization Bearer token.
 * Fails closed (returns null) when unauthenticated or when auth verification fails.
 */
export async function resolveAuthenticatedUser(
  req?: Request
): Promise<AuthenticatedStudioUser | null> {
  if (!isSupabaseServerConfigured) {
    return null;
  }

  try {
    const supabase = await createClient();

    // Check explicit Bearer token header first if provided (e.g. API / integration clients)
    const authHeader = req?.headers.get("authorization") || req?.headers.get("Authorization");
    if (authHeader && /^Bearer\s+/i.test(authHeader)) {
      const jwt = authHeader.replace(/^Bearer\s+/i, "").trim();
      if (jwt) {
        const { data, error } = await supabase.auth.getUser(jwt);
        if (!error && data?.user?.id) {
          return {
            id: data.user.id,
            email: data.user.email || "",
          };
        }
      }
      return null;
    }

    // Standard SSR cookie session verification via Supabase Auth server
    const { data, error } = await supabase.auth.getUser();
    if (error || !data?.user?.id) {
      return null;
    }

    return {
      id: data.user.id,
      email: data.user.email || "",
    };
  } catch {
    return null;
  }
}

/**
 * Strict tenant ownership predicate: rejects null/unowned and cross-tenant ownerIds.
 */
export function assertOwnership(
  recordOwnerId: string | null | undefined,
  userId: string
): boolean {
  return Boolean(recordOwnerId && userId && recordOwnerId === userId);
}

export function unauthorizedResponse(message = "Authentication required") {
  return NextResponse.json({ success: false, error: message }, { status: 401 });
}

export function forbiddenResponse(message = "Forbidden: resource belongs to another account") {
  return NextResponse.json({ success: false, error: message }, { status: 403 });
}
