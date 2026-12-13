import { Type, type FunctionDeclaration } from "@google/genai";

/**
 * Controlled tool declarations for Gemini Function Calling.
 * READ tools execute server-side within user RLS scope.
 * WRITE tools are strictly PROPOSE-ONLY (creating `ai_action_proposals` awaiting user approval).
 * Destructive delete tools and raw SQL tools are intentionally absent.
 */

export const READ_TOOL_NAMES = new Set<string>([
  "get_study_overview",
  "search_notes",
  "get_note_content",
  "list_decks_and_categories",
  "search_flashcards",
  "list_tasks",
  "get_study_analytics",
]);

export const PROPOSAL_TOOL_NAMES = new Set<string>([
  "propose_flashcards",
  "propose_study_plan",
  "propose_task",
  "propose_task_update",
  "propose_note",
  "propose_note_update",
]);

export const ALL_ALLOWED_TOOL_NAMES = new Set<string>([
  ...READ_TOOL_NAMES,
  ...PROPOSAL_TOOL_NAMES,
]);

export const GEMINI_AGENT_TOOLS: FunctionDeclaration[] = [
  {
    name: "get_study_overview",
    description:
      "Read the user's current streak, monthly goal progress, due flashcards count today, and pending/completed tasks today.",
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: "search_notes",
    description:
      "Search the user's study notes and notebooks by keyword/topic.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: "Search term matching note title or plain text.",
        },
        limit: {
          type: Type.INTEGER,
          description: "Max results (1-10, default 5).",
        },
      },
    },
  },
  {
    name: "get_note_content",
    description: "Fetch the full plain-text content of one specific note by ID.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        note_id: {
          type: Type.STRING,
          description: "UUID of the note.",
        },
      },
      required: ["note_id"],
    },
  },
  {
    name: "list_decks_and_categories",
    description:
      "List all flashcard decks (with total, new, learning, and due counts) and categories.",
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: "search_flashcards",
    description:
      "Search existing flashcards by keyword, deck ID, or scheduling state.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: "Optional text filter matching front or back.",
        },
        deck_id: {
          type: Type.STRING,
          description: "Optional deck UUID filter.",
        },
        state: {
          type: Type.STRING,
          description: "Optional scheduling state: new, learning, review, relearning.",
        },
        limit: {
          type: Type.INTEGER,
          description: "Max results (1-15, default 8).",
        },
      },
    },
  },
  {
    name: "list_tasks",
    description:
      "List active/paused task definitions and upcoming task occurrences across a date window.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        days_ahead: {
          type: Type.INTEGER,
          description: "Number of days ahead to resolve (1-30, default 7).",
        },
      },
    },
  },
  {
    name: "get_study_analytics",
    description:
      "Compute deterministic quantitative analytics across flashcards, FSRS review logs, retention rates, task completion, streak, and monthly goal.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        period_days: {
          type: Type.INTEGER,
          description: "Lookback window in days (7, 14, 30, 60, or 90; default 30).",
        },
      },
    },
  },
  {
    name: "propose_flashcards",
    description:
      "Create a confirmation proposal to add one or more flashcards to an existing or suggested deck. Never writes flashcards until the user clicks Approve.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        deck_id: {
          type: Type.STRING,
          description: "Target deck UUID if known.",
        },
        deck_name: {
          type: Type.STRING,
          description: "Suggested deck name if deck_id is omitted.",
        },
        cards: {
          type: Type.ARRAY,
          description: "List of 1-15 proposed flashcards.",
          items: {
            type: Type.OBJECT,
            properties: {
              card_type: {
                type: Type.STRING,
                description: "basic | qa | fill_in_blank",
              },
              front_text: {
                type: Type.STRING,
                description: "Prompt, question, or complete sentence.",
              },
              back_text: {
                type: Type.STRING,
                description: "Answer or explanation.",
              },
              blank_text: {
                type: Type.STRING,
                description: "For fill_in_blank: exact substring in front_text to mask.",
              },
            },
            required: ["card_type", "front_text", "back_text"],
          },
        },
      },
      required: ["cards"],
    },
  },
  {
    name: "propose_study_plan",
    description:
      "Create a confirmation proposal for a structured multi-task study plan (one-off or recurring tasks). Awaits user review before creating tasks.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        plan_title: {
          type: Type.STRING,
          description: "Short title describing the study plan.",
        },
        rationale: {
          type: Type.STRING,
          description: "Brief explanation tying the plan to the user's goal/availability.",
        },
        tasks: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              notes: { type: Type.STRING },
              recurrence_type: {
                type: Type.STRING,
                description: "none | daily | weekly | monthly | yearly | custom",
              },
              days_of_week: {
                type: Type.ARRAY,
                items: { type: Type.INTEGER },
                description: "0 (Sun) through 6 (Sat) for weekly recurrence.",
              },
              interval: {
                type: Type.INTEGER,
                description: "Recurrence interval >= 1.",
              },
              start_date: {
                type: Type.STRING,
                description: "YYYY-MM-DD",
              },
              end_date: {
                type: Type.STRING,
                description: "Optional YYYY-MM-DD",
              },
            },
            required: ["title", "recurrence_type", "start_date"],
          },
        },
      },
      required: ["plan_title", "tasks"],
    },
  },
  {
    name: "propose_task",
    description:
      "Create a confirmation proposal for a single task or recurring routine.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        notes: { type: Type.STRING },
        recurrence_type: {
          type: Type.STRING,
          description: "none | daily | weekly | monthly | yearly | custom",
        },
        days_of_week: {
          type: Type.ARRAY,
          items: { type: Type.INTEGER },
        },
        interval: { type: Type.INTEGER },
        start_date: { type: Type.STRING },
        end_date: { type: Type.STRING },
      },
      required: ["title", "recurrence_type", "start_date"],
    },
  },
  {
    name: "propose_task_update",
    description:
      "Create a confirmation proposal to pause, resume, reschedule, or edit an existing task.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        task_id: { type: Type.STRING },
        title: { type: Type.STRING },
        notes: { type: Type.STRING },
        is_active: { type: Type.BOOLEAN },
        start_date: { type: Type.STRING },
        end_date: { type: Type.STRING },
      },
      required: ["task_id"],
    },
  },
  {
    name: "propose_note",
    description:
      "Create a confirmation proposal to save a new structured note inside a notebook.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        notebook_id: { type: Type.STRING },
        notebook_name: { type: Type.STRING },
        title: { type: Type.STRING },
        markdown_content: { type: Type.STRING },
      },
      required: ["title", "markdown_content"],
    },
  },
  {
    name: "propose_note_update",
    description:
      "Create a confirmation proposal to update or append Markdown sections to an existing note.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        note_id: { type: Type.STRING },
        mode: {
          type: Type.STRING,
          description: "append | replace",
        },
        title: { type: Type.STRING },
        markdown_content: { type: Type.STRING },
      },
      required: ["note_id", "markdown_content"],
    },
  },
];
