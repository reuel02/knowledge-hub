import { z } from "zod";
import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { taskInputSchema } from "@/features/tasks/lib/validation";
import { deleteTask, updateTask } from "@/features/tasks/services/tasks.service";

const toggleActiveOnlySchema = z.object({
  isActive: z.boolean(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase, user } = await requireApiAuth();
    const { id } = await context.params;
    const body: unknown = await request.json();

    if (
      body &&
      typeof body === "object" &&
      "isActive" in body &&
      !("title" in body)
    ) {
      const { isActive } = toggleActiveOnlySchema.parse(body);
      const task = await updateTask(supabase, user.id, id, { isActive });
      return jsonOk({ task });
    }

    const parsed = taskInputSchema.parse(body);
    const task = await updateTask(supabase, user.id, id, parsed);
    return jsonOk({ task });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase, user } = await requireApiAuth();
    const { id } = await context.params;
    await deleteTask(supabase, user.id, id);
    return jsonOk({ deleted: true });
  } catch (error) {
    return jsonError(error);
  }
}
