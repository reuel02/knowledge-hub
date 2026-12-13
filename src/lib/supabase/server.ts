import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { normalizeTimeZone } from "@/utils/dates";
import { getSupabasePublicConfig, hasSupabaseAuthCookie } from "./config";

export const TIMEZONE_COOKIE_NAME = "kh_tz";

export class AppError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status = 400, code = "BAD_REQUEST") {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
  }
}

export interface AuthUser {
  id: string;
  email: string;
}

export interface AuthenticatedContext {
  supabase: SupabaseClient;
  user: AuthUser;
  timezone: string;
}

export interface PageUserProfile {
  email: string;
  fullName: string | null;
  timezone: string;
}

export const createSupabaseServerClient = cache(
  async (): Promise<SupabaseClient | null> => {
    const config = getSupabasePublicConfig();
    if (!config) {
      return null;
    }

    const cookieStore = await cookies();

    return createServerClient(config.url, config.anonKey, {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Called inside a Server Component where mutating response cookies is not allowed.
            // Proxy refreshes auth cookies cleanly before rendering.
          }
        },
      },
    });
  },
);

/**
 * Verifies the active session via `supabase.auth.getClaims()`.
 * Uses cached JWKS + WebCrypto locally when asymmetric signing keys are active
 * and falls back to the Auth server for symmetric HS256 JWTs.
 */
export async function getVerifiedSessionUser(
  supabase: SupabaseClient,
): Promise<AuthUser | null> {
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data || typeof data.claims.sub !== "string" || data.claims.sub.length === 0) {
    return null;
  }

  return {
    id: data.claims.sub,
    email: typeof data.claims.email === "string" ? data.claims.email : "",
  };
}

/**
 * Verifies the user via Supabase Auth (`getClaims()`) for API route handlers
 * and throws an AppError (401/503) if unauthenticated or unconfigured.
 */
export async function requireApiAuth(): Promise<AuthenticatedContext> {
  const config = getSupabasePublicConfig();
  if (!config) {
    throw new AppError(
      "Supabase is not configured. Set environment variables in .env.local.",
      503,
      "SUPABASE_UNCONFIGURED",
    );
  }

  const cookieStore = await cookies();
  if (!hasSupabaseAuthCookie(cookieStore.getAll())) {
    throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    throw new AppError(
      "Supabase is not configured. Set environment variables in .env.local.",
      503,
      "SUPABASE_UNCONFIGURED",
    );
  }

  const user = await getVerifiedSessionUser(supabase);
  if (!user) {
    throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
  }

  const cookieTz = cookieStore.get(TIMEZONE_COOKIE_NAME)?.value;
  let timezone = normalizeTimeZone(cookieTz);

  if (!cookieTz) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("timezone")
      .eq("id", user.id)
      .maybeSingle<{ timezone: string }>();

    if (profile?.timezone) {
      timezone = normalizeTimeZone(profile.timezone);
    }
  }

  return { supabase, user, timezone };
}

interface CachedPageSession extends AuthenticatedContext {
  fullName?: string | null;
}

const getCachedPageSession = cache(async (): Promise<CachedPageSession> => {
  await io();

  const config = getSupabasePublicConfig();
  if (!config) {
    redirect("/login");
  }

  const cookieStore = await cookies();
  if (!hasSupabaseAuthCookie(cookieStore.getAll())) {
    redirect("/login");
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    redirect("/login");
  }

  const user = await getVerifiedSessionUser(supabase);
  if (!user) {
    redirect("/login");
  }

  const cookieTz = cookieStore.get(TIMEZONE_COOKIE_NAME)?.value;
  if (cookieTz) {
    return {
      supabase,
      user,
      timezone: normalizeTimeZone(cookieTz),
    };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("timezone, full_name")
    .eq("id", user.id)
    .maybeSingle<{ timezone: string; full_name: string | null }>();

  return {
    supabase,
    user,
    timezone: normalizeTimeZone(profile?.timezone),
    fullName: profile?.full_name ?? null,
  };
});

/**
 * Verifies the user inside Server Components / Layouts and redirects to /login
 * when unauthenticated or when Supabase is not yet configured.
 */
export async function requirePageAuth(): Promise<AuthenticatedContext> {
  await io();
  const { supabase, user, timezone } = await getCachedPageSession();
  return { supabase, user, timezone };
}

export const getPageUserProfile = cache(
  async (): Promise<PageUserProfile> => {
    await io();
    const session = await getCachedPageSession();

    if (session.fullName !== undefined) {
      return {
        email: session.user.email,
        fullName: session.fullName,
        timezone: session.timezone,
      };
    }

    const { data: profile } = await session.supabase
      .from("profiles")
      .select("full_name")
      .eq("id", session.user.id)
      .maybeSingle<{ full_name: string | null }>();

    return {
      email: session.user.email,
      fullName: profile?.full_name ?? null,
      timezone: session.timezone,
    };
  },
);
