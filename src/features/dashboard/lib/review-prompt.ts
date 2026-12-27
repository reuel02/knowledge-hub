import type { DashboardFlashcardOverview } from "@/types/domain";

export type ReviewPromptState = "empty" | "start" | "continue" | "done";

export interface ReviewPrompt {
  state: ReviewPromptState;
  title: string;
  description: string;
  actionLabel: string;
  href: string;
}

export function pluralize(count: number, singular: string, plural: string) {
  return `${count} ${count === 1 ? singular : plural}`;
}

/**
 * Describes where the user stands in today's flashcard review, using only the
 * saved queue and review log (no recommendation logic).
 */
export function getReviewPrompt(
  flashcards: Pick<
    DashboardFlashcardOverview,
    | "newCards"
    | "learningCards"
    | "reviewCards"
    | "dueToday"
    | "reviewedToday"
  >,
): ReviewPrompt {
  const { dueToday, reviewedToday } = flashcards;
  const totalCards =
    flashcards.newCards + flashcards.learningCards + flashcards.reviewCards;

  if (totalCards === 0) {
    return {
      state: "empty",
      title: "Add your first flashcards",
      description:
        "Create a deck and a few cards. They will show up here when it is time to review them.",
      actionLabel: "Create flashcards",
      href: "/flashcards",
    };
  }

  const reviewsDone = pluralize(reviewedToday, "review", "reviews");

  if (dueToday === 0) {
    return {
      state: "done",
      title: "You're caught up for today",
      description:
        reviewedToday > 0
          ? `${reviewsDone} done today. No cards left to review.`
          : "No cards are due today.",
      actionLabel: "Open flashcards",
      href: "/flashcards",
    };
  }

  const cardsLeft = pluralize(dueToday, "card", "cards");

  if (reviewedToday > 0) {
    return {
      state: "continue",
      title: "Continue today's review",
      description: `${cardsLeft} left. ${reviewsDone} already saved today.`,
      actionLabel: `Continue review (${dueToday})`,
      href: "/flashcards/review",
    };
  }

  return {
    state: "start",
    title: "Start today's review",
    description: `${cardsLeft} to review today.`,
    actionLabel: `Start review (${dueToday})`,
    href: "/flashcards/review",
  };
}
