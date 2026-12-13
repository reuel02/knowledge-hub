import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { getLocalToday, isValidISODate } from "@/utils/dates";
import { taskInputSchema } from "@/features/tasks/lib/validation";
import {
  createTask,
  getTaskOccurrencesForRange,
  listTaskDefinitions,
} from "@/features/tasks/services/tasks.service";

export async function GET(request: Request) {
  try {
    const { supabase, user, timezone } = await requireApiAuth();
    const url = new URL(request.url);
    const view = url.searchParams.get("view") ?? "range";

    if (view === "definitions") {
      const tasks = await listTaskDefinitions(supabase, user.id);
      return jsonOk({ tasks });
    }

    const today = getLocalToday(timezone);
    const startParam = url.searchParams.get("start");
    const endParam = url.searchParams.get("end");

    const rangeStart =
      startParam && isValidISODate(startParam) ? startParam : today;
    const rangeEnd =
      endParam && isValidISODate(endParam) ? endParam : rangeStart;

    const occurrences = await getTaskOccurrencesForRange(
      supabase,
      user.id,
      rangeStart,
      rangeEnd,
    );

    return jsonOk({ occurrences, today });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireApiAuth();
    const body: unknown = await request.json();
    const parsed = taskInputSchema.parse(body);
    const task = await createTask(supabase, user.id, parsed);
    return jsonOk({ task }, 201);
  } catch (error) {
    return jsonError(error);
  }
}
