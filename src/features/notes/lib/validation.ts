import { z } from "zod";

export const notebookInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Notebook name is required.")
    .max(120, "Notebook name cannot exceed 120 characters."),
  description: z
    .string()
    .trim()
    .max(500, "Description cannot exceed 500 characters.")
    .optional()
    .nullable(),
});

export const createNoteInputSchema = z.object({
  notebookId: z.string().uuid("Please choose a valid notebook."),
  title: z
    .string()
    .trim()
    .min(1, "Note title is required.")
    .max(240, "Note title cannot exceed 240 characters.")
    .default("Untitled"),
  content: z.record(z.string(), z.unknown()).optional(),
  plainText: z.string().optional(),
});

export const updateNoteInputSchema = z.object({
  notebookId: z.string().uuid("Please choose a valid notebook.").optional(),
  title: z
    .string()
    .trim()
    .min(1, "Note title cannot be empty.")
    .max(240, "Note title cannot exceed 240 characters.")
    .optional(),
  content: z.record(z.string(), z.unknown()).optional(),
  plainText: z.string().optional(),
});
