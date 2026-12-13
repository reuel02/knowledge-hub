import { NextRequest } from "next/server";
import { z } from "zod";
import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import {
  getAIUsageDashboard,
  recordUsageAdjustment,
} from "@/services/ai/ai-budget.service";

const adjustmentSchema = z.object({
  amountUsd: z
    .number()
    .finite()
    .min(-1000, "Adjustment amount too small")
    .max(1000, "Adjustment amount too large")
    .refine((n) => n !== 0, "Adjustment amount cannot be 0"),
  reason: z.string().trim().min(2, "Provide a brief reason").max(240),
  usageDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format")
    .optional(),
});

export async function POST(req: NextRequest) {
  try {
    const { supabase, user, timezone } = await requireApiAuth();
    const body: unknown = await req.json();
    const parsed = adjustmentSchema.parse(body);

    const adjustment = await recordUsageAdjustment(supabase, {
      userId: user.id,
      timeZone: timezone,
      amountUsd: parsed.amountUsd,
      reason: parsed.reason,
      usageDate: parsed.usageDate,
    });

    const dashboard = await getAIUsageDashboard(supabase, user.id, timezone);
    return jsonOk({ adjustment, dashboard }, 201);
  } catch (err) {
    return jsonError(err);
  }
}
