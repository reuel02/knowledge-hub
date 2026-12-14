import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  getModuleById,
  getProtectedRoutePrefixes,
  isValidModuleId,
  MODULE_COOKIE_NAME,
} from "@/lib/modules/registry";
import { getSupabasePublicConfig, hasSupabaseAuthCookie } from "./config";

const PROTECTED_PREFIXES = getProtectedRoutePrefixes();

const AUTH_ROUTES = ["/login", "/signup"];

export async function updateSession(request: NextRequest): Promise<NextResponse> {
  const config = getSupabasePublicConfig();
  const { pathname } = request.nextUrl;

  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
  const isAuthPage = AUTH_ROUTES.some((route) => pathname.startsWith(route));

  if (!config) {
    if (isProtected) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next({ request });
  }

  const hasAuthCookie = hasSupabaseAuthCookie(request.cookies.getAll());
  if (!hasAuthCookie) {
    if (isProtected) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      loginUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({
    request,
  });

  const supabase = createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({
          request,
        });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
        for (const [key, value] of Object.entries(headers)) {
          response.headers.set(key, value);
        }
      },
    },
  });

  const { data, error } = await supabase.auth.getClaims();
  const hasValidSession = Boolean(!error && data?.claims?.sub);

  if (!hasValidSession && isProtected) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (hasValidSession && isAuthPage) {
    const cookieModule = request.cookies.get(MODULE_COOKIE_NAME)?.value;
    const targetModule = getModuleById(
      isValidModuleId(cookieModule) ? cookieModule : undefined,
    );
    const targetUrl = request.nextUrl.clone();
    targetUrl.pathname = targetModule.defaultHref;
    return NextResponse.redirect(targetUrl);
  }

  return response;
}

