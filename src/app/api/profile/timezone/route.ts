import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError } from "@/lib/api-response";
import {
  AppError,
  requireApiAuth,
  TIMEZONE_COOKIE_NAME,
} from "@/lib/supabase/server";
import { isValidTimeZone } from "@/utils/dates";

const timezoneSchema = z.object({
  timezone: z.string().min(1).max(100),
});

export async function PATCH(request: Request) {
  try {
    const { supabase, user } = await requireApiAuth();
    const body: unknown = await request.json();
    const { timezone } = timezoneSchema.parse(body);

    if (!isValidTimeZone(timezone)) {
      throw new AppError("Invalid IANA timezone identifier.", 400, "INVALID_TIMEZONE");
    }

    const { error } = await supabase
      .from("profiles")
      .update({ timezone })
      .eq("id", user.id);

    if (error) {
      throw new AppError(error.message, 500, "PROFILE_UPDATE_FAILED");
    }

    const response = NextResponse.json({ timezone });
    response.cookies.set(TIMEZONE_COOKIE_NAME, timezone, {
      httpOnly: false,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });

    return response;
  } catch (error) {
    return jsonError(error);
  }
}
