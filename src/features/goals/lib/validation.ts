import { z } from "zod";
import { getDaysInMonth } from "@/utils/dates";

export const monthlyGoalInputSchema = z
  .object({
    year: z.number().int().min(2000).max(2100),
    month: z.number().int().min(1).max(12),
    targetDays: z.number().int().min(1).max(31),
  })
  .superRefine((data, ctx) => {
    const maxDays = getDaysInMonth(data.year, data.month);
    if (data.targetDays > maxDays) {
      ctx.addIssue({
        code: "custom",
        path: ["targetDays"],
        message: `Target days cannot exceed ${maxDays} days for the selected month.`,
      });
    }
  });

export const monthlyGoalPatchSchema = z.object({
  targetDays: z.number().int().min(1).max(31),
});
