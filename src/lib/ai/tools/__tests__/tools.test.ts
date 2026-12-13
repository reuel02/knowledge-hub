import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { trimConversationHistory } from "@/lib/ai/context/builder";
import { executeControlledToolCall } from "@/services/ai/ai-tools.service";
import type { AISettingsRecord } from "@/types/ai";
import {
  GEMINI_AGENT_TOOLS,
  PROPOSAL_TOOL_NAMES,
  READ_TOOL_NAMES,
} from "../declarations";

const MOCK_SETTINGS: AISettingsRecord = {
  userId: "user-1",
  aiEnabled: true,
  economyModel: "gemini-2.5-flash-lite",
  defaultModel: "gemini-3.1-flash-lite",
  advancedModel: "gemini-4-hydrogen",
  ttsModel: "gemini-3.8-flash-lite-tts",
  ttsVoice: "Kore",
  advancedModelEnabled: false,
  ttsEnabled: true,
  monthlyCreditsUsd: 10,
  monthlyBudgetUsd: 9,
  safetyReserveUsd: 1,
  budgetMode: "adaptive",
  dailyBudgetOverrideUsd: null,
  defaultMaxOutputTokens: 1024,
  maxAgentIterations: 5,
  autoGenerateAudio: true,
  useStudyContext: false,
  useNotesContext: false,
  useFlashcardsContext: true,
  updatedAt: "2026-12-13T00:00:00Z",
};

describe("Controlled agent tools & context sliding window", () => {
  it("never declares destructive delete, arbitrary SQL, or credential tools", () => {
    const names = GEMINI_AGENT_TOOLS.map((t) => t.name || "");
    expect(names.length).toBeGreaterThan(5);

    for (const name of names) {
      expect(name).not.toMatch(/delete|drop|sql|query_db|secret|env|billing/i);
      expect(READ_TOOL_NAMES.has(name) || PROPOSAL_TOOL_NAMES.has(name)).toBe(
        true,
      );
    }
  });

  it("rejects unknown or unallowed tool names cleanly", async () => {
    const res = await executeControlledToolCall(
      {} as SupabaseClient,
      {
        userId: "user-1",
        timeZone: "UTC",
        settings: MOCK_SETTINGS,
        conversationId: "conv-1",
        toolName: "delete_all_flashcards",
        args: {},
      },
    );

    expect(res.trace.status).toBe("rejected");
    expect(res.responseForModel).toHaveProperty("error");
  });

  it("enforces privacy toggles before querying notes or study metrics", async () => {
    const resNotes = await executeControlledToolCall(
      {} as SupabaseClient,
      {
        userId: "user-1",
        timeZone: "UTC",
        settings: MOCK_SETTINGS,
        conversationId: "conv-1",
        toolName: "search_notes",
        args: { query: "phrasal verbs" },
      },
    );
    expect(resNotes.trace.status).toBe("rejected");
    expect(resNotes.responseForModel).toHaveProperty("blocked");

    const resAnalytics = await executeControlledToolCall(
      {} as SupabaseClient,
      {
        userId: "user-1",
        timeZone: "UTC",
        settings: MOCK_SETTINGS,
        conversationId: "conv-1",
        toolName: "get_study_analytics",
        args: { period_days: 30 },
      },
    );
    expect(resAnalytics.trace.status).toBe("rejected");
    expect(resAnalytics.responseForModel).toHaveProperty("blocked");
  });

  it("truncates long conversation histories via sliding window and char budget", () => {
    const msgs = Array.from({ length: 24 }, (_, idx) => ({
      role: (idx % 2 === 0 ? "user" : "assistant") as "user" | "assistant",
      content: `Turn ${idx} ${"x".repeat(400)}`,
    }));

    const trimmed = trimConversationHistory(msgs, 10, 2200);
    expect(trimmed.length).toBeLessThanOrEqual(5);
    const totalChars = trimmed.reduce(
      (acc, c) => acc + (c.parts?.[0]?.text?.length ?? 0),
      0,
    );
    expect(totalChars).toBeLessThanOrEqual(2200);
    expect(trimmed[trimmed.length - 1]?.parts?.[0]?.text).toContain("Turn 23");
  });
});
