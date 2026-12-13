"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  FolderPlus,
  Layers,
  Pencil,
  Play,
  Plus,
  Search,
  Tag,
  Trash2,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { AudioPlayerButton } from "@/components/shared/AudioPlayerButton";
import { Badge, type BadgeVariant } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/hooks/useToast";
import type { CardSchedulingState, CardType } from "@/types/database";
import type {
  CategorySummary,
  DeckSummary,
  FlashcardItem,
} from "@/types/domain";
import { formatRelativeTimestamp } from "@/utils/dates";
import { CategoryManagerModal } from "./CategoryManagerModal";
import { DeckModal } from "./DeckModal";
import { FlashcardEditorModal } from "./FlashcardEditorModal";
import { MaskedRichTextRenderer, RichTextRenderer } from "./RichTextRenderer";

const STATE_BADGE_MAP: Record<
  CardSchedulingState,
  { label: string; variant: BadgeVariant }
> = {
  new: { label: "New", variant: "info" },
  learning: { label: "Learning", variant: "warning" },
  relearning: { label: "Relearning", variant: "danger" },
  review: { label: "Review", variant: "success" },
};

const TYPE_LABEL_MAP: Record<CardType, string> = {
  basic: "Basic",
  qa: "Q&A",
  fill_in_blank: "Fill in Blank",
};

export interface FlashcardsWorkspaceProps {
  initialDecks: DeckSummary[];
  initialCategories: CategorySummary[];
  initialCards: FlashcardItem[];
}

export function FlashcardsWorkspace({
  initialDecks,
  initialCategories,
  initialCards,
}: FlashcardsWorkspaceProps) {
  const { toast } = useToast();

  const [decks, setDecks] = useState<DeckSummary[]>(initialDecks);
  const [categories, setCategories] =
    useState<CategorySummary[]>(initialCategories);
  const [cards, setCards] = useState<FlashcardItem[]>(initialCards);
  const [loadingLibrary, setLoadingLibrary] = useState(false);

  // Filters
  const [search, setSearch] = useState("");
  const [deckFilter, setDeckFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState<CardType | "all">("all");
  const [stateFilter, setStateFilter] = useState<CardSchedulingState | "all">(
    "all",
  );

  // Modals
  const [deckModalOpen, setDeckModalOpen] = useState(false);
  const [editingDeck, setEditingDeck] = useState<DeckSummary | null>(null);
  const [deletingDeck, setDeletingDeck] = useState<DeckSummary | null>(null);
  const [deletingDeckLoading, setDeletingDeckLoading] = useState(false);

  const [categoryModalOpen, setCategoryModalOpen] = useState(false);

  const [cardModalOpen, setCardModalOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<FlashcardItem | null>(null);
  const [deletingCard, setDeletingCard] = useState<FlashcardItem | null>(null);
  const [deletingCardLoading, setDeletingCardLoading] = useState(false);

  const refreshDecksAndCategories = useCallback(async () => {
    const [dRes, cRes] = await Promise.all([
      fetch("/api/decks"),
      fetch("/api/categories"),
    ]);
    if (dRes.ok) {
      const dData = (await dRes.json()) as { decks: DeckSummary[] };
      setDecks(dData.decks);
    }
    if (cRes.ok) {
      const cData = (await cRes.json()) as { categories: CategorySummary[] };
      setCategories(cData.categories);
    }
  }, []);

  const refreshCards = useCallback(async () => {
    setLoadingLibrary(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (deckFilter !== "all") params.set("deckId", deckFilter);
      if (categoryFilter !== "all") params.set("categoryId", categoryFilter);
      if (typeFilter !== "all") params.set("cardType", typeFilter);
      if (stateFilter !== "all") params.set("state", stateFilter);

      const res = await fetch(`/api/flashcards?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to fetch flashcards");
      const data = (await res.json()) as { cards: FlashcardItem[] };
      setCards(data.cards);
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not refresh flashcards",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setLoadingLibrary(false);
    }
  }, [search, deckFilter, categoryFilter, typeFilter, stateFilter, toast]);

  const refreshAll = useCallback(async () => {
    await Promise.all([refreshDecksAndCategories(), refreshCards()]);
  }, [refreshDecksAndCategories, refreshCards]);

  // Debounce search and filter refreshes
  useEffect(() => {
    const timer = setTimeout(() => {
      void refreshCards();
    }, 200);
    return () => clearTimeout(timer);
  }, [refreshCards]);

  const handleDeleteDeck = async () => {
    if (!deletingDeck) return;
    setDeletingDeckLoading(true);
    try {
      const res = await fetch(`/api/decks/${deletingDeck.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to delete deck.");
      }
      if (deckFilter === deletingDeck.id) {
        setDeckFilter("all");
      }
      setDeletingDeck(null);
      toast({ variant: "success", title: "Deck deleted" });
      await refreshAll();
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not delete deck",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setDeletingDeckLoading(false);
    }
  };

  const handleDeleteCard = async () => {
    if (!deletingCard) return;
    setDeletingCardLoading(true);
    try {
      const res = await fetch(`/api/flashcards/${deletingCard.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to delete flashcard.");
      }
      setDeletingCard(null);
      toast({ variant: "success", title: "Flashcard deleted" });
      await refreshAll();
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not delete flashcard",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setDeletingCardLoading(false);
    }
  };

  const handleMoveCardDeck = async (cardId: string, nextDeckId: string) => {
    try {
      const res = await fetch(`/api/flashcards/${cardId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deckId: nextDeckId }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to move card.");
      }
      toast({ variant: "success", title: "Moved card to deck" });
      await refreshAll();
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not move flashcard",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const totalDue = decks.reduce((acc, d) => acc + d.dueCards, 0);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Flashcards"
        description="Organize decks and categories, highlight key phrases, and review with FSRS spaced repetition."
        actions={
          <>
            <Button
              variant="secondary"
              onClick={() => setCategoryModalOpen(true)}
            >
              <Tag className="h-3.5 w-3.5" />
              Categories
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setEditingDeck(null);
                setDeckModalOpen(true);
              }}
            >
              <FolderPlus className="h-3.5 w-3.5" />
              New deck
            </Button>
            <Button
              variant="secondary"
              disabled={decks.length === 0}
              onClick={() => {
                setEditingCard(null);
                setCardModalOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              New card
            </Button>
            <Link
              href="/flashcards/review"
              className="inline-flex h-9 items-center gap-2 rounded-md border border-[#FFFFFF] bg-[#FFFFFF] px-3.5 text-sm font-medium text-[#090909] transition-colors hover:bg-[#E5E5E5]"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>Review due ({totalDue})</span>
            </Link>
          </>
        }
      />

      {/* Decks Section */}
      <section aria-labelledby="decks-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2
            id="decks-heading"
            className="text-sm font-semibold uppercase tracking-wider text-[#A3A3A3]"
          >
            Decks
          </h2>
          <span className="font-mono text-xs text-[#737373]">
            {decks.length} {decks.length === 1 ? "deck" : "decks"}
          </span>
        </div>

        {decks.length === 0 ? (
          <EmptyState
            icon={<Layers className="h-5 w-5" />}
            title="Create your first study deck"
            description="Decks group cards by subject or study focus (for example: English Expressions, Grammar, or System Design)."
            action={
              <Button
                variant="primary"
                onClick={() => {
                  setEditingDeck(null);
                  setDeckModalOpen(true);
                }}
              >
                <FolderPlus className="h-3.5 w-3.5" />
                Create deck
              </Button>
            }
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {decks.map((deck) => (
              <div
                key={deck.id}
                className="flex flex-col justify-between rounded-lg border border-[#252525] bg-[#101010] p-4 transition-colors hover:border-[#363636]"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setDeckFilter((prev) =>
                          prev === deck.id ? "all" : deck.id,
                        )
                      }
                      className="min-w-0 text-left cursor-pointer"
                    >
                      <h3 className="truncate text-sm font-semibold text-[#F5F5F5] hover:underline">
                        {deck.name}
                      </h3>
                    </button>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingDeck(deck);
                          setDeckModalOpen(true);
                        }}
                        className="rounded p-1 text-[#737373] transition-colors hover:bg-[#161616] hover:text-[#F5F5F5] cursor-pointer"
                        aria-label={`Edit deck ${deck.name}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingDeck(deck)}
                        className="rounded p-1 text-[#737373] transition-colors hover:bg-[#161616] hover:text-[#EF4444] cursor-pointer"
                        aria-label={`Delete deck ${deck.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  {deck.description ? (
                    <p className="mt-1 line-clamp-2 text-xs text-[#737373]">
                      {deck.description}
                    </p>
                  ) : null}
                </div>

                <div className="mt-4 space-y-3">
                  <div className="grid grid-cols-4 gap-2 border-t border-[#252525] pt-3 text-center">
                    <div>
                      <span className="block font-mono text-sm font-semibold tabular-nums text-[#F5F5F5]">
                        {deck.totalCards}
                      </span>
                      <span className="text-[10px] uppercase tracking-wider text-[#737373]">
                        Total
                      </span>
                    </div>
                    <div>
                      <span className="block font-mono text-sm font-semibold tabular-nums text-[#3B82F6]">
                        {deck.newCards}
                      </span>
                      <span className="text-[10px] uppercase tracking-wider text-[#737373]">
                        New
                      </span>
                    </div>
                    <div>
                      <span className="block font-mono text-sm font-semibold tabular-nums text-[#F59E0B]">
                        {deck.learningCards}
                      </span>
                      <span className="text-[10px] uppercase tracking-wider text-[#737373]">
                        Learn
                      </span>
                    </div>
                    <div>
                      <span className="block font-mono text-sm font-semibold tabular-nums text-[#22C55E]">
                        {deck.dueCards}
                      </span>
                      <span className="text-[10px] uppercase tracking-wider text-[#737373]">
                        Due
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Link
                      href={`/flashcards/review?deckId=${deck.id}`}
                      className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md border border-[#252525] bg-[#161616] text-xs font-medium text-[#F5F5F5] transition-colors hover:border-[#363636] hover:bg-[#1C1C1C]"
                    >
                      <Play className="h-3 w-3" />
                      Study deck
                    </Link>
                    <Button
                      size="sm"
                      variant={deckFilter === deck.id ? "primary" : "ghost"}
                      onClick={() =>
                        setDeckFilter((prev) =>
                          prev === deck.id ? "all" : deck.id,
                        )
                      }
                    >
                      {deckFilter === deck.id ? "Filtered" : "Cards"}
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Card Library Section */}
      <section aria-labelledby="library-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="library-heading"
            className="text-sm font-semibold uppercase tracking-wider text-[#A3A3A3]"
          >
            Card Library
          </h2>
          <span className="font-mono text-xs text-[#737373]">
            {cards.length} {cards.length === 1 ? "card" : "cards"}
          </span>
        </div>

        {/* Filter Bar */}
        <div className="grid gap-2.5 rounded-lg border border-[#252525] bg-[#101010] p-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative sm:col-span-2 lg:col-span-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#525252]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search cards..."
              aria-label="Search flashcards"
              className="h-9 w-full rounded-md border border-[#252525] bg-[#090909] pl-9 pr-3 text-sm text-[#F5F5F5] placeholder:text-[#525252] focus:border-[#F5F5F5] focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by deck"
            value={deckFilter}
            onChange={(e) => setDeckFilter(e.target.value)}
            className="h-9 rounded-md border border-[#252525] bg-[#090909] px-3 text-sm text-[#F5F5F5] focus:border-[#F5F5F5] focus:outline-none"
          >
            <option value="all">All decks</option>
            {decks.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-9 rounded-md border border-[#252525] bg-[#090909] px-3 text-sm text-[#F5F5F5] focus:border-[#F5F5F5] focus:outline-none"
          >
            <option value="all">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by card type"
            value={typeFilter}
            onChange={(e) =>
              setTypeFilter(e.target.value as CardType | "all")
            }
            className="h-9 rounded-md border border-[#252525] bg-[#090909] px-3 text-sm text-[#F5F5F5] focus:border-[#F5F5F5] focus:outline-none"
          >
            <option value="all">All card types</option>
            <option value="basic">Basic Review</option>
            <option value="qa">Q &amp; A</option>
            <option value="fill_in_blank">Fill in the Blank</option>
          </select>

          <select
            aria-label="Filter by learning state"
            value={stateFilter}
            onChange={(e) =>
              setStateFilter(e.target.value as CardSchedulingState | "all")
            }
            className="h-9 rounded-md border border-[#252525] bg-[#090909] px-3 text-sm text-[#F5F5F5] focus:border-[#F5F5F5] focus:outline-none"
          >
            <option value="all">All states</option>
            <option value="new">New</option>
            <option value="learning">Learning</option>
            <option value="review">Review</option>
            <option value="relearning">Relearning</option>
          </select>
        </div>

        {/* Cards List */}
        {loadingLibrary && cards.length === 0 ? (
          <div className="space-y-3">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : cards.length === 0 ? (
          <EmptyState
            icon={<Layers className="h-5 w-5" />}
            title="No flashcards match your filters"
            description={
              decks.length === 0
                ? "Create a deck first, then add your first flashcard."
                : "Create a flashcard or clear your active search filters."
            }
            action={
              decks.length > 0 ? (
                <Button
                  variant="primary"
                  onClick={() => {
                    setEditingCard(null);
                    setCardModalOpen(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Create flashcard
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="divide-y divide-[#252525] rounded-lg border border-[#252525] bg-[#101010]">
            {cards.map((card) => {
              const stateInfo = STATE_BADGE_MAP[card.scheduling.state];
              const isBlank =
                card.cardType === "fill_in_blank" &&
                typeof card.typeData.blank_start === "number" &&
                typeof card.typeData.blank_end === "number";

              return (
                <article
                  key={card.id}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={stateInfo.variant}>
                        {stateInfo.label}
                      </Badge>
                      <Badge variant="neutral">
                        {TYPE_LABEL_MAP[card.cardType]}
                      </Badge>
                      <Badge variant="outline">{card.deckName}</Badge>
                      {card.categories.map((cat) => (
                        <Badge key={cat.id} variant="neutral">
                          {cat.name}
                        </Badge>
                      ))}
                    </div>

                    <div className="text-sm font-medium leading-relaxed text-[#F5F5F5]">
                      {isBlank ? (
                        <MaskedRichTextRenderer
                          segments={card.frontContent}
                          blankStart={card.typeData.blank_start!}
                          blankEnd={card.typeData.blank_end!}
                        />
                      ) : (
                        <RichTextRenderer segments={card.frontContent} />
                      )}
                    </div>

                    <div className="text-xs leading-relaxed text-[#A3A3A3]">
                      {card.cardType === "fill_in_blank" ? (
                        <span>
                          Blank:{" "}
                          <span className="font-mono text-[#F5F5F5]">
                            {card.typeData.blank_text}
                          </span>
                          {card.backPlain &&
                          card.backPlain !== card.typeData.blank_text ? (
                            <>
                              {" · "}
                              <RichTextRenderer segments={card.backContent} />
                            </>
                          ) : null}
                        </span>
                      ) : (
                        <RichTextRenderer segments={card.backContent} />
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-[11px] text-[#737373]">
                      <span className="font-mono">
                        Next review:{" "}
                        {card.scheduling.state === "new"
                          ? "Ready now"
                          : formatRelativeTimestamp(card.scheduling.due)}
                      </span>
                      <span className="font-mono">
                        Reps: {card.scheduling.reps}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                    <AudioPlayerButton
                      flashcardId={card.id}
                      status={card.audioStatus}
                      errorMessage={card.audioError}
                      compact
                      onAudioUpdated={(update) => {
                        setCards((prev) =>
                          prev.map((item) =>
                            item.id === card.id
                              ? {
                                  ...item,
                                  audioStatus: update.audioStatus,
                                  audioError: update.audioError,
                                  audioStoragePath: update.audioStoragePath,
                                }
                              : item,
                          ),
                        );
                      }}
                    />

                    {decks.length > 1 ? (
                      <select
                        aria-label={`Move card to another deck`}
                        value={card.deckId}
                        onChange={(e) =>
                          void handleMoveCardDeck(card.id, e.target.value)
                        }
                        className="h-8 max-w-[130px] rounded-md border border-[#252525] bg-[#161616] px-2 text-xs text-[#A3A3A3] focus:border-[#F5F5F5] focus:outline-none"
                      >
                        {decks.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    ) : null}

                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setEditingCard(card);
                        setCardModalOpen(true);
                      }}
                      aria-label="Edit flashcard"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>

                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setDeletingCard(card)}
                      className="text-[#A3A3A3] hover:text-[#EF4444]"
                      aria-label="Delete flashcard"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Modals */}
      <DeckModal
        open={deckModalOpen}
        onClose={() => setDeckModalOpen(false)}
        editingDeck={editingDeck}
        onSaved={refreshAll}
      />

      <CategoryManagerModal
        open={categoryModalOpen}
        onClose={() => setCategoryModalOpen(false)}
        categories={categories}
        onUpdated={refreshAll}
      />

      <FlashcardEditorModal
        open={cardModalOpen}
        onClose={() => setCardModalOpen(false)}
        decks={decks}
        categories={categories}
        defaultDeckId={deckFilter !== "all" ? deckFilter : undefined}
        editingCard={editingCard}
        onSaved={refreshAll}
      />

      <ConfirmDialog
        open={Boolean(deletingDeck)}
        onClose={() => setDeletingDeck(null)}
        onConfirm={handleDeleteDeck}
        loading={deletingDeckLoading}
        title="Delete deck"
        description={`Delete "${deletingDeck?.name ?? ""}" and all flashcards inside it? Review history dates remain preserved.`}
      />

      <ConfirmDialog
        open={Boolean(deletingCard)}
        onClose={() => setDeletingCard(null)}
        onConfirm={handleDeleteCard}
        loading={deletingCardLoading}
        title="Delete flashcard"
        description="Permanently delete this flashcard and its audio recording?"
      />
    </div>
  );
}
