"use client";

import React, { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/hooks/useToast";
import type { NotebookSummary } from "@/types/domain";

export interface NotebookModalProps {
  open: boolean;
  onClose: () => void;
  editingNotebook: NotebookSummary | null;
  onSaved: (savedId?: string) => Promise<void> | void;
}

function NotebookModalForm({
  editingNotebook,
  onClose,
  onSaved,
}: {
  editingNotebook: NotebookSummary | null;
  onClose: () => void;
  onSaved: (savedId?: string) => Promise<void> | void;
}) {
  const { toast } = useToast();
  const [name, setName] = useState(editingNotebook?.name ?? "");
  const [description, setDescription] = useState(
    editingNotebook?.description ?? "",
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError("Notebook name is required.");
      return;
    }

    setSaving(true);
    try {
      const endpoint = editingNotebook
        ? `/api/notebooks/${editingNotebook.id}`
        : "/api/notebooks";
      const method = editingNotebook ? "PATCH" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || null,
        }),
      });

      const payload = (await res.json()) as {
        notebook?: { id: string };
        error?: string;
      };
      if (!res.ok) {
        throw new Error(payload.error || "Failed to save notebook.");
      }

      toast({
        variant: "success",
        title: editingNotebook ? "Notebook updated" : "Notebook created",
      });
      await onSaved(payload.notebook?.id);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save notebook.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Input
        label="Notebook name"
        required
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="e.g., English Grammar, System Architecture"
        error={error ?? undefined}
      />

      <Textarea
        label="Description (optional)"
        rows={3}
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="What notes belong in this notebook?"
      />

      <div className="flex items-center justify-end gap-2 pt-2">
        <Button variant="ghost" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={saving}>
          {editingNotebook ? "Save changes" : "Create notebook"}
        </Button>
      </div>
    </form>
  );
}

export function NotebookModal({
  open,
  onClose,
  editingNotebook,
  onSaved,
}: NotebookModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingNotebook ? "Edit notebook" : "Create notebook"}
      description="Group related knowledge notes into subjects (e.g., English Grammar, Software Engineering, Personal Studies)."
    >
      {open ? (
        <NotebookModalForm
          key={editingNotebook?.id ?? "new"}
          editingNotebook={editingNotebook}
          onClose={onClose}
          onSaved={onSaved}
        />
      ) : null}
    </Modal>
  );
}
