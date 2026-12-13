"use client";

import React, { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/hooks/useToast";
import type { DeckSummary } from "@/types/domain";

export interface DeckModalProps {
  open: boolean;
  onClose: () => void;
  editingDeck: DeckSummary | null;
  onSaved: () => Promise<void> | void;
}

function DeckModalForm({
  editingDeck,
  onClose,
  onSaved,
}: {
  editingDeck: DeckSummary | null;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}) {
  const { toast } = useToast();
  const [name, setName] = useState(editingDeck?.name ?? "");
  const [description, setDescription] = useState(
    editingDeck?.description ?? "",
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError("Deck name is required.");
      return;
    }

    setSaving(true);
    try {
      const endpoint = editingDeck
        ? `/api/decks/${editingDeck.id}`
        : "/api/decks";
      const method = editingDeck ? "PATCH" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || null,
        }),
      });

      const payload = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(payload.error || "Failed to save deck.");
      }

      toast({
        variant: "success",
        title: editingDeck ? "Deck updated" : "Deck created",
      });
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save deck.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Input
        label="Deck name"
        required
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="e.g., English Expressions, System Design, Grammar"
        error={error ?? undefined}
      />

      <Textarea
        label="Description (optional)"
        rows={3}
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="What belongs in this study deck?"
      />

      <div className="flex items-center justify-end gap-2 pt-2">
        <Button variant="ghost" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={saving}>
          {editingDeck ? "Save changes" : "Create deck"}
        </Button>
      </div>
    </form>
  );
}

export function DeckModal({
  open,
  onClose,
  editingDeck,
  onSaved,
}: DeckModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingDeck ? "Edit deck" : "Create deck"}
      description="Organize flashcards into focused study sets across any subject."
    >
      {open ? (
        <DeckModalForm
          key={editingDeck?.id ?? "new"}
          editingDeck={editingDeck}
          onClose={onClose}
          onSaved={onSaved}
        />
      ) : null}
    </Modal>
  );
}
