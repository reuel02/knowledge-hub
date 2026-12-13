import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { toggleOccurrenceSchema } from "@/features/tasks/lib/validation";
import { toggleTaskOccurrence } from "@/features/tasks/services/tasks.service";

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireApiAuth();
    const body: unknown = await request.json();
    const parsed = toggleOccurrenceSchema.parse(body);
    const occurrence = await toggleTaskOccurrence(
      supabase,
      user.id,
      parsed.taskId,
      parsed.occurrenceDate,
      parsed.completed,
    );
    return jsonOk({ occurrence });
  } catch (error) {
    return jsonError(error);
  }
}
