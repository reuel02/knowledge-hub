"use client";

import { MessageSquarePlus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import type { AIConversationSummary } from "@/types/ai";
import { cn } from "@/utils/cn";
import { formatRelativeTimestamp } from "@/utils/dates";

export function ConversationList({
  conversations,
  activeId,
  onSelect,
  onNewChat,
  onDelete,
}: {
  conversations: AIConversationSummary[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onNewChat: () => void;
  onDelete: (id: string) => void;
}) {
  return (
    <aside className="flex h-full flex-col rounded-lg border border-[#242424] bg-[#121212]">
      <div className="flex items-center justify-between border-b border-[#242424] p-3">
        <span className="text-xs font-semibold uppercase tracking-wider text-[#8A8A93]">
          History ({conversations.length})
        </span>
        <Button size="sm" variant="secondary" onClick={onNewChat}>
          <MessageSquarePlus className="h-3.5 w-3.5" />
          New chat
        </Button>
      </div>

      <div className="flex-1 divide-y divide-[#242424] overflow-y-auto p-1.5">
        {conversations.length === 0 ? (
          <p className="px-3 py-6 text-center text-xs text-[#8A8A93]">
            No conversations yet. Pick a mode and ask a question.
          </p>
        ) : (
          conversations.map((conv) => {
            const active = conv.id === activeId;
            return (
              <div
                key={conv.id}
                className={cn(
                  "group flex items-center justify-between gap-2 rounded-md px-2.5 py-2.5 transition-colors",
                  active
                    ? "bg-[#1D1D1D] text-[#FFFFFF]"
                    : "text-[#A1A1AA] hover:bg-[#181818] hover:text-[#F5F5F5]",
                )}
              >
                <button
                  type="button"
                  onClick={() => onSelect(conv.id)}
                  className="min-w-0 flex-1 cursor-pointer text-left"
                >
                  <p className="truncate text-xs font-medium text-[#F5F5F5]">
                    {conv.title}
                  </p>
                  <p className="mt-0.5 flex items-center justify-between gap-2 font-mono text-xs text-[#8A8A93]">
                    <span className="truncate">
                      {conv.mode.replace(/_/g, " ")}
                    </span>
                    <span className="shrink-0">
                      {formatRelativeTimestamp(conv.updatedAt)}
                    </span>
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(conv.id)}
                  className="cursor-pointer rounded p-1 text-[#8A8A93] opacity-70 transition-colors hover:text-[#F87171] group-hover:opacity-100"
                  aria-label={`Delete conversation ${conv.title}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
