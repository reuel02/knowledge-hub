import type { SupabaseClient } from "@supabase/supabase-js";
import { AppError } from "@/lib/supabase/server";
import type {
  AIActionProposalRecord,
  AIConversationMode,
  AIConversationSummary,
  AIMessageRecord,
  AIModelPreference,
  AIToolCallTrace,
  TokenUsageBreakdown,
} from "@/types/ai";
import { listProposalsForConversation } from "./ai-proposals.service";

interface ConversationRow {
  id: string;
  user_id: string;
  title: string;
  mode: string;
  model_preference: string;
  last_model_used: string | null;
  created_at: string;
  updated_at: string;
}

interface MessageRow {
  id: string;
  conversation_id: string;
  user_id: string;
  role: string;
  content: string;
  model: string | null;
  status: string;
  tool_calls: AIToolCallTrace[] | null;
  usage: (TokenUsageBreakdown & { estimatedCostUsd?: number }) | null;
  created_at: string;
}

function mapConversationRow(row: ConversationRow): AIConversationSummary {
  return {
    id: row.id,
    title: row.title,
    mode: row.mode as AIConversationMode,
    modelPreference: row.model_preference as AIModelPreference,
    lastModelUsed: row.last_model_used,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapMessageRow(row: MessageRow): AIMessageRecord {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    role: row.role as AIMessageRecord["role"],
    content: row.content,
    model: row.model,
    status: row.status as AIMessageRecord["status"],
    toolCalls: row.tool_calls,
    usage: row.usage,
    createdAt: row.created_at,
  };
}

export async function listConversations(
  supabase: SupabaseClient,
  userId: string,
): Promise<AIConversationSummary[]> {
  const { data, error } = await supabase
    .from("ai_conversations")
    .select("*")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .limit(40)
    .returns<ConversationRow[]>();

  if (error) {
    throw new AppError(error.message, 500, "CONVERSATIONS_FETCH_FAILED");
  }

  return (data ?? []).map(mapConversationRow);
}

export async function createConversation(
  supabase: SupabaseClient,
  userId: string,
  input: {
    title?: string;
    mode: AIConversationMode;
    modelPreference?: AIModelPreference;
  },
): Promise<AIConversationSummary> {
  const { data, error } = await supabase
    .from("ai_conversations")
    .insert({
      user_id: userId,
      title: input.title?.trim() || "New conversation",
      mode: input.mode,
      model_preference: input.modelPreference ?? "auto",
    })
    .select("*")
    .single<ConversationRow>();

  if (error || !data) {
    throw new AppError(
      error?.message || "Failed to create conversation.",
      500,
      "CONVERSATION_CREATE_FAILED",
    );
  }

  return mapConversationRow(data);
}

export async function getConversationWithMessages(
  supabase: SupabaseClient,
  userId: string,
  conversationId: string,
): Promise<{
  conversation: AIConversationSummary;
  messages: AIMessageRecord[];
  proposals: AIActionProposalRecord[];
}> {
  const { data: conv, error: convError } = await supabase
    .from("ai_conversations")
    .select("*")
    .eq("id", conversationId)
    .eq("user_id", userId)
    .single<ConversationRow>();

  if (convError || !conv) {
    throw new AppError("Conversation not found.", 404, "CONVERSATION_NOT_FOUND");
  }

  const [messagesRes, proposals] = await Promise.all([
    supabase
      .from("ai_messages")
      .select("*")
      .eq("conversation_id", conversationId)
      .eq("user_id", userId)
      .order("created_at", { ascending: true })
      .returns<MessageRow[]>(),
    listProposalsForConversation(supabase, userId, conversationId),
  ]);

  if (messagesRes.error) {
    throw new AppError(messagesRes.error.message, 500, "MESSAGES_FETCH_FAILED");
  }

  return {
    conversation: mapConversationRow(conv),
    messages: (messagesRes.data ?? []).map(mapMessageRow),
    proposals,
  };
}

export async function updateConversation(
  supabase: SupabaseClient,
  userId: string,
  conversationId: string,
  patch: {
    title?: string;
    mode?: AIConversationMode;
    modelPreference?: AIModelPreference;
    lastModelUsed?: string | null;
  },
): Promise<AIConversationSummary> {
  const updates: Record<string, unknown> = {};
  if (patch.title !== undefined) updates.title = patch.title.trim() || "Conversation";
  if (patch.mode !== undefined) updates.mode = patch.mode;
  if (patch.modelPreference !== undefined) {
    updates.model_preference = patch.modelPreference;
  }
  if (patch.lastModelUsed !== undefined) {
    updates.last_model_used = patch.lastModelUsed;
  }

  const { data, error } = await supabase
    .from("ai_conversations")
    .update(updates)
    .eq("id", conversationId)
    .eq("user_id", userId)
    .select("*")
    .single<ConversationRow>();

  if (error || !data) {
    throw new AppError("Conversation not found.", 404, "CONVERSATION_NOT_FOUND");
  }

  return mapConversationRow(data);
}

export async function deleteConversation(
  supabase: SupabaseClient,
  userId: string,
  conversationId: string,
): Promise<void> {
  const { error } = await supabase
    .from("ai_conversations")
    .delete()
    .eq("id", conversationId)
    .eq("user_id", userId);

  if (error) {
    throw new AppError(error.message, 500, "CONVERSATION_DELETE_FAILED");
  }
}

export async function appendConversationMessage(
  supabase: SupabaseClient,
  userId: string,
  input: {
    conversationId: string;
    role: "user" | "assistant" | "tool";
    content: string;
    model?: string | null;
    status?: "complete" | "partial" | "error";
    toolCalls?: AIToolCallTrace[] | null;
    usage?: (TokenUsageBreakdown & { estimatedCostUsd?: number }) | null;
  },
): Promise<AIMessageRecord> {
  const { data, error } = await supabase
    .from("ai_messages")
    .insert({
      conversation_id: input.conversationId,
      user_id: userId,
      role: input.role,
      content: input.content,
      model: input.model ?? null,
      status: input.status ?? "complete",
      tool_calls: input.toolCalls ?? null,
      usage: input.usage ?? null,
    })
    .select("*")
    .single<MessageRow>();

  if (error || !data) {
    throw new AppError(
      error?.message || "Failed to save message.",
      500,
      "MESSAGE_CREATE_FAILED",
    );
  }

  // Touch conversation timestamp so recent list stays ordered
  await supabase
    .from("ai_conversations")
    .update({
      updated_at: new Date().toISOString(),
      ...(input.model ? { last_model_used: input.model } : {}),
    })
    .eq("id", input.conversationId)
    .eq("user_id", userId);

  return mapMessageRow(data);
}
