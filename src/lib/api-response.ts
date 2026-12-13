import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AppError } from "@/lib/supabase/server";

export function jsonOk<T>(data: T, status = 200): NextResponse {
  return NextResponse.json(data, { status });
}

export function jsonError(error: unknown): NextResponse {
  if (error instanceof AppError) {
    return NextResponse.json(
      { error: error.message, code: error.code },
      { status: error.status },
    );
  }

  if (error instanceof ZodError) {
    const firstIssue = error.issues[0];
    return NextResponse.json(
      {
        error: firstIssue?.message ?? "Validation error",
        code: "VALIDATION_ERROR",
        issues: error.issues,
      },
      { status: 400 },
    );
  }

  if (error instanceof Error) {
    return NextResponse.json(
      { error: error.message, code: "INTERNAL_ERROR" },
      { status: 500 },
    );
  }

  return NextResponse.json(
    { error: "Unexpected server error", code: "INTERNAL_ERROR" },
    { status: 500 },
  );
}
