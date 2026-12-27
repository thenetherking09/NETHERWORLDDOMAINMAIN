import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabasePublicConfig, hasSupabasePublicConfig } from "./env";

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  // The public entrance remains renderable before Supabase credentials are
  // configured. Authentication routes activate as soon as valid keys exist.
  if (!hasSupabasePublicConfig()) {
    if (request.nextUrl.pathname.startsWith("/gallery-archive/")) {
      return NextResponse.redirect(new URL("/realm", request.url));
    }
    return response;
  }

  const { url, key } = getSupabasePublicConfig();

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });

        response = NextResponse.next({ request });

        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  // Refresh and verify the cookie-backed token. Repository gallery assets
  // are static files, so their URLs must be protected here as well as on the
  // authenticated gallery pages.
  const { data: claimsData } = await supabase.auth.getClaims();
  if (request.nextUrl.pathname.startsWith("/gallery-archive/")) {
    const memberId = claimsData?.claims?.sub;
    if (!memberId) {
      const denied = NextResponse.redirect(new URL("/realm", request.url));
      response.cookies.getAll().forEach((cookie) => denied.cookies.set(cookie));
      return denied;
    }

    const { data: profile, error } = await supabase
      .from("profiles")
      .select("account_status")
      .eq("id", memberId)
      .maybeSingle();
    if (error || profile?.account_status !== "ACTIVE") {
      const denied = NextResponse.redirect(new URL("/realm?error=account-restricted", request.url));
      response.cookies.getAll().forEach((cookie) => denied.cookies.set(cookie));
      return denied;
    }
  }

  return response;
}
