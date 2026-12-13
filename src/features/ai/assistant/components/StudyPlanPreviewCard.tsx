"use client";

import React, { useState } from "react";
import { Calendar, Check, Pencil, X } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import type { AIActionProposalRecord } from "@/types/ai";

interface ProposedPlanTask {
  title: string;
  notes?: string | null;
  recurrence_type: string;
  days_of_week?: number[];
  interval?: number;
  start_date: string;
  end_date?: string | null;
}

export function StudyPlanPreviewCard({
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
  const payload = proposal.payload as {
    plan_title?: string;
    rationale?: string;
    tasks?: ProposedPlanTask[];
  };

  const [editing, setEditing] = useState(false);
  const [tasks, setTasks] = useState<ProposedPlanTask[]>(
    Array.isArray(payload.tasks) ? payload.tasks : [],
  );
  const [busy, setBusy] = useState(false);

  const isPending = proposal.status === "pending";

  const handleConfirm = async () => {
    setBusy(true);
    try {
      await onApprove(proposal.id, {
        ...payload,
        tasks,
      });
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
    <div className="rounded-lg border border-[#242424] bg-[#121212] p-4">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#242424] pb-3">
        <div className="flex items-start gap-2.5">
          <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[#60A5FA]" />
          <div>
            <p className="text-sm font-semibold text-[#F5F5F5]">
              {payload.plan_title || "Proposed Study Plan"}
            </p>
            {payload.rationale ? (
              <p className="mt-0.5 text-xs text-[#A1A1AA]">{payload.rationale}</p>
            ) : null}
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
            ? "Awaiting approval"
            : proposal.status}
        </Badge>
      </div>

      <div className="mt-3 divide-y divide-[#242424]">
        {tasks.map((task, idx) => (
          <div key={`${task.title}-${idx}`} className="py-2.5 text-xs">
            {editing && isPending ? (
              <div className="grid gap-2 sm:grid-cols-[1fr_140px]">
                <input
                  type="text"
                  value={task.title}
                  onChange={(e) => {
                    const next = [...tasks];
                    next[idx] = { ...task, title: e.target.value };
                    setTasks(next);
                  }}
                  className="h-8 rounded border border-[#242424] bg-[#090909] px-2.5 text-xs text-[#F5F5F5]"
                />
                <input
                  type="date"
                  value={task.start_date}
                  onChange={(e) => {
                    const next = [...tasks];
                    next[idx] = { ...task, start_date: e.target.value };
                    setTasks(next);
                  }}
                  className="h-8 rounded border border-[#242424] bg-[#090909] px-2 font-mono text-xs text-[#F5F5F5]"
                />
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-medium text-[#F5F5F5]">{task.title}</p>
                  {task.notes ? (
                    <p className="mt-0.5 text-[#A1A1AA]">{task.notes}</p>
                  ) : null}
                </div>
                <span className="font-mono tabular-nums text-[#8A8A93]">
                  {task.recurrence_type} · {task.start_date}
                </span>
              </div>
            )}
          </div>
        ))}
      </div>

      {isPending ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#242424] pt-3">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setEditing((v) => !v)}
          >
            <Pencil className="h-3.5 w-3.5" />
            {editing ? "Done editing" : "Edit tasks"}
          </Button>
          <div className="flex items-center gap-2">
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
              onClick={handleConfirm}
            >
              <Check className="h-3.5 w-3.5" />
              Approve &amp; Create Tasks
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
