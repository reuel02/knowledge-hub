"use client";

import React, { useRef, useState } from "react";
import {
  BarChart3,
  BookmarkPlus,
  Loader2,
  Send,
  Sparkles,
  Square,
  Wrench,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { AIBudgetIndicator } from "@/components/shared/AIBudgetIndicator";
import { ModelBadge } from "@/components/shared/ModelBadge";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/hooks/useToast";
import { AI_MODE_METADATA } from "@/lib/ai/prompts/modes";
import { formatUsd } from "@/lib/ai/pricing/money";
import type {
  AIActionProposalRecord,
  AIBudgetSnapshot,
  AIConversationMode,
  AIConversationSummary,
  AIMessageRecord,
  AIModelPreference,
  AISavedAnalysisRecord,
  AISettingsRecord,
  AIToolCallTrace,
} from "@/types/ai";
import { cn } from "@/utils/cn";
import { ActionProposalCard } from "./ActionProposalCard";
import { AIErrorState } from "./AIErrorState";
import { BudgetExceededState } from "./BudgetExceededState";
import { ConversationList } from "./ConversationList";
import { MarkdownContent } from "./MarkdownContent";

export interface AIAssistantWorkspaceProps {
  apiConfigured: boolean;
  initialSettings: AISettingsRecord;
  initialSnapshot: AIBudgetSnapshot;
  initialConversations: AIConversationSummary[];
  initialAnalyses: AISavedAnalysisRecord[];
}

export function AIAssistantWorkspace({
  apiConfigured,
  initialSettings,
  initialSnapshot,
  initialConversations,
  initialAnalyses,
}: AIAssistantWorkspaceProps) {
  const { toast } = useToast();

  const [snapshot, setSnapshot] = useState<AIBudgetSnapshot>(initialSnapshot);
  const [conversations, setConversations] = useState<AIConversationSummary[]>(
    initialConversations,
  );
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AIMessageRecord[]>([]);
  const [proposals, setProposals] = useState<AIActionProposalRecord[]>([]);
  const [analyses, setAnalyses] =
    useState<AISavedAnalysisRecord[]>(initialAnalyses);
  const [showAnalysesPanel, setShowAnalysesPanel] = useState(false);
  const [runningAnalysis, setRunningAnalysis] = useState(false);

  const [mode, setMode] = useState<AIConversationMode>("general");
  const [modelPref, setModelPref] = useState<AIModelPreference>("auto");
  const [inputText, setInputText] = useState("");

  const [streaming, setStreaming] = useState(false);
  const [streamText, setStreamText] = useState("");
  const [streamModel, setStreamModel] = useState<string | null>(null);
  const [streamDowngraded, setStreamDowngraded] = useState(false);
  const [streamToolTraces, setStreamToolTraces] = useState<AIToolCallTrace[]>(
    [],
  );
  const [lastError, setLastError] = useState<{
    message: string;
    code?: string | null;
  } | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  const isBudgetBlocked =
    snapshot.dailyBlocked || snapshot.monthlyBlocked;
  const activeModeMeta =
    AI_MODE_METADATA.find((m) => m.id === mode) ?? AI_MODE_METADATA[0];

  const loadConversation = async (convId: string) => {
    setLastError(null);
    try {
      const res = await fetch(`/api/ai/conversations/${convId}`);
      const data = (await res.json()) as {
        conversation?: AIConversationSummary;
        messages?: AIMessageRecord[];
        proposals?: AIActionProposalRecord[];
        error?: string;
      };
      if (!res.ok || !data.conversation) {
        throw new Error(data.error || "Failed to load conversation.");
      }
      setActiveConvId(data.conversation.id);
      setMode(data.conversation.mode);
      setModelPref(data.conversation.modelPreference);
      setMessages(data.messages ?? []);
      setProposals(data.proposals ?? []);
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not load conversation",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const handleNewChat = () => {
    setActiveConvId(null);
    setMessages([]);
    setProposals([]);
    setStreamText("");
    setStreamToolTraces([]);
    setLastError(null);
  };

  const handleDeleteConversation = async (convId: string) => {
    try {
      const res = await fetch(`/api/ai/conversations/${convId}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Failed to delete conversation.");
      setConversations((prev) => prev.filter((c) => c.id !== convId));
      if (activeConvId === convId) {
        handleNewChat();
      }
    } catch (err) {
      toast({
        variant: "error",
        title: "Delete failed",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const refreshConversations = async () => {
    const res = await fetch("/api/ai/conversations");
    if (res.ok) {
      const data = (await res.json()) as {
        conversations: AIConversationSummary[];
      };
      setConversations(data.conversations);
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const prompt = inputText.trim();
    if (!prompt || streaming) return;

    setLastError(null);
    setInputText("");
    setStreaming(true);
    setStreamText("");
    setStreamModel(null);
    setStreamDowngraded(false);
    setStreamToolTraces([]);

    const optimisticUserMsg: AIMessageRecord = {
      id: `temp-${Date.now()}`,
      conversationId: activeConvId ?? "pending",
      role: "user",
      content: prompt,
      model: null,
      status: "complete",
      toolCalls: null,
      usage: null,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUserMsg]);

    const controller = new AbortController();
    abortRef.current = controller;

    let resolvedConvId = activeConvId;

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId: activeConvId,
          message: prompt,
          mode,
          modelPreference: modelPref,
        }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        const errPayload = (await res.json().catch(() => ({}))) as {
          error?: string;
          code?: string;
        };
        setLastError({
          message: errPayload.error || "Failed to contact AI assistant.",
          code: errPayload.code ?? null,
        });
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";

        for (const rawEvent of events) {
          const line = rawEvent.trim();
          if (!line.startsWith("data:")) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;

          const evt = JSON.parse(jsonStr) as {
            type: string;
            conversationId?: string;
            model?: string;
            wasDowngraded?: boolean;
            delta?: string;
            trace?: AIToolCallTrace;
            proposal?: AIActionProposalRecord | null;
            message?: AIMessageRecord;
            snapshot?: AIBudgetSnapshot;
            error?: string;
            code?: string;
          };

          if (evt.type === "meta") {
            if (evt.conversationId) {
              resolvedConvId = evt.conversationId;
              setActiveConvId(evt.conversationId);
            }
            if (evt.model) setStreamModel(evt.model);
            setStreamDowngraded(Boolean(evt.wasDowngraded));
          } else if (evt.type === "text" && evt.delta) {
            setStreamText((prev) => prev + evt.delta);
          } else if (evt.type === "tool") {
            if (evt.trace) {
              setStreamToolTraces((prev) => [...prev, evt.trace!]);
            }
            if (evt.proposal) {
              setProposals((prev) => [...prev, evt.proposal!]);
            }
          } else if (evt.type === "done" && evt.message) {
            setMessages((prev) => [...prev, evt.message!]);
            setStreamText("");
            setStreamToolTraces([]);
            if (evt.snapshot) setSnapshot(evt.snapshot);
          } else if (evt.type === "error") {
            setLastError({
              message: evt.error || "AI response interrupted.",
              code: evt.code ?? null,
            });
          }
        }
      }

      await refreshConversations();
      if (resolvedConvId && controller.signal.aborted) {
        await loadConversation(resolvedConvId);
      }
    } catch (err) {
      if (controller.signal.aborted) {
        if (resolvedConvId) {
          await loadConversation(resolvedConvId);
        }
        toast({ title: "Generation stopped — partial response preserved" });
      } else {
        setLastError({
          message:
            err instanceof Error ? err.message : "Streaming request failed.",
        });
      }
    } finally {
      abortRef.current = null;
      setStreaming(false);
    }
  };

  const handleStopStreaming = () => {
    if (abortRef.current) {
      abortRef.current.abort();
    }
  };

  const handleApproveProposal = async (
    proposalId: string,
    editedPayload?: Record<string, unknown>,
  ) => {
    try {
      const res = await fetch(`/api/ai/actions/${proposalId}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ editedPayload }),
      });
      const data = (await res.json()) as {
        proposal?: AIActionProposalRecord;
        error?: string;
      };
      if (!res.ok || !data.proposal) {
        throw new Error(data.error || "Failed to execute proposal.");
      }
      setProposals((prev) =>
        prev.map((p) => (p.id === proposalId ? data.proposal! : p)),
      );
      toast({
        variant: "success",
        title: "Action approved and saved to your workspace",
      });
    } catch (err) {
      toast({
        variant: "error",
        title: "Approval failed",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const handleRejectProposal = async (proposalId: string) => {
    try {
      const res = await fetch(`/api/ai/actions/${proposalId}/reject`, {
        method: "POST",
      });
      const data = (await res.json()) as {
        proposal?: AIActionProposalRecord;
        error?: string;
      };
      if (!res.ok || !data.proposal) {
        throw new Error(data.error || "Failed to reject proposal.");
      }
      setProposals((prev) =>
        prev.map((p) => (p.id === proposalId ? data.proposal! : p)),
      );
      toast({ title: "Proposal rejected" });
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not reject proposal",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const handleRememberPreference = async (snippet: string) => {
    const cleanText = snippet.replace(/\s+/g, " ").trim().slice(0, 260);
    if (!cleanText) return;
    try {
      const res = await fetch("/api/ai/preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: cleanText }),
      });
      if (!res.ok) throw new Error("Failed to remember preference.");
      toast({
        variant: "success",
        title: "Saved to explicit Study Memory",
      });
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not save memory",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const handleRunStudyDiagnosis = async () => {
    setRunningAnalysis(true);
    try {
      const res = await fetch("/api/ai/analyses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          periodDays: 30,
          conversationId: activeConvId,
          modelPreference: modelPref,
        }),
      });
      const data = (await res.json()) as {
        analysis?: AISavedAnalysisRecord;
        error?: string;
      };
      if (!res.ok || !data.analysis) {
        throw new Error(data.error || "Could not generate study analysis.");
      }
      setAnalyses((prev) => [data.analysis!, ...prev]);
      setShowAnalysesPanel(true);
      toast({ variant: "success", title: "Study diagnostic report saved" });
    } catch (err) {
      toast({
        variant: "error",
        title: "Analysis failed",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setRunningAnalysis(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="AI Assistant"
        description={activeModeMeta.shortDescription}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <AIBudgetIndicator snapshot={snapshot} apiConfigured={apiConfigured} />
            <Button
              type="button"
              size="sm"
              variant={showAnalysesPanel ? "primary" : "secondary"}
              onClick={() => setShowAnalysesPanel((v) => !v)}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              Diagnostics ({analyses.length})
            </Button>
          </div>
        }
      />

      {/* Mode Selector + Model Tier Picker */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5" role="tablist">
          {AI_MODE_METADATA.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={mode === item.id}
              onClick={() => setMode(item.id)}
              className={cn(
                "cursor-pointer rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors",
                mode === item.id
                  ? "border-[#FFFFFF] bg-[#FFFFFF] text-[#090909]"
                  : "border-[#242424] bg-[#121212] text-[#A1A1AA] hover:border-[#2F2F2F] hover:text-[#F5F5F5]",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        <select
          aria-label="Model tier preference"
          value={modelPref}
          onChange={(e) => setModelPref(e.target.value as AIModelPreference)}
          className="h-8 rounded-md border border-[#242424] bg-[#121212] px-2.5 text-xs text-[#F5F5F5] focus:border-[#FFFFFF] focus:outline-none"
        >
          <option value="auto">Model: Auto-router</option>
          <option value="economy">Economy ({initialSettings.economyModel})</option>
          <option value="default">Default ({initialSettings.defaultModel})</option>
          {initialSettings.advancedModelEnabled ? (
            <option value="advanced">
              Advanced ({initialSettings.advancedModel})
            </option>
          ) : null}
        </select>
      </div>

      {/* Saved Study Diagnostics Drawer */}
      {showAnalysesPanel ? (
        <section className="rounded-lg border border-[#242424] bg-[#121212] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#242424] pb-3">
            <div>
              <h2 className="text-sm font-semibold text-[#F5F5F5]">
                On-Demand Study Diagnostic Reports
              </h2>
              <p className="mt-0.5 text-xs text-[#A1A1AA]">
                Computed deterministically from your real FSRS review logs,
                task completion rate, streaks, and goals.
              </p>
            </div>
            <Button
              size="sm"
              variant="primary"
              disabled={!apiConfigured || isBudgetBlocked}
              loading={runningAnalysis}
              onClick={handleRunStudyDiagnosis}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Generate 30d Diagnosis
            </Button>
          </div>

          {analyses.length === 0 ? (
            <p className="py-5 text-xs text-[#8A8A93]">
              No saved reports yet. Click &quot;Generate 30d Diagnosis&quot; for
              an evidence-backed study analysis.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-[#242424]">
              {analyses.slice(0, 5).map((report) => (
                <article key={report.id} className="space-y-2 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#F5F5F5]">
                      {report.title}
                    </h3>
                    <ModelBadge model={report.model} />
                  </div>
                  <MarkdownContent content={report.reportMarkdown} />
                </article>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {isBudgetBlocked ? <BudgetExceededState snapshot={snapshot} /> : null}
      {!apiConfigured ? (
        <AIErrorState
          code="AI_UNCONFIGURED"
          message="Set GEMINI_API_KEY in .env.local on the server to enable AI chat, tutor, flashcard generation, and Gemini TTS. All Stage 1 tools remain fully available."
        />
      ) : null}

      {/* Main Split Chat Workspace */}
      <div className="grid min-h-[580px] gap-4 lg:grid-cols-12">
        <div className="lg:col-span-4 xl:col-span-3">
          <div className="h-[580px]">
            <ConversationList
              conversations={conversations}
              activeId={activeConvId}
              onSelect={(id) => void loadConversation(id)}
              onNewChat={handleNewChat}
              onDelete={(id) => void handleDeleteConversation(id)}
            />
          </div>
        </div>

        <div className="flex h-[580px] flex-col rounded-lg border border-[#242424] bg-[#090909] lg:col-span-8 xl:col-span-9">
          {/* Messages Scroll Viewport */}
          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            {messages.length === 0 && !streaming ? (
              <div className="mx-auto flex h-full max-w-md flex-col items-center justify-center text-center">
                <Sparkles className="h-6 w-6 text-[#A1A1AA]" />
                <h2 className="mt-3 text-base font-semibold text-[#F5F5F5]">
                  {activeModeMeta.label}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1AA]">
                  {activeModeMeta.shortDescription} Your privacy toggles and
                  daily budget caps stay enforced on every turn.
                </p>
              </div>
            ) : null}

            {messages.map((msg) => (
              <div
                key={msg.id}
                className={cn(
                  "rounded-lg border p-4",
                  msg.role === "user"
                    ? "ml-auto max-w-[85%] border-[#242424] bg-[#181818]"
                    : "border-[#242424] bg-[#121212]",
                )}
              >
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#F5F5F5]">
                    {msg.role === "user" ? "You" : "Assistant"}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {msg.status === "partial" ? (
                      <Badge variant="warning">Partial (stopped)</Badge>
                    ) : null}
                    {msg.model ? <ModelBadge model={msg.model} /> : null}
                    {msg.usage?.estimatedCostUsd !== undefined ? (
                      <span className="font-mono tabular-nums text-[#8A8A93]">
                        ~{formatUsd(msg.usage.estimatedCostUsd, 5)}
                      </span>
                    ) : null}
                  </div>
                </div>

                {msg.toolCalls && msg.toolCalls.length > 0 ? (
                  <div className="mb-3 flex flex-wrap gap-1.5">
                    {msg.toolCalls.map((trace, idx) => (
                      <span
                        key={`${trace.name}-${idx}`}
                        className="inline-flex items-center gap-1 rounded border border-[#242424] bg-[#090909] px-2 py-0.5 text-xs text-[#A1A1AA]"
                        title={trace.summary}
                      >
                        <Wrench className="h-3 w-3" />
                        <span className="font-mono">{trace.name}</span>
                      </span>
                    ))}
                  </div>
                ) : null}

                {msg.role === "user" ? (
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#F5F5F5]">
                    {msg.content}
                  </p>
                ) : (
                  <>
                    <MarkdownContent content={msg.content} />
                    <div className="mt-3 flex justify-end border-t border-[#242424] pt-2">
                      <button
                        type="button"
                        onClick={() => void handleRememberPreference(msg.content)}
                        className="inline-flex cursor-pointer items-center gap-1 text-xs text-[#8A8A93] transition-colors hover:text-[#F5F5F5]"
                      >
                        <BookmarkPlus className="h-3 w-3" />
                        Remember preference
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))}

            {/* Active Streaming Turn */}
            {streaming ? (
              <div className="rounded-lg border border-[#242424] bg-[#121212] p-4">
                <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#F5F5F5]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Thinking...
                  </span>
                  <ModelBadge
                    model={streamModel}
                    wasDowngraded={streamDowngraded}
                  />
                </div>
                {streamToolTraces.length > 0 ? (
                  <div className="mb-2 flex flex-wrap gap-1.5">
                    {streamToolTraces.map((trace, i) => (
                      <span
                        key={i}
                        className="inline-flex items-center gap-1 rounded border border-[#242424] bg-[#090909] px-2 py-0.5 text-xs text-[#A1A1AA]"
                      >
                        <Wrench className="h-3 w-3" />
                        <span className="font-mono">{trace.name}</span>
                      </span>
                    ))}
                  </div>
                ) : null}
                {streamText ? (
                  <MarkdownContent content={streamText} />
                ) : (
                  <p className="text-xs text-[#8A8A93]">
                    Preparing response...
                  </p>
                )}
              </div>
            ) : null}

            {/* Action Proposals Requiring Explicit User Confirmation */}
            {proposals.length > 0 ? (
              <div className="space-y-3">
                {proposals.map((prop) => (
                  <ActionProposalCard
                    key={prop.id}
                    proposal={prop}
                    onApprove={handleApproveProposal}
                    onReject={handleRejectProposal}
                  />
                ))}
              </div>
            ) : null}

            {lastError ? (
              <AIErrorState
                message={lastError.message}
                code={lastError.code}
              />
            ) : null}
          </div>

          {/* Composer Footer */}
          <form
            onSubmit={handleSend}
            className="border-t border-[#242424] bg-[#121212] p-3"
          >
            <div className="flex items-end gap-2">
              <textarea
                rows={2}
                value={inputText}
                disabled={streaming || !apiConfigured || isBudgetBlocked}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void handleSend();
                  }
                }}
                placeholder={
                  !apiConfigured
                    ? "Configure GEMINI_API_KEY in .env.local to chat..."
                    : isBudgetBlocked
                      ? "AI budget reached — Stage 1 tools remain available..."
                      : `Message ${activeModeMeta.label} (Shift+Enter for newline)...`
                }
                aria-label="Message AI Assistant"
                className="flex-1 resize-none rounded-md border border-[#242424] bg-[#090909] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#8A8A93] focus:border-[#FFFFFF] focus:outline-none disabled:opacity-50"
              />
              {streaming ? (
                <Button
                  type="button"
                  variant="danger"
                  onClick={handleStopStreaming}
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  Stop
                </Button>
              ) : (
                <Button
                  type="submit"
                  variant="primary"
                  disabled={
                    !inputText.trim() || !apiConfigured || isBudgetBlocked
                  }
                >
                  <Send className="h-3.5 w-3.5" />
                  Send
                </Button>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
