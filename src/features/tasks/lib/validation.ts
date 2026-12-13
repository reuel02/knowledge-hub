import { z } from "zod";
import { isValidISODate } from "@/utils/dates";

const isoDateSchema = z
  .string()
  .refine(isValidISODate, "Invalid calendar date (expected YYYY-MM-DD).");

export const taskInputSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "Task title is required.")
      .max(200, "Task title cannot exceed 200 characters."),
    notes: z
      .string()
      .trim()
      .max(1000, "Notes cannot exceed 1000 characters.")
      .optional()
      .nullable(),
    recurrenceType: z.enum([
      "none",
      "daily",
      "weekly",
      "monthly",
      "yearly",
      "custom",
    ]),
    recurrenceConfig: z
      .object({
        interval: z.number().int().min(1).max(365).optional(),
        unit: z.enum(["day", "week", "month", "year"]).optional(),
        daysOfWeek: z.array(z.number().int().min(0).max(6)).optional(),
      })
      .default({}),
    startDate: isoDateSchema,
    endDate: isoDateSchema.optional().nullable(),
    isActive: z.boolean().default(true),
  })
  .superRefine((data, ctx) => {
    if (data.endDate && data.endDate < data.startDate) {
      ctx.addIssue({
        code: "custom",
        path: ["endDate"],
        message: "End date must be on or after the start date.",
      });
    }
  });

export const toggleOccurrenceSchema = z.object({
  taskId: z.string().uuid("Invalid task ID."),
  occurrenceDate: isoDateSchema,
  completed: z.boolean(),
});
