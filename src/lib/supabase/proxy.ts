import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "./database.types";

const PROTECTED_PREFIXES = [
  "/home",
  "/projects",
  "/project",
  "/creative-lab",
  "/color-lab",
  "/explore",
  "/library",
  "/clients",
  "/brand-brain",
  "/visual-dna",
  "/ask-board",
  "/reference-intelligence",
  "/brand-coherence",
  "/direction-clash",
  "/creative-alternatives",
  "/evolution-timeline",
  "/brand-in-the-wild",
  "/client-approval",
  "/settings",
];

function isProtectedWorkspacePath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  const pathname = request.nextUrl.pathname;

  if (!supabaseUrl || !supabaseKey) {
    // Fail closed for protected studio UI routes if auth provider config is absent
    if (isProtectedWorkspacePath(pathname)) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/auth";
      loginUrl.searchParams.set("redirectTo", pathname);
      return NextResponse.redirect(loginUrl);
    }
    return supabaseResponse;
  }

  const supabase = createServerClient<Database>(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  // Verify signed JWT claims and keep SSR cookies refreshed
  const { data } = await supabase.auth.getClaims();
  const hasVerifiedUser = Boolean(data?.claims?.sub);

  if (!hasVerifiedUser && isProtectedWorkspacePath(pathname)) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/auth";
    loginUrl.searchParams.set("redirectTo", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (hasVerifiedUser && pathname === "/auth") {
    const homeUrl = request.nextUrl.clone();
    homeUrl.pathname = "/home";
    homeUrl.searchParams.delete("redirectTo");
    return NextResponse.redirect(homeUrl);
  }

  return supabaseResponse;
}
