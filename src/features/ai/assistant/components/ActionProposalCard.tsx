"use client";

import React, { useState } from "react";
import { Check, Layers, StickyNote, X } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import type { AIActionProposalRecord } from "@/types/ai";
import { StudyPlanPreviewCard } from "./StudyPlanPreviewCard";

export function ActionProposalCard({
  proposal,
  onApprove,
  onReject,
}: {
  proposal: AIActionProposalRecord;
  onApprove: (
    proposalId: string,
    editedPayload?: Record<string, unknown>,
  ) => Promise<void>;
  onReject: (proposalId: string) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);

  if (proposal.actionType === "create_study_plan_proposal") {
    return (
      <StudyPlanPreviewCard
        proposal={proposal}
        onApprove={onApprove}
        onReject={onReject}
      />
    );
  }

  const isPending = proposal.status === "pending";
  const isFlashcards = proposal.actionType === "create_flashcards_proposal";
  const cards = isFlashcards && Array.isArray(proposal.payload.cards)
    ? (proposal.payload.cards as Array<{
        card_type?: string;
        front_text?: string;
        back_text?: string;
      }>)
    : null;

  const handleApprove = async () => {
    setBusy(true);
    try {
      await onApprove(proposal.id);
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async () => {
    setBusy(true);
    try {
      await onReject(proposal.id);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-lg border border-[#242424] bg-[#121212] p-4 text-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          {isFlashcards ? (
            <Layers className="mt-0.5 h-4 w-4 shrink-0 text-[#4ADE80]" />
          ) : (
            <StickyNote className="mt-0.5 h-4 w-4 shrink-0 text-[#A1A1AA]" />
          )}
          <div>
            <p className="text-sm font-semibold text-[#F5F5F5]">
              {proposal.summary}
            </p>
            <p className="mt-0.5 font-mono text-[#8A8A93]">
              {proposal.actionType.replace(/_/g, " ")}
            </p>
          </div>
        </div>

        <Badge
          variant={
            proposal.status === "executed"
              ? "success"
              : proposal.status === "rejected"
                ? "neutral"
                : proposal.status === "failed"
                  ? "danger"
                  : "warning"
          }
        >
          {proposal.status === "pending"
            ? "Requires confirmation"
            : proposal.status}
        </Badge>
      </div>

      {cards && cards.length > 0 ? (
        <div className="mt-3 divide-y divide-[#242424] border-t border-[#242424]">
          {cards.slice(0, 6).map((c, idx) => (
            <div key={idx} className="py-2">
              <p className="font-medium text-[#F5F5F5]">{c.front_text}</p>
              <p className="mt-0.5 text-[#A1A1AA]">{c.back_text}</p>
            </div>
          ))}
          {cards.length > 6 ? (
            <p className="pt-2 text-[#8A8A93]">
              +{cards.length - 6} more card(s) included
            </p>
          ) : null}
        </div>
      ) : null}

      {proposal.errorMessage ? (
        <p className="mt-2 text-[#F87171]">{proposal.errorMessage}</p>
      ) : null}

      {isPending ? (
        <div className="mt-3 flex items-center justify-end gap-2 border-t border-[#242424] pt-3">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={busy}
            onClick={handleReject}
          >
            <X className="h-3.5 w-3.5" />
            Reject
          </Button>
          <Button
            type="button"
            size="sm"
            variant="primary"
            loading={busy}
            onClick={handleApprove}
          >
            <Check className="h-3.5 w-3.5" />
            Approve &amp; Execute
          </Button>
        </div>
      ) : null}
    </div>
  );
}
