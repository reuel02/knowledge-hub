"use client";

import React, { useState } from "react";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/hooks/useToast";
import type { CategorySummary } from "@/types/domain";

export interface CategoryManagerModalProps {
  open: boolean;
  onClose: () => void;
  categories: CategorySummary[];
  onUpdated: () => Promise<void> | void;
}

export function CategoryManagerModal({
  open,
  onClose,
  categories,
  onUpdated,
}: CategoryManagerModalProps) {
  const { toast } = useToast();
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingTarget, setDeletingTarget] = useState<CategorySummary | null>(
    null,
  );
  const [deleting, setDeleting] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    try {
      const res = await fetch("/api/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName.trim() }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Failed to create category.");
      }
      setNewName("");
      toast({ variant: "success", title: "Category created" });
      await onUpdated();
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not create category",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setCreating(false);
    }
  };

  const handleSaveEdit = async (categoryId: string) => {
    if (!editingName.trim()) return;
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/categories/${categoryId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: editingName.trim() }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Failed to update category.");
      }
      setEditingId(null);
      toast({ variant: "success", title: "Category updated" });
      await onUpdated();
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not rename category",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/categories/${deletingTarget.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        throw new Error(data.error || "Failed to delete category.");
      }
      setDeletingTarget(null);
      toast({ variant: "success", title: "Category deleted" });
      await onUpdated();
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not delete category",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title="Manage categories"
        description="Classify flashcards independently from decks (e.g., Vocabulary, Grammar, Technical Knowledge)."
      >
        <form onSubmit={handleCreate} className="mb-4 flex items-end gap-2">
          <div className="flex-1">
            <Input
              label="New category"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g., Phrasal Verbs, Pronunciation, Algorithms"
            />
          </div>
          <Button type="submit" variant="primary" loading={creating}>
            <Plus className="h-3.5 w-3.5" />
            Add
          </Button>
        </form>

        <div className="divide-y divide-[#242424] rounded-md border border-[#242424] bg-[#090909]">
          {categories.length === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-[#8A8A93]">
              No categories yet. Add one above to classify your cards.
            </p>
          ) : (
            categories.map((cat) => (
              <div
                key={cat.id}
                className="flex items-center justify-between gap-2 px-3 py-2.5"
              >
                {editingId === cat.id ? (
                  <div className="flex flex-1 items-center gap-2">
                    <input
                      type="text"
                      value={editingName}
                      onChange={(e) => setEditingName(e.target.value)}
                      className="h-8 flex-1 rounded border border-[#2F2F2F] bg-[#121212] px-2.5 text-sm text-[#F5F5F5] focus:border-[#FFFFFF] focus:outline-none"
                      aria-label="Category name"
                    />
                    <Button
                      size="sm"
                      variant="primary"
                      loading={savingEdit}
                      onClick={() => handleSaveEdit(cat.id)}
                      aria-label="Save category name"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setEditingId(null)}
                      aria-label="Cancel rename"
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ) : (
                  <>
                    <div className="min-w-0">
                      <span className="text-sm font-medium text-[#F5F5F5]">
                        {cat.name}
                      </span>
                      <span className="ml-2 font-mono text-xs tabular-nums text-[#8A8A93]">
                        {cat.cardCount ?? 0} cards
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(cat.id);
                          setEditingName(cat.name);
                        }}
                        className="cursor-pointer rounded p-1.5 text-[#A1A1AA] transition-colors hover:bg-[#181818] hover:text-[#F5F5F5]"
                        aria-label={`Edit ${cat.name}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingTarget(cat)}
                        className="cursor-pointer rounded p-1.5 text-[#A1A1AA] transition-colors hover:bg-[#181818] hover:text-[#F87171]"
                        aria-label={`Delete ${cat.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deletingTarget)}
        onClose={() => setDeletingTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title="Delete category"
        description={`Remove "${deletingTarget?.name ?? ""}"? Flashcards using this category will stay intact.`}
      />
    </>
  );
}
