import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { normalizeTimeZone } from "@/utils/dates";
import { getSupabasePublicConfig } from "./config";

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

export async function createSupabaseServerClient(): Promise<SupabaseClient | null> {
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
}

export interface AuthenticatedContext {
  supabase: SupabaseClient;
  user: User;
  timezone: string;
}

/**
 * Verifies the user via Supabase Auth server (`getUser()`) for API route handlers
 * and throws an AppError (401/503) if unauthenticated or unconfigured.
 */
export async function requireApiAuth(): Promise<AuthenticatedContext> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    throw new AppError(
      "Supabase is not configured. Set environment variables in .env.local.",
      503,
      "SUPABASE_UNCONFIGURED",
    );
  }

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
  }

  const cookieStore = await cookies();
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

/**
 * Verifies the user inside Server Components / Layouts and redirects to /login
 * when unauthenticated or when Supabase is not yet configured.
 */
export async function requirePageAuth(): Promise<AuthenticatedContext> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    redirect("/login");
  }

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    redirect("/login");
  }

  const cookieStore = await cookies();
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
