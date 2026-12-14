import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError } from "@/lib/api-response";
import { isValidModuleId, MODULE_COOKIE_NAME } from "@/lib/modules/registry";
import { AppError, requireApiAuth } from "@/lib/supabase/server";

const moduleUpdateSchema = z.object({
  moduleId: z.string().trim().min(1).max(32),
});

export async function PATCH(request: Request) {
  try {
    const { supabase, user } = await requireApiAuth();
    const body: unknown = await request.json();
    const { moduleId } = moduleUpdateSchema.parse(body);

    if (!isValidModuleId(moduleId)) {
      throw new AppError("Unknown module identifier.", 400, "INVALID_MODULE");
    }

    const { error } = await supabase
      .from("profiles")
      .update({ last_active_module: moduleId })
      .eq("id", user.id);

    if (error) {
      // Gracefully ignore missing column if Phase 3 SQL migrations are pending;
      // the cookie still preserves preference immediately.
      const isMissingColumn =
        error.code === "PGRST204" ||
        error.code === "42703" ||
        error.message.includes("last_active_module");
      if (!isMissingColumn) {
        throw new AppError(error.message, 500, "PROFILE_UPDATE_FAILED");
      }
    }

    const response = NextResponse.json({ moduleId });
    response.cookies.set(MODULE_COOKIE_NAME, moduleId, {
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
