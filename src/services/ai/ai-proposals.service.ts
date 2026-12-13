import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { createDeck, listDecks } from "@/features/flashcards/services/decks.service";
import { createFlashcard } from "@/features/flashcards/services/flashcards.service";
import { markdownToTiptapDoc } from "@/features/notes/lib/tiptap-utils";
import {
  createNote,
  createNotebook,
  getNoteById,
  listNotebooks,
  updateNote,
} from "@/features/notes/services/notes.service";
import { createTask, updateTask } from "@/features/tasks/services/tasks.service";
import { AppError } from "@/lib/supabase/server";
import type { AIActionProposalRecord, AIActionType } from "@/types/ai";
import type { CardType, RecurrenceType } from "@/types/database";

interface ProposalRow {
  id: string;
  user_id: string;
  conversation_id: string | null;
  message_id: string | null;
  action_type: string;
  summary: string;
  payload: Record<string, unknown>;
  status: string;
  result: Record<string, unknown> | null;
  error_message: string | null;
  decided_at: string | null;
  created_at: string;
  updated_at: string;
}

function mapProposalRow(row: ProposalRow): AIActionProposalRecord {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    messageId: row.message_id,
    actionType: row.action_type as AIActionType,
    summary: row.summary,
    payload: row.payload,
    status: row.status as AIActionProposalRecord["status"],
    result: row.result,
    errorMessage: row.error_message,
    decidedAt: row.decided_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function createActionProposal(
  supabase: SupabaseClient,
  userId: string,
  input: {
    conversationId?: string | null;
    messageId?: string | null;
    actionType: AIActionType;
    summary: string;
    payload: Record<string, unknown>;
  },
): Promise<AIActionProposalRecord> {
  const { data, error } = await supabase
    .from("ai_action_proposals")
    .insert({
      user_id: userId,
      conversation_id: input.conversationId ?? null,
      message_id: input.messageId ?? null,
      action_type: input.actionType,
      summary: input.summary,
      payload: input.payload,
      status: "pending",
    })
    .select("*")
    .single<ProposalRow>();

  if (error || !data) {
    throw new AppError(
      error?.message || "Failed to persist action proposal.",
      500,
      "PROPOSAL_CREATE_FAILED",
    );
  }

  return mapProposalRow(data);
}

export async function listProposalsForConversation(
  supabase: SupabaseClient,
  userId: string,
  conversationId: string,
): Promise<AIActionProposalRecord[]> {
  const { data, error } = await supabase
    .from("ai_action_proposals")
    .select("*")
    .eq("user_id", userId)
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: true })
    .returns<ProposalRow[]>();

  if (error) {
    throw new AppError(error.message, 500, "PROPOSALS_FETCH_FAILED");
  }

  return (data ?? []).map(mapProposalRow);
}

const flashcardCardSchema = z.object({
  card_type: z.enum(["basic", "qa", "fill_in_blank"]).default("basic"),
  front_text: z.string().trim().min(1),
  back_text: z.string().trim().min(1),
  blank_text: z.string().trim().optional(),
});

const proposeFlashcardsPayloadSchema = z.object({
  deck_id: z.string().uuid().optional(),
  deck_name: z.string().trim().min(1).max(120).optional(),
  cards: z.array(flashcardCardSchema).min(1).max(20),
});

const proposedTaskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  notes: z.string().trim().max(1000).optional().nullable(),
  recurrence_type: z
    .enum(["none", "daily", "weekly", "monthly", "yearly", "custom"])
    .default("none"),
  days_of_week: z.array(z.number().int().min(0).max(6)).optional(),
  interval: z.number().int().min(1).max(365).optional(),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  end_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .nullable(),
});

const studyPlanPayloadSchema = z.object({
  plan_title: z.string().trim().min(1).max(160),
  rationale: z.string().trim().optional(),
  tasks: z.array(proposedTaskSchema).min(1).max(15),
});

const taskUpdatePayloadSchema = z.object({
  task_id: z.string().uuid(),
  title: z.string().trim().min(1).max(200).optional(),
  notes: z.string().trim().max(1000).optional().nullable(),
  is_active: z.boolean().optional(),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  end_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .nullable(),
});

const noteCreatePayloadSchema = z.object({
  notebook_id: z.string().uuid().optional(),
  notebook_name: z.string().trim().min(1).max(120).optional(),
  title: z.string().trim().min(1).max(200),
  markdown_content: z.string().min(1),
});

const noteUpdatePayloadSchema = z.object({
  note_id: z.string().uuid(),
  mode: z.enum(["append", "replace"]).default("append"),
  title: z.string().trim().min(1).max(200).optional(),
  markdown_content: z.string().min(1),
});

export async function approveAndExecuteProposal(
  supabase: SupabaseClient,
  userId: string,
  timeZone: string,
  proposalId: string,
  editedPayload?: Record<string, unknown>,
): Promise<AIActionProposalRecord> {
  const { data: row, error } = await supabase
    .from("ai_action_proposals")
    .select("*")
    .eq("id", proposalId)
    .eq("user_id", userId)
    .single<ProposalRow>();

  if (error || !row) {
    throw new AppError("Action proposal not found.", 404, "PROPOSAL_NOT_FOUND");
  }

  if (row.status !== "pending") {
    throw new AppError(
      `Proposal has already been processed (${row.status}).`,
      409,
      "PROPOSAL_ALREADY_DECIDED",
    );
  }

  const effectivePayload = editedPayload ?? row.payload;
  const nowISO = new Date().toISOString();

  try {
    let result: Record<string, unknown> = {};

    switch (row.action_type as AIActionType) {
      case "create_flashcards_proposal": {
        const parsed = proposeFlashcardsPayloadSchema.parse(effectivePayload);
        const decks = await listDecks(supabase, userId, timeZone);
        let targetDeckId = parsed.deck_id;
        if (!targetDeckId || !decks.some((d) => d.id === targetDeckId)) {
          const matchedByName = parsed.deck_name
            ? decks.find(
                (d) =>
                  d.name.toLowerCase() === parsed.deck_name!.toLowerCase(),
              )
            : decks[0];
          if (matchedByName) {
            targetDeckId = matchedByName.id;
          } else {
            const newDeck = await createDeck(supabase, userId, {
              name: parsed.deck_name || "AI Generated Deck",
              description: "Created from AI Assistant proposal",
            });
            targetDeckId = newDeck.id;
          }
        }

        const createdIds: string[] = [];
        for (const card of parsed.cards) {
          let cardType: CardType = card.card_type;
          const typeData: {
            blank_start?: number;
            blank_end?: number;
            blank_text?: string;
          } = {};

          if (cardType === "fill_in_blank") {
            const blank = card.blank_text?.trim();
            const idx = blank
              ? card.front_text.toLowerCase().indexOf(blank.toLowerCase())
              : -1;
            if (blank && idx >= 0) {
              typeData.blank_start = idx;
              typeData.blank_end = idx + blank.length;
              typeData.blank_text = card.front_text.slice(
                idx,
                idx + blank.length,
              );
            } else {
              cardType = "qa";
            }
          }

          const created = await createFlashcard(supabase, userId, {
            deckId: targetDeckId,
            cardType,
            frontContent: [{ text: card.front_text, highlight: "none" }],
            backContent: [{ text: card.back_text, highlight: "none" }],
            typeData,
            categoryIds: [],
          });
          createdIds.push(created.id);
        }

        result = {
          deckId: targetDeckId,
          createdCount: createdIds.length,
          createdIds,
        };
        break;
      }

      case "create_study_plan_proposal": {
        const parsed = studyPlanPayloadSchema.parse(effectivePayload);
        const createdIds: string[] = [];
        for (const taskItem of parsed.tasks) {
          const created = await createTask(supabase, userId, {
            title: taskItem.title,
            notes: taskItem.notes ?? null,
            recurrenceType: taskItem.recurrence_type as RecurrenceType,
            recurrenceConfig: {
              interval: taskItem.interval ?? 1,
              daysOfWeek: taskItem.days_of_week,
              unit: taskItem.recurrence_type === "custom" ? "day" : undefined,
            },
            startDate: taskItem.start_date,
            endDate: taskItem.end_date ?? null,
            isActive: true,
          });
          createdIds.push(created.id);
        }
        result = {
          createdCount: createdIds.length,
          createdIds,
        };
        break;
      }

      case "create_task_proposal": {
        const parsed = proposedTaskSchema.parse(effectivePayload);
        const created = await createTask(supabase, userId, {
          title: parsed.title,
          notes: parsed.notes ?? null,
          recurrenceType: parsed.recurrence_type as RecurrenceType,
          recurrenceConfig: {
            interval: parsed.interval ?? 1,
            daysOfWeek: parsed.days_of_week,
            unit: parsed.recurrence_type === "custom" ? "day" : undefined,
          },
          startDate: parsed.start_date,
          endDate: parsed.end_date ?? null,
          isActive: true,
        });
        result = { taskId: created.id, title: created.title };
        break;
      }

      case "update_task_proposal": {
        const parsed = taskUpdatePayloadSchema.parse(effectivePayload);
        const updated = await updateTask(supabase, userId, parsed.task_id, {
          title: parsed.title,
          notes: parsed.notes,
          isActive: parsed.is_active,
          startDate: parsed.start_date,
          endDate: parsed.end_date,
        });
        result = { taskId: updated.id, title: updated.title };
        break;
      }

      case "create_note_proposal": {
        const parsed = noteCreatePayloadSchema.parse(effectivePayload);
        const notebooks = await listNotebooks(supabase, userId);
        let notebookId = parsed.notebook_id;
        if (!notebookId || !notebooks.some((n) => n.id === notebookId)) {
          const matched = parsed.notebook_name
            ? notebooks.find(
                (n) =>
                  n.name.toLowerCase() === parsed.notebook_name!.toLowerCase(),
              )
            : notebooks[0];
          if (matched) {
            notebookId = matched.id;
          } else {
            const createdNb = await createNotebook(supabase, userId, {
              name: parsed.notebook_name || "Study Notes",
            });
            notebookId = createdNb.id;
          }
        }
        const doc = markdownToTiptapDoc(parsed.markdown_content);
        const created = await createNote(supabase, userId, {
          notebookId,
          title: parsed.title,
          content: doc,
        });
        result = { noteId: created.id, title: created.title };
        break;
      }

      case "update_note_proposal": {
        const parsed = noteUpdatePayloadSchema.parse(effectivePayload);
        const existing = await getNoteById(supabase, userId, parsed.note_id);
        const newDoc = markdownToTiptapDoc(parsed.markdown_content);
        const finalDoc =
          parsed.mode === "append"
            ? {
                type: "doc" as const,
                content: [...existing.content.content, ...newDoc.content],
              }
            : newDoc;
        const updated = await updateNote(supabase, userId, parsed.note_id, {
          title: parsed.title ?? existing.title,
          content: finalDoc,
        });
        result = { noteId: updated.id, title: updated.title };
        break;
      }

      default:
        throw new AppError(
          `Unsupported proposal action type: ${row.action_type}`,
          400,
          "UNSUPPORTED_PROPOSAL",
        );
    }

    const { data: updatedRow, error: updError } = await supabase
      .from("ai_action_proposals")
      .update({
        payload: effectivePayload,
        status: "executed",
        result,
        error_message: null,
        decided_at: nowISO,
      })
      .eq("id", proposalId)
      .eq("user_id", userId)
      .select("*")
      .single<ProposalRow>();

    if (updError || !updatedRow) {
      throw new AppError(
        updError?.message || "Failed to record proposal execution.",
        500,
        "PROPOSAL_UPDATE_FAILED",
      );
    }

    return mapProposalRow(updatedRow);
  } catch (err) {
    const errorMessage =
      err instanceof Error ? err.message : "Failed to execute proposal.";
    await supabase
      .from("ai_action_proposals")
      .update({
        status: "failed",
        error_message: errorMessage,
        decided_at: nowISO,
      })
      .eq("id", proposalId)
      .eq("user_id", userId);
    throw err;
  }
}

export async function rejectProposal(
  supabase: SupabaseClient,
  userId: string,
  proposalId: string,
): Promise<AIActionProposalRecord> {
  const { data, error } = await supabase
    .from("ai_action_proposals")
    .update({
      status: "rejected",
      decided_at: new Date().toISOString(),
    })
    .eq("id", proposalId)
    .eq("user_id", userId)
    .eq("status", "pending")
    .select("*")
    .single<ProposalRow>();

  if (error || !data) {
    throw new AppError(
      "Pending proposal not found or already decided.",
      404,
      "PROPOSAL_NOT_FOUND",
    );
  }

  return mapProposalRow(data);
}
