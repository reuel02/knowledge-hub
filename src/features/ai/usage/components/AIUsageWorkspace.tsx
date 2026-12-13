"use client";

import React, { useState } from "react";
import { AlertCircle, CheckCircle2, RefreshCw, Shield } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/hooks/useToast";
import { formatBudgetUsd, formatUsd } from "@/lib/ai/pricing/money";
import type { AIUsageDashboardData } from "@/types/ai";
import { cn } from "@/utils/cn";

export function AIUsageWorkspace({
  initialData,
}: {
  initialData: AIUsageDashboardData;
}) {
  const { toast } = useToast();
  const [data, setData] = useState<AIUsageDashboardData>(initialData);
  const [refreshing, setRefreshing] = useState(false);

  const [adjAmount, setAdjAmount] = useState("");
  const [adjReason, setAdjReason] = useState("");
  const [savingAdj, setSavingAdj] = useState(false);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/ai/usage");
      const payload = (await res.json()) as AIUsageDashboardData & {
        error?: string;
      };
      if (!res.ok) throw new Error(payload.error || "Failed to refresh usage.");
      setData(payload);
    } catch (err) {
      toast({
        variant: "error",
        title: "Refresh failed",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setRefreshing(false);
    }
  };

  const handleAddAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(adjAmount);
    if (!Number.isFinite(num) || num === 0) {
      toast({
        variant: "error",
        title: "Enter a non-zero USD adjustment amount",
      });
      return;
    }
    if (adjReason.trim().length < 2) {
      toast({ variant: "error", title: "Enter a brief reason" });
      return;
    }

    setSavingAdj(true);
    try {
      const res = await fetch("/api/ai/usage/adjustments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amountUsd: num,
          reason: adjReason.trim(),
        }),
      });
      const payload = (await res.json()) as {
        dashboard?: AIUsageDashboardData;
        error?: string;
      };
      if (!res.ok || !payload.dashboard) {
        throw new Error(payload.error || "Could not record adjustment.");
      }
      setData(payload.dashboard);
      setAdjAmount("");
      setAdjReason("");
      toast({ variant: "success", title: "Usage adjustment saved" });
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not save adjustment",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSavingAdj(false);
    }
  };

  const { snapshot } = data;
  const maxDailySeriesCost = Math.max(
    0.001,
    ...data.dailySeries.map((d) => d.estimatedCostUsd),
  );

  return (
    <div className="space-y-8">
      <PageHeader
        title="AI Usage & Budget"
        description="Track local estimated Gemini token consumption, daily and monthly caps, safety reserve, and external spend adjustments."
        actions={
          <div className="flex items-center gap-2.5">
            <Badge variant={data.apiConfigured ? "success" : "warning"}>
              {data.apiConfigured
                ? "API Status: Configured"
                : "API Status: Not Configured"}
            </Badge>
            <Button
              size="sm"
              variant="secondary"
              loading={refreshing}
              onClick={handleRefresh}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
          </div>
        }
      />

      {/* Explicit Transparency Notice */}
      <div className="flex items-start gap-3 rounded-lg border border-[#242424] bg-[#121212] px-4 py-3 text-xs text-[#A1A1AA]">
        <Shield className="mt-0.5 h-4 w-4 shrink-0 text-[#4ADE80]" />
        <p className="leading-relaxed">
          All figures below are{" "}
          <strong className="text-[#F5F5F5]">
            local estimates computed per API response
          </strong>{" "}
          from official Gemini Developer API token pricing. They track your
          operational budget ({formatUsd(snapshot.monthlyBudgetUsd, 2)} of{" "}
          {formatUsd(snapshot.creditsUsd, 2)} credits, preserving{" "}
          {formatUsd(snapshot.safetyReserveUsd, 2)} untouched reserve) and do
          not replace official Google Cloud / AI Studio billing invoices.
          {snapshot.unknownUsageCount > 0
            ? ` ${snapshot.unknownUsageCount} request(s) returned without SDK usageMetadata.`
            : ""}
        </p>
      </div>

      {/* Threshold Alerts */}
      {snapshot.monthlyUsagePct >= 50 ? (
        <div
          className={cn(
            "flex items-center gap-2.5 rounded-lg border px-4 py-3 text-xs",
            snapshot.monthlyBlocked || snapshot.monthlyUsagePct >= 90
              ? "border-[#F87171]/40 bg-[#F87171]/10 text-[#F87171]"
              : "border-[#FBBF24]/40 bg-[#FBBF24]/10 text-[#FBBF24]",
          )}
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>
            {snapshot.monthlyBlocked
              ? "Operational monthly budget exhausted. AI requests are paused while Stage 1 study tools remain active and your safety reserve remains untouched."
              : `Monthly operational budget is at ${snapshot.monthlyUsagePct.toFixed(1)}% (${formatBudgetUsd(snapshot.monthlyRemainingUsd)} remaining).`}
          </span>
        </div>
      ) : null}

      {/* Top Financial Summary Strip */}
      <section
        aria-label="Financial Summary"
        className="grid grid-cols-1 divide-y divide-[#242424] overflow-hidden rounded-lg border border-[#242424] bg-[#121212] sm:grid-cols-2 sm:divide-x lg:grid-cols-4 lg:divide-y-0"
      >
        <div className="p-5">
          <span className="text-xs font-medium text-[#A1A1AA]">
            Monthly Operational Spend
          </span>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#F5F5F5]">
            {formatBudgetUsd(snapshot.monthlyUsedUsd)}
            <span className="ml-1.5 text-sm font-normal text-[#8A8A93]">
              / {formatUsd(snapshot.monthlyBudgetUsd, 2)}
            </span>
          </p>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#181818]">
            <div
              className={cn(
                "h-full transition-all",
                snapshot.monthlyBlocked
                  ? "bg-[#F87171]"
                  : snapshot.monthlyUsagePct >= 80
                    ? "bg-[#FBBF24]"
                    : "bg-[#FFFFFF]",
              )}
              style={{ width: `${Math.min(100, snapshot.monthlyUsagePct)}%` }}
            />
          </div>
          <p className="mt-2 font-mono text-xs tabular-nums text-[#8A8A93]">
            {snapshot.monthlyUsagePct.toFixed(1)}% used ·{" "}
            {formatBudgetUsd(snapshot.monthlyRemainingUsd)} remaining
          </p>
        </div>

        <div className="p-5">
          <span className="text-xs font-medium text-[#A1A1AA]">
            Today&apos;s Allowance ({snapshot.budgetMode})
          </span>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#F5F5F5]">
            {formatBudgetUsd(snapshot.dailyUsedUsd)}
            <span className="ml-1.5 text-sm font-normal text-[#8A8A93]">
              / {formatBudgetUsd(snapshot.dailyBudgetUsd)}
            </span>
          </p>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#181818]">
            <div
              className={cn(
                "h-full transition-all",
                snapshot.dailyBlocked
                  ? "bg-[#F87171]"
                  : snapshot.dailyUsagePct >= 85
                    ? "bg-[#FBBF24]"
                    : "bg-[#4ADE80]",
              )}
              style={{ width: `${Math.min(100, snapshot.dailyUsagePct)}%` }}
            />
          </div>
          <p className="mt-2 font-mono text-xs tabular-nums text-[#8A8A93]">
            {snapshot.dailyRemainingUsd <= 0
              ? "Daily cap reached"
              : `${formatBudgetUsd(snapshot.dailyRemainingUsd)} left today · ${snapshot.remainingDaysInMonth}d left`}
          </p>
        </div>

        <div className="p-5">
          <span className="text-xs font-medium text-[#A1A1AA]">
            Untouched Safety Reserve
          </span>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#4ADE80]">
            {formatUsd(snapshot.safetyReserveUsd, 2)}
          </p>
          <p className="mt-3 text-xs text-[#8A8A93]">
            Protected out of {formatUsd(snapshot.creditsUsd, 2)} total credits
          </p>
        </div>

        <div className="p-5">
          <span className="text-xs font-medium text-[#A1A1AA]">
            End-of-Month Projection
          </span>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#F5F5F5]">
            {formatBudgetUsd(data.projectionEndOfMonthUsd)}
          </p>
          <p className="mt-3 font-mono text-xs tabular-nums text-[#8A8A93]">
            Adjustments: {snapshot.adjustmentsTotalUsd >= 0 ? "+" : ""}
            {formatBudgetUsd(snapshot.adjustmentsTotalUsd)}
          </p>
        </div>
      </section>

      {/* Feature & Model Breakdown */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-lg border border-[#242424] bg-[#121212]">
          <div className="border-b border-[#242424] px-5 py-3.5">
            <h2 className="text-sm font-semibold text-[#F5F5F5]">
              Estimated Cost by Feature
            </h2>
          </div>
          {data.byFeature.length === 0 ? (
            <p className="px-5 py-6 text-xs text-[#8A8A93]">
              No AI requests recorded this billing period yet.
            </p>
          ) : (
            <div className="divide-y divide-[#242424]">
              {data.byFeature.map((row) => (
                <div
                  key={row.feature}
                  className="flex items-center justify-between gap-4 px-5 py-3 text-xs"
                >
                  <div>
                    <p className="font-medium text-[#F5F5F5]">{row.feature}</p>
                    <p className="mt-0.5 font-mono tabular-nums text-[#8A8A93]">
                      {row.calls} calls · {row.inputTokens.toLocaleString()} in ·{" "}
                      {(row.outputTokens + row.thinkingTokens).toLocaleString()}{" "}
                      out
                      {row.audioOutputTokens > 0
                        ? ` · ${row.audioOutputTokens.toLocaleString()} audio`
                        : ""}
                    </p>
                  </div>
                  <span className="font-mono font-semibold tabular-nums text-[#F5F5F5]">
                    {formatUsd(row.estimatedCostUsd, 4)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-lg border border-[#242424] bg-[#121212]">
          <div className="border-b border-[#242424] px-5 py-3.5">
            <h2 className="text-sm font-semibold text-[#F5F5F5]">
              Estimated Cost by Model
            </h2>
          </div>
          {data.byModel.length === 0 ? (
            <p className="px-5 py-6 text-xs text-[#8A8A93]">
              No model calls recorded yet.
            </p>
          ) : (
            <div className="divide-y divide-[#242424]">
              {data.byModel.map((row) => (
                <div
                  key={row.model}
                  className="flex items-center justify-between gap-4 px-5 py-3 text-xs"
                >
                  <div>
                    <p className="font-mono font-medium text-[#F5F5F5]">
                      {row.model}
                    </p>
                    <p className="mt-0.5 font-mono tabular-nums text-[#8A8A93]">
                      {row.calls} calls · {row.inputTokens.toLocaleString()} in ·{" "}
                      {row.outputTokens.toLocaleString()} out
                    </p>
                  </div>
                  <span className="font-mono font-semibold tabular-nums text-[#F5F5F5]">
                    {formatUsd(row.estimatedCostUsd, 4)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Daily Trend */}
      {data.dailySeries.length > 0 ? (
        <section className="rounded-lg border border-[#242424] bg-[#121212] p-5">
          <h2 className="mb-4 text-sm font-semibold text-[#F5F5F5]">
            Daily Estimated Spend ({snapshot.periodKey})
          </h2>
          <div className="space-y-2.5">
            {data.dailySeries.map((day) => {
              const barWidth = Math.max(
                4,
                Math.round((day.estimatedCostUsd / maxDailySeriesCost) * 100),
              );
              return (
                <div
                  key={day.date}
                  className="grid grid-cols-[96px_1fr_92px] items-center gap-3 text-xs"
                >
                  <span className="font-mono tabular-nums text-[#A1A1AA]">
                    {day.date}
                  </span>
                  <div className="h-2 overflow-hidden rounded-full bg-[#181818]">
                    <div
                      className="h-full rounded-full bg-[#F5F5F5]"
                      style={{ width: `${barWidth}%` }}
                    />
                  </div>
                  <span className="text-right font-mono tabular-nums text-[#F5F5F5]">
                    {formatUsd(day.estimatedCostUsd, 4)}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Manual Usage Reconciliation */}
      <section className="rounded-lg border border-[#242424] bg-[#121212] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#F5F5F5]">
              External Usage Reconciliation
            </h2>
            <p className="mt-1 text-xs text-[#A1A1AA]">
              Log manual USD adjustments to reflect external Google AI Studio
              API usage against the shared monthly operational limit.
            </p>
          </div>
        </div>

        <form
          onSubmit={handleAddAdjustment}
          className="grid gap-3 sm:grid-cols-[180px_1fr_auto] sm:items-end"
        >
          <Input
            label="Adjustment (USD)"
            type="number"
            step="0.01"
            value={adjAmount}
            onChange={(e) => setAdjAmount(e.target.value)}
            placeholder="0.50 or -0.25"
          />
          <Input
            label="Reason"
            type="text"
            value={adjReason}
            onChange={(e) => setAdjReason(e.target.value)}
            placeholder="e.g., External AI Studio console test usage"
          />
          <Button type="submit" variant="secondary" loading={savingAdj}>
            <CheckCircle2 className="h-3.5 w-3.5" />
            Record adjustment
          </Button>
        </form>

        {data.adjustments.length > 0 ? (
          <div className="mt-4 divide-y divide-[#242424] border-t border-[#242424]">
            {data.adjustments.map((adj) => (
              <div
                key={adj.id}
                className="flex items-center justify-between gap-3 py-2.5 text-xs"
              >
                <div>
                  <p className="text-[#F5F5F5]">{adj.reason}</p>
                  <p className="font-mono text-[#8A8A93]">{adj.usageDate}</p>
                </div>
                <span
                  className={cn(
                    "font-mono font-semibold tabular-nums",
                    adj.amountUsd >= 0 ? "text-[#FBBF24]" : "text-[#4ADE80]",
                  )}
                >
                  {adj.amountUsd >= 0 ? "+" : ""}
                  {formatUsd(adj.amountUsd, 4)}
                </span>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      {/* Active Pricing Schedule Reference */}
      <section className="overflow-hidden rounded-lg border border-[#242424] bg-[#121212]">
        <div className="border-b border-[#242424] px-5 py-3.5">
          <h2 className="text-sm font-semibold text-[#F5F5F5]">
            Reference Gemini Model Pricing Catalog
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#242424] bg-[#0E0E0E] text-[#8A8A93]">
              <tr>
                <th className="px-4 py-2.5 font-medium">Model</th>
                <th className="px-4 py-2.5 font-medium">Tier</th>
                <th className="px-4 py-2.5 font-medium">Input / 1M</th>
                <th className="px-4 py-2.5 font-medium">Output / 1M</th>
                <th className="px-4 py-2.5 font-medium">Window</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#242424] font-mono tabular-nums">
              {data.pricingCatalog.map((row) => (
                <tr
                  key={`${row.modelId}:${row.effectiveFrom}`}
                  className="hover:bg-[#181818]"
                >
                  <td className="px-4 py-2.5 text-[#F5F5F5]">{row.modelId}</td>
                  <td className="px-4 py-2.5 font-sans text-[#A1A1AA]">
                    {row.tier}
                  </td>
                  <td className="px-4 py-2.5 text-[#F5F5F5]">
                    {formatUsd(row.inputPricePerMillionUsd, 2)}
                  </td>
                  <td className="px-4 py-2.5 text-[#F5F5F5]">
                    {formatUsd(
                      row.audioOutputPricePerMillionUsd ??
                        row.outputPricePerMillionUsd,
                      2,
                    )}
                    {row.tier === "tts" ? " audio" : ""}
                  </td>
                  <td className="px-4 py-2.5 text-[#8A8A93]">
                    {row.effectiveFrom}
                    {row.effectiveUntil ? ` – ${row.effectiveUntil}` : "+"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Recent Logs */}
      {data.recentLogs.length > 0 ? (
        <section className="overflow-hidden rounded-lg border border-[#242424] bg-[#121212]">
          <div className="border-b border-[#242424] px-5 py-3.5">
            <h2 className="text-sm font-semibold text-[#F5F5F5]">
              Recent API Call Ledger
            </h2>
          </div>
          <div className="divide-y divide-[#242424]">
            {data.recentLogs.slice(0, 20).map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-[#F5F5F5]">
                      {log.feature}
                    </span>
                    <span className="font-mono text-[#A1A1AA]">
                      {log.model}
                    </span>
                    <Badge
                      variant={
                        log.status === "completed"
                          ? "success"
                          : log.status === "aborted"
                            ? "warning"
                            : "danger"
                      }
                    >
                      {log.status}
                    </Badge>
                  </div>
                  <p className="font-mono tabular-nums text-[#8A8A93]">
                    {log.usageDate} ·{" "}
                    {log.usageKnown
                      ? `${log.inputTokens} in / ${log.outputTokens + log.thinkingTokens} out${log.audioOutputTokens > 0 ? ` / ${log.audioOutputTokens} audio` : ""}`
                      : "Usage metadata unavailable"}
                  </p>
                </div>
                <span className="font-mono font-semibold tabular-nums text-[#F5F5F5]">
                  {formatUsd(log.estimatedCostUsd, 5)}
                </span>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
