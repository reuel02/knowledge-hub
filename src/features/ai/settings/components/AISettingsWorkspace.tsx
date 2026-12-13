"use client";

import React, { useState } from "react";
import { Plus, Save, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { useToast } from "@/hooks/useToast";
import { GEMINI_TTS_VOICES } from "@/lib/ai/pricing/catalog";
import type {
  AIModelPricingEntry,
  AISettingsRecord,
  BudgetMode,
  CorrectionDetailLevel,
  StudyPreferencesRecord,
} from "@/types/ai";

export interface AISettingsWorkspaceProps {
  apiConfigured: boolean;
  initialSettings: AISettingsRecord;
  initialPreferences: StudyPreferencesRecord;
  pricingCatalog: AIModelPricingEntry[];
}

export function AISettingsWorkspace({
  apiConfigured,
  initialSettings,
  initialPreferences,
  pricingCatalog,
}: AISettingsWorkspaceProps) {
  const { toast } = useToast();

  // Settings form state
  const [aiEnabled, setAiEnabled] = useState(initialSettings.aiEnabled);
  const [economyModel, setEconomyModel] = useState(initialSettings.economyModel);
  const [defaultModel, setDefaultModel] = useState(initialSettings.defaultModel);
  const [advancedModel, setAdvancedModel] = useState(
    initialSettings.advancedModel,
  );
  const [advancedModelEnabled, setAdvancedModelEnabled] = useState(
    initialSettings.advancedModelEnabled,
  );
  const [monthlyCreditsUsd, setMonthlyCreditsUsd] = useState(
    String(initialSettings.monthlyCreditsUsd),
  );
  const [monthlyBudgetUsd, setMonthlyBudgetUsd] = useState(
    String(initialSettings.monthlyBudgetUsd),
  );
  const [safetyReserveUsd, setSafetyReserveUsd] = useState(
    String(initialSettings.safetyReserveUsd),
  );
  const [budgetMode, setBudgetMode] = useState<BudgetMode>(
    initialSettings.budgetMode,
  );
  const [dailyOverride, setDailyOverride] = useState(
    initialSettings.dailyBudgetOverrideUsd !== null
      ? String(initialSettings.dailyBudgetOverrideUsd)
      : "",
  );
  const [defaultMaxOutputTokens, setDefaultMaxOutputTokens] = useState(
    String(initialSettings.defaultMaxOutputTokens),
  );
  const [maxAgentIterations, setMaxAgentIterations] = useState(
    String(initialSettings.maxAgentIterations),
  );

  // Audio settings
  const [ttsEnabled, setTtsEnabled] = useState(initialSettings.ttsEnabled);
  const [ttsModel, setTtsModel] = useState(initialSettings.ttsModel);
  const [ttsVoice, setTtsVoice] = useState(initialSettings.ttsVoice);
  const [autoGenerateAudio, setAutoGenerateAudio] = useState(
    initialSettings.autoGenerateAudio,
  );

  // Privacy / Context toggles
  const [useStudyContext, setUseStudyContext] = useState(
    initialSettings.useStudyContext,
  );
  const [useNotesContext, setUseNotesContext] = useState(
    initialSettings.useNotesContext,
  );
  const [useFlashcardsContext, setUseFlashcardsContext] = useState(
    initialSettings.useFlashcardsContext,
  );

  const [savingSettings, setSavingSettings] = useState(false);

  // Learning preferences state
  const [preferences, setPreferences] = useState<StudyPreferencesRecord>(
    initialPreferences,
  );
  const [englishLevel, setEnglishLevel] = useState(
    initialPreferences.englishLevel ?? "",
  );
  const [correctionDetailLevel, setCorrectionDetailLevel] =
    useState<CorrectionDetailLevel>(initialPreferences.correctionDetailLevel);
  const [dailyStudyMinutes, setDailyStudyMinutes] = useState(
    initialPreferences.dailyStudyMinutes !== null
      ? String(initialPreferences.dailyStudyMinutes)
      : "",
  );
  const [goalsText, setGoalsText] = useState(
    initialPreferences.learningGoals.join(", "),
  );
  const [topicsText, setTopicsText] = useState(
    initialPreferences.focusTopics.join(", "),
  );
  const [newMemory, setNewMemory] = useState("");
  const [savingPrefs, setSavingPrefs] = useState(false);

  const ttsModels = Array.from(
    new Set(
      pricingCatalog
        .filter((m) => m.tier === "tts")
        .map((m) => m.modelId),
    ),
  );

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await fetch("/api/ai/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          aiEnabled,
          economyModel,
          defaultModel,
          advancedModel,
          advancedModelEnabled,
          monthlyCreditsUsd: Number(monthlyCreditsUsd) || 0,
          monthlyBudgetUsd: Number(monthlyBudgetUsd) || 0,
          safetyReserveUsd: Number(safetyReserveUsd) || 0,
          budgetMode,
          dailyBudgetOverrideUsd: dailyOverride.trim()
            ? Number(dailyOverride)
            : null,
          defaultMaxOutputTokens: Number(defaultMaxOutputTokens) || 1024,
          maxAgentIterations: Number(maxAgentIterations) || 5,
          ttsEnabled,
          ttsModel,
          ttsVoice,
          autoGenerateAudio,
          useStudyContext,
          useNotesContext,
          useFlashcardsContext,
        }),
      });
      const payload = (await res.json()) as {
        settings?: AISettingsRecord;
        error?: string;
      };
      if (!res.ok || !payload.settings) {
        throw new Error(payload.error || "Failed to save AI settings.");
      }
      setMonthlyBudgetUsd(String(payload.settings.monthlyBudgetUsd));
      toast({ variant: "success", title: "AI settings saved" });
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not save AI settings",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPrefs(true);
    try {
      const res = await fetch("/api/ai/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          englishLevel: englishLevel.trim() || null,
          correctionDetailLevel,
          dailyStudyMinutes: dailyStudyMinutes.trim()
            ? Number(dailyStudyMinutes)
            : null,
          learningGoals: goalsText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          focusTopics: topicsText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
        }),
      });
      const payload = (await res.json()) as {
        preferences?: StudyPreferencesRecord;
        error?: string;
      };
      if (!res.ok || !payload.preferences) {
        throw new Error(payload.error || "Failed to save learning preferences.");
      }
      setPreferences(payload.preferences);
      toast({ variant: "success", title: "Learning preferences saved" });
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not save preferences",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleAddMemory = async () => {
    if (!newMemory.trim()) return;
    try {
      const res = await fetch("/api/ai/preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: newMemory.trim() }),
      });
      const payload = (await res.json()) as {
        preferences?: StudyPreferencesRecord;
        error?: string;
      };
      if (!res.ok || !payload.preferences) {
        throw new Error(payload.error || "Failed to add memory.");
      }
      setPreferences(payload.preferences);
      setNewMemory("");
      toast({ variant: "success", title: "Preference saved to memory" });
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not add memory",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const handleDeleteMemory = async (memoryId: string) => {
    try {
      const res = await fetch(`/api/ai/preferences?id=${encodeURIComponent(memoryId)}`, {
        method: "DELETE",
      });
      const payload = (await res.json()) as {
        preferences?: StudyPreferencesRecord;
        error?: string;
      };
      if (!res.ok || !payload.preferences) {
        throw new Error(payload.error || "Failed to delete memory.");
      }
      setPreferences(payload.preferences);
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not delete memory",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="AI Settings"
        description="Configure Gemini model tiers, budget caps, audio voice defaults, context privacy, and explicit study profile preferences."
        actions={
          <Badge variant={apiConfigured ? "success" : "warning"}>
            {apiConfigured
              ? "API Status: Configured"
              : "API Status: Not Configured"}
          </Badge>
        }
      />

      <form onSubmit={handleSaveSettings} className="space-y-6">
        {/* 1. General & 6. Privacy */}
        <section className="rounded-lg border border-[#242424] bg-[#121212] p-5">
          <h2 className="text-sm font-semibold text-[#F5F5F5]">
            1. General &amp; Privacy
          </h2>
          <p className="mt-1 text-xs text-[#A1A1AA]">
            API credentials live exclusively in server environment variables (
            <code className="font-mono text-[#F5F5F5]">GEMINI_API_KEY</code>)
            and are never exposed or stored in browser settings.
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[#F5F5F5]">
              <input
                type="checkbox"
                checked={aiEnabled}
                onChange={(e) => setAiEnabled(e.target.checked)}
                className="h-4 w-4 rounded border-[#2F2F2F] bg-[#090909] accent-white"
              />
              <span>Enable AI Assistant features</span>
            </label>

            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[#F5F5F5]">
              <input
                type="checkbox"
                checked={useStudyContext}
                onChange={(e) => setUseStudyContext(e.target.checked)}
                className="h-4 w-4 rounded border-[#2F2F2F] bg-[#090909] accent-white"
              />
              <span>Include study goals, streak &amp; due-card summary</span>
            </label>

            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[#F5F5F5]">
              <input
                type="checkbox"
                checked={useNotesContext}
                onChange={(e) => setUseNotesContext(e.target.checked)}
                className="h-4 w-4 rounded border-[#2F2F2F] bg-[#090909] accent-white"
              />
              <span>Allow AI read tools to inspect relevant notes</span>
            </label>

            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[#F5F5F5]">
              <input
                type="checkbox"
                checked={useFlashcardsContext}
                onChange={(e) => setUseFlashcardsContext(e.target.checked)}
                className="h-4 w-4 rounded border-[#2F2F2F] bg-[#090909] accent-white"
              />
              <span>Allow AI read tools to inspect flashcards &amp; decks</span>
            </label>
          </div>
        </section>

        {/* 2. Models */}
        <section className="rounded-lg border border-[#242424] bg-[#121212] p-5">
          <h2 className="text-sm font-semibold text-[#F5F5F5]">
            2. Model Routing Tiers
          </h2>
          <p className="mt-1 text-xs text-[#A1A1AA]">
            Cost-efficient Flash-Lite models handle normal and quick actions by
            default. Advanced tier stays disabled unless explicitly enabled.
          </p>

          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <Input
              label="Economy model"
              value={economyModel}
              onChange={(e) => setEconomyModel(e.target.value)}
            />
            <Input
              label="Default model"
              value={defaultModel}
              onChange={(e) => setDefaultModel(e.target.value)}
            />
            <Input
              label="Advanced model"
              value={advancedModel}
              onChange={(e) => setAdvancedModel(e.target.value)}
            />
          </div>

          <label className="mt-4 flex cursor-pointer items-center gap-2.5 text-sm text-[#F5F5F5]">
            <input
              type="checkbox"
              checked={advancedModelEnabled}
              onChange={(e) => setAdvancedModelEnabled(e.target.checked)}
              className="h-4 w-4 rounded border-[#2F2F2F] bg-[#090909] accent-white"
            />
            <span>
              Allow manual Advanced model selection when budget headroom permits
            </span>
          </label>
        </section>

        {/* 3. Financial Budget Control */}
        <section className="rounded-lg border border-[#242424] bg-[#121212] p-5">
          <h2 className="text-sm font-semibold text-[#F5F5F5]">
            3. Budget Control &amp; Safety Reserve
          </h2>
          <p className="mt-1 text-xs text-[#A1A1AA]">
            Monthly operational spend is automatically capped at Credits minus
            Safety Reserve ($9.00 of $10.00 by default).
          </p>

          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <Input
              label="Monthly credits (USD)"
              type="number"
              step="0.01"
              min="0"
              value={monthlyCreditsUsd}
              onChange={(e) => setMonthlyCreditsUsd(e.target.value)}
            />
            <Input
              label="Operational budget (USD)"
              type="number"
              step="0.01"
              min="0"
              value={monthlyBudgetUsd}
              onChange={(e) => setMonthlyBudgetUsd(e.target.value)}
            />
            <Input
              label="Untouched reserve (USD)"
              type="number"
              step="0.01"
              min="0"
              value={safetyReserveUsd}
              onChange={(e) => setSafetyReserveUsd(e.target.value)}
            />
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-4">
            <Select
              label="Daily budget mode"
              value={budgetMode}
              onChange={(e) => setBudgetMode(e.target.value as BudgetMode)}
            >
              <option value="adaptive">Adaptive (remaining ÷ days left)</option>
              <option value="fixed">Fixed daily quota</option>
            </Select>
            <Input
              label="Daily fixed cap (optional USD)"
              type="number"
              step="0.01"
              min="0"
              disabled={budgetMode !== "fixed"}
              value={dailyOverride}
              onChange={(e) => setDailyOverride(e.target.value)}
              placeholder="Auto (monthly ÷ days)"
            />
            <Input
              label="Default max output tokens"
              type="number"
              min="64"
              max="8192"
              value={defaultMaxOutputTokens}
              onChange={(e) => setDefaultMaxOutputTokens(e.target.value)}
            />
            <Input
              label="Max agent iterations"
              type="number"
              min="1"
              max="12"
              value={maxAgentIterations}
              onChange={(e) => setMaxAgentIterations(e.target.value)}
            />
          </div>
        </section>

        {/* 4. Audio (Gemini TTS) */}
        <section className="rounded-lg border border-[#242424] bg-[#121212] p-5">
          <h2 className="text-sm font-semibold text-[#F5F5F5]">
            4. Flashcard Audio (Gemini TTS)
          </h2>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Select
              label="Gemini TTS model"
              value={ttsModel}
              onChange={(e) => setTtsModel(e.target.value)}
            >
              {ttsModels.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </Select>

            <Select
              label="Voice"
              value={ttsVoice}
              onChange={(e) => setTtsVoice(e.target.value)}
            >
              {GEMINI_TTS_VOICES.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </Select>
          </div>

          <div className="mt-4 flex flex-wrap gap-6">
            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[#F5F5F5]">
              <input
                type="checkbox"
                checked={ttsEnabled}
                onChange={(e) => setTtsEnabled(e.target.checked)}
                className="h-4 w-4 rounded border-[#2F2F2F] bg-[#090909] accent-white"
              />
              <span>Enable TTS audio synthesis</span>
            </label>

            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[#F5F5F5]">
              <input
                type="checkbox"
                checked={autoGenerateAudio}
                onChange={(e) => setAutoGenerateAudio(e.target.checked)}
                className="h-4 w-4 rounded border-[#2F2F2F] bg-[#090909] accent-white"
              />
              <span>Auto-generate pronunciation when creating cards</span>
            </label>
          </div>
        </section>

        <div className="flex justify-end">
          <Button type="submit" variant="primary" loading={savingSettings}>
            <Save className="h-3.5 w-3.5" />
            Save AI Settings
          </Button>
        </div>
      </form>

      {/* 5. Learning Preferences & Explicit Memory */}
      <section className="rounded-lg border border-[#242424] bg-[#121212] p-5">
        <h2 className="text-sm font-semibold text-[#F5F5F5]">
          5. Learning Profile &amp; Explicit Memory
        </h2>
        <p className="mt-1 text-xs text-[#A1A1AA]">
          Used selectively to personalize English Tutor and Study Planner
          sessions without flooding prompts.
        </p>

        <form onSubmit={handleSavePreferences} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Input
              label="English level (e.g., B1, B2, C1)"
              value={englishLevel}
              onChange={(e) => setEnglishLevel(e.target.value)}
              placeholder="B2 Intermediate"
            />
            <Select
              label="Tutor correction detail"
              value={correctionDetailLevel}
              onChange={(e) =>
                setCorrectionDetailLevel(e.target.value as CorrectionDetailLevel)
              }
            >
              <option value="minimal">Minimal (key fixes only)</option>
              <option value="balanced">Balanced (fix + concise rule)</option>
              <option value="detailed">Detailed (nuances &amp; alternatives)</option>
            </Select>
            <Input
              label="Daily study availability (minutes)"
              type="number"
              min="5"
              max="600"
              value={dailyStudyMinutes}
              onChange={(e) => setDailyStudyMinutes(e.target.value)}
              placeholder="45"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Learning goals (comma-separated)"
              value={goalsText}
              onChange={(e) => setGoalsText(e.target.value)}
              placeholder="Fluent technical interviews, System design mastery"
            />
            <Input
              label="Focus topics (comma-separated)"
              value={topicsText}
              onChange={(e) => setTopicsText(e.target.value)}
              placeholder="Phrasal verbs, Distributed systems, PostgreSQL"
            />
          </div>

          <div className="flex justify-end">
            <Button type="submit" variant="secondary" loading={savingPrefs}>
              <Save className="h-3.5 w-3.5" />
              Save Learning Profile
            </Button>
          </div>
        </form>

        {/* Explicit Persistent Memories */}
        <div className="mt-6 border-t border-[#242424] pt-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
            Saved Memory Items ({preferences.explicitMemories.length})
          </h3>

          <div className="mt-3 flex gap-2">
            <div className="flex-1">
              <Input
                value={newMemory}
                onChange={(e) => setNewMemory(e.target.value)}
                placeholder="Add a permanent study instruction (e.g., Explain grammar rules in Portuguese)"
              />
            </div>
            <Button type="button" variant="secondary" onClick={handleAddMemory}>
              <Plus className="h-3.5 w-3.5" />
              Remember
            </Button>
          </div>

          {preferences.explicitMemories.length === 0 ? (
            <p className="mt-3 text-xs text-[#8A8A93]">
              No explicit memories saved yet. Click &quot;Remember this
              preference&quot; on assistant replies or add one above.
            </p>
          ) : (
            <div className="mt-3 divide-y divide-[#242424] border-t border-[#242424]">
              {preferences.explicitMemories.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 py-2.5 text-xs"
                >
                  <span className="text-[#F5F5F5]">{item.text}</span>
                  <button
                    type="button"
                    onClick={() => void handleDeleteMemory(item.id)}
                    className="cursor-pointer rounded p-1 text-[#8A8A93] transition-colors hover:bg-[#181818] hover:text-[#F87171]"
                    aria-label={`Remove memory ${item.text}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
