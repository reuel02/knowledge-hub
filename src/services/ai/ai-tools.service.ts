import type { SupabaseClient } from "@supabase/supabase-js";
import { getDashboardData } from "@/features/dashboard/services/dashboard.service";
import { listCategories } from "@/features/flashcards/services/categories.service";
import { listDecks } from "@/features/flashcards/services/decks.service";
import { listFlashcards } from "@/features/flashcards/services/flashcards.service";
import {
  getNoteById,
  listNotebooks,
  listNotes,
} from "@/features/notes/services/notes.service";
import {
  getTaskOccurrencesForRange,
  listTaskDefinitions,
} from "@/features/tasks/services/tasks.service";
import { ALL_ALLOWED_TOOL_NAMES } from "@/lib/ai/tools/declarations";
import type {
  AIActionProposalRecord,
  AISettingsRecord,
  AIToolCallTrace,
} from "@/types/ai";
import type { CardSchedulingState } from "@/types/database";
import { addDaysToISODate, getLocalToday } from "@/utils/dates";
import { createActionProposal } from "./ai-proposals.service";
import { computeStudyAnalytics } from "./study-analytics.service";

export interface ExecutedToolResult {
  trace: AIToolCallTrace;
  responseForModel: Record<string, unknown>;
  createdProposal?: AIActionProposalRecord;
}

export async function executeControlledToolCall(
  supabase: SupabaseClient,
  params: {
    userId: string;
    timeZone: string;
    settings: AISettingsRecord;
    conversationId: string;
    toolName: string;
    args: Record<string, unknown>;
  },
): Promise<ExecutedToolResult> {
  const { userId, timeZone, settings, conversationId, toolName, args } = params;

  if (!ALL_ALLOWED_TOOL_NAMES.has(toolName)) {
    return {
      trace: {
        name: toolName,
        args,
        status: "rejected",
        summary: `Rejected disallowed tool call "${toolName}".`,
      },
      responseForModel: {
        error: `Tool "${toolName}" is not permitted.`,
      },
    };
  }

  try {
    switch (toolName) {
      case "get_study_overview": {
        if (!settings.useStudyContext) {
          return {
            trace: {
              name: toolName,
              args,
              status: "rejected",
              summary: "Study overview blocked by Privacy settings.",
            },
            responseForModel: {
              blocked: "Study metrics access is disabled in AI Settings -> Privacy.",
            },
          };
        }
        const dash = await getDashboardData(supabase, userId, timeZone);
        return {
          trace: {
            name: toolName,
            args,
            status: "executed",
            summary: "Read today's streak, due cards, goals, and tasks.",
          },
          responseForModel: {
            today: dash.today,
            streak: dash.streak,
            monthlyGoal: dash.monthlyGoal,
            flashcards: dash.flashcards,
            todayTasks: dash.todayTasks.map((t) => ({
              id: t.taskId,
              title: t.title,
              status: t.status,
              recurrence: t.recurrenceSummary,
            })),
          },
        };
      }

      case "search_notes": {
        if (!settings.useNotesContext) {
          return {
            trace: {
              name: toolName,
              args,
              status: "rejected",
              summary: "Notes access blocked by Privacy settings.",
            },
            responseForModel: {
              blocked: "Notes access is disabled in AI Settings -> Privacy.",
            },
          };
        }
        const query =
          typeof args.query === "string" ? args.query.trim() : undefined;
        const limit =
          typeof args.limit === "number"
            ? Math.min(10, Math.max(1, Math.round(args.limit)))
            : 5;
        const [notebooks, notes] = await Promise.all([
          listNotebooks(supabase, userId),
          listNotes(supabase, userId, { search: query }),
        ]);

        return {
          trace: {
            name: toolName,
            args,
            status: "executed",
            summary: `Searched notes (${notes.length} matched).`,
          },
          responseForModel: {
            notebooks: notebooks.map((nb) => ({
              id: nb.id,
              name: nb.name,
              noteCount: nb.noteCount,
            })),
            notes: notes.slice(0, limit).map((n) => ({
              id: n.id,
              title: n.title,
              notebookId: n.notebookId,
              notebookName: n.notebookName,
              excerpt: n.plainText.slice(0, 260),
              updatedAt: n.updatedAt,
            })),
          },
        };
      }

      case "get_note_content": {
        if (!settings.useNotesContext) {
          return {
            trace: {
              name: toolName,
              args,
              status: "rejected",
              summary: "Notes access blocked by Privacy settings.",
            },
            responseForModel: {
              blocked: "Notes access is disabled in AI Settings -> Privacy.",
            },
          };
        }
        const noteId = typeof args.note_id === "string" ? args.note_id : "";
        const note = await getNoteById(supabase, userId, noteId);
        return {
          trace: {
            name: toolName,
            args,
            status: "executed",
            summary: `Read note "${note.title}".`,
          },
          responseForModel: {
            id: note.id,
            title: note.title,
            notebookName: note.notebookName,
            plainText: note.plainText.slice(0, 6000),
            updatedAt: note.updatedAt,
          },
        };
      }

      case "list_decks_and_categories": {
        if (!settings.useFlashcardsContext) {
          return {
            trace: {
              name: toolName,
              args,
              status: "rejected",
              summary: "Flashcards access blocked by Privacy settings.",
            },
            responseForModel: {
              blocked: "Flashcards access is disabled in AI Settings -> Privacy.",
            },
          };
        }
        const [decks, categories] = await Promise.all([
          listDecks(supabase, userId, timeZone),
          listCategories(supabase, userId),
        ]);
        return {
          trace: {
            name: toolName,
            args,
            status: "executed",
            summary: `Listed ${decks.length} deck(s) and ${categories.length} category/categories.`,
          },
          responseForModel: { decks, categories },
        };
      }

      case "search_flashcards": {
        if (!settings.useFlashcardsContext) {
          return {
            trace: {
              name: toolName,
              args,
              status: "rejected",
              summary: "Flashcards access blocked by Privacy settings.",
            },
            responseForModel: {
              blocked: "Flashcards access is disabled in AI Settings -> Privacy.",
            },
          };
        }
        const limit =
          typeof args.limit === "number"
            ? Math.min(15, Math.max(1, Math.round(args.limit)))
            : 8;
        const cards = await listFlashcards(supabase, userId, {
          search: typeof args.query === "string" ? args.query.trim() : undefined,
          deckId: typeof args.deck_id === "string" ? args.deck_id : undefined,
          state:
            args.state === "new" ||
            args.state === "learning" ||
            args.state === "review" ||
            args.state === "relearning"
              ? (args.state as CardSchedulingState)
              : undefined,
        });
        return {
          trace: {
            name: toolName,
            args,
            status: "executed",
            summary: `Found ${cards.length} matching flashcard(s).`,
          },
          responseForModel: {
            totalMatched: cards.length,
            cards: cards.slice(0, limit).map((c) => ({
              id: c.id,
              deckId: c.deckId,
              deckName: c.deckName,
              cardType: c.cardType,
              front: c.frontPlain,
              back: c.backPlain,
              state: c.scheduling.state,
              lapses: c.scheduling.lapses,
              due: c.scheduling.due,
            })),
          },
        };
      }

      case "list_tasks": {
        const daysAhead =
          typeof args.days_ahead === "number"
            ? Math.min(30, Math.max(1, Math.round(args.days_ahead)))
            : 7;
        const today = getLocalToday(timeZone);
        const end = addDaysToISODate(today, daysAhead - 1);
        const [definitions, occurrences] = await Promise.all([
          listTaskDefinitions(supabase, userId),
          getTaskOccurrencesForRange(supabase, userId, today, end),
        ]);
        return {
          trace: {
            name: toolName,
            args,
            status: "executed",
            summary: `Listed ${definitions.length} task definitions and ${occurrences.length} upcoming occurrences.`,
          },
          responseForModel: {
            definitions: definitions.slice(0, 20).map((d) => ({
              id: d.id,
              title: d.title,
              recurrenceType: d.recurrence_type,
              startDate: d.start_date,
              endDate: d.end_date,
              isActive: d.is_active,
            })),
            upcomingOccurrences: occurrences.slice(0, 30),
          },
        };
      }

      case "get_study_analytics": {
        if (!settings.useStudyContext) {
          return {
            trace: {
              name: toolName,
              args,
              status: "rejected",
              summary: "Study analytics blocked by Privacy settings.",
            },
            responseForModel: {
              blocked: "Study metrics access is disabled in AI Settings -> Privacy.",
            },
          };
        }
        const periodDays =
          typeof args.period_days === "number" ? args.period_days : 30;
        const analytics = await computeStudyAnalytics(
          supabase,
          userId,
          timeZone,
          periodDays,
        );
        return {
          trace: {
            name: toolName,
            args,
            status: "executed",
            summary: `Computed real ${analytics.periodDays}-day study analytics.`,
          },
          responseForModel: { analytics },
        };
      }

      // Proposal-only write tools (never mutate Stage 1 data directly)
      case "propose_flashcards": {
        const cards = Array.isArray(args.cards) ? args.cards : [];
        const proposal = await createActionProposal(supabase, userId, {
          conversationId,
          actionType: "create_flashcards_proposal",
          summary: `Save ${cards.length} flashcard(s)${typeof args.deck_name === "string" ? ` to "${args.deck_name}"` : ""}`,
          payload: args,
        });
        return {
          trace: {
            name: toolName,
            args,
            status: "proposed",
            summary: proposal.summary,
            proposalId: proposal.id,
          },
          responseForModel: {
            proposed: true,
            proposalId: proposal.id,
            message:
              "Flashcard proposal created cleanly. Tell the user to review and click Approve below to save the cards.",
          },
          createdProposal: proposal,
        };
      }

      case "propose_study_plan": {
        const tasks = Array.isArray(args.tasks) ? args.tasks : [];
        const title =
          typeof args.plan_title === "string" ? args.plan_title : "Study Plan";
        const proposal = await createActionProposal(supabase, userId, {
          conversationId,
          actionType: "create_study_plan_proposal",
          summary: `Create study plan "${title}" (${tasks.length} task${tasks.length === 1 ? "" : "s"})`,
          payload: args,
        });
        return {
          trace: {
            name: toolName,
            args,
            status: "proposed",
            summary: proposal.summary,
            proposalId: proposal.id,
          },
          responseForModel: {
            proposed: true,
            proposalId: proposal.id,
            message:
              "Study plan proposal created. Tell the user to inspect and approve the plan card before any tasks are added.",
          },
          createdProposal: proposal,
        };
      }

      case "propose_task": {
        const title = typeof args.title === "string" ? args.title : "New task";
        const proposal = await createActionProposal(supabase, userId, {
          conversationId,
          actionType: "create_task_proposal",
          summary: `Create task "${title}"`,
          payload: args,
        });
        return {
          trace: {
            name: toolName,
            args,
            status: "proposed",
            summary: proposal.summary,
            proposalId: proposal.id,
          },
          responseForModel: {
            proposed: true,
            proposalId: proposal.id,
            message: "Task creation proposal created awaiting user confirmation.",
          },
          createdProposal: proposal,
        };
      }

      case "propose_task_update": {
        const proposal = await createActionProposal(supabase, userId, {
          conversationId,
          actionType: "update_task_proposal",
          summary: `Update task${typeof args.title === "string" ? ` "${args.title}"` : ""}`,
          payload: args,
        });
        return {
          trace: {
            name: toolName,
            args,
            status: "proposed",
            summary: proposal.summary,
            proposalId: proposal.id,
          },
          responseForModel: {
            proposed: true,
            proposalId: proposal.id,
            message: "Task update proposal created awaiting user confirmation.",
          },
          createdProposal: proposal,
        };
      }

      case "propose_note": {
        const title = typeof args.title === "string" ? args.title : "New note";
        const proposal = await createActionProposal(supabase, userId, {
          conversationId,
          actionType: "create_note_proposal",
          summary: `Create note "${title}"`,
          payload: args,
        });
        return {
          trace: {
            name: toolName,
            args,
            status: "proposed",
            summary: proposal.summary,
            proposalId: proposal.id,
          },
          responseForModel: {
            proposed: true,
            proposalId: proposal.id,
            message: "Note creation proposal created awaiting user confirmation.",
          },
          createdProposal: proposal,
        };
      }

      case "propose_note_update": {
        const proposal = await createActionProposal(supabase, userId, {
          conversationId,
          actionType: "update_note_proposal",
          summary: `Update note${typeof args.title === "string" ? ` "${args.title}"` : ""}`,
          payload: args,
        });
        return {
          trace: {
            name: toolName,
            args,
            status: "proposed",
            summary: proposal.summary,
            proposalId: proposal.id,
          },
          responseForModel: {
            proposed: true,
            proposalId: proposal.id,
            message: "Note update proposal created awaiting user confirmation.",
          },
          createdProposal: proposal,
        };
      }

      default:
        return {
          trace: {
            name: toolName,
            args,
            status: "rejected",
            summary: `Unhandled tool "${toolName}".`,
          },
          responseForModel: { error: "Unhandled tool." },
        };
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Tool execution failed.";
    return {
      trace: {
        name: toolName,
        args,
        status: "failed",
        summary: msg,
      },
      responseForModel: { error: msg },
    };
  }
}
