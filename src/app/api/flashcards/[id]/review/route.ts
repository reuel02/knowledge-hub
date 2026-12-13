import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { reviewSubmissionSchema } from "@/features/flashcards/lib/validation";
import { submitFlashcardReview } from "@/features/flashcards/services/flashcards.service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase, user, timezone } = await requireApiAuth();
    const { id } = await context.params;
    const body: unknown = await request.json();
    const { rating } = reviewSubmissionSchema.parse(body);
    const result = await submitFlashcardReview(
      supabase,
      user.id,
      id,
      rating,
      timezone,
    );
    return jsonOk(result);
  } catch (error) {
    return jsonError(error);
  }
}
