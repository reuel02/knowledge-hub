"use client";

import React, { useCallback, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  Pencil,
  Plus,
  Sparkles,
  Tags,
  Trash2,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { useToast } from "@/hooks/useToast";
import type { FinanceCategoryRow, FinanceNature } from "../../domain/types";

const COLOR_SWATCHES = [
  "#F5F5F5",
  "#A1A1AA",
  "#22C55E",
  "#3B82F6",
  "#F59E0B",
  "#EF4444",
  "#60A5FA",
  "#FBBF24",
] as const;

export function CategoriesWorkspace({
  initialCategories,
}: {
  initialCategories: FinanceCategoryRow[];
}) {
  const { toast } = useToast();
  const [categories, setCategories] =
    useState<FinanceCategoryRow[]>(initialCategories);
  const [showArchived, setShowArchived] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingCategory, setEditingCategory] =
    useState<FinanceCategoryRow | null>(null);
  const [bootstrapping, setBootstrapping] = useState(false);

  // Reclassify / delete modal state
  const [deleteTarget, setDeleteTarget] =
    useState<FinanceCategoryRow | null>(null);
  const [inUseMessage, setInUseMessage] = useState<string | null>(null);
  const [reclassifyToId, setReclassifyToId] = useState("");
  const [deleting, setDeleting] = useState(false);

  const refresh = useCallback(async () => {
    const res = await fetch("/api/finance/categories?includeArchived=true");
    if (res.ok) {
      const json = (await res.json()) as { categories: FinanceCategoryRow[] };
      setCategories(json.categories);
    }
  }, []);

  const handleBootstrap = async () => {
    setBootstrapping(true);
    try {
      const res = await fetch("/api/finance/bootstrap", { method: "POST" });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to load defaults.");
      }
      toast({ variant: "success", title: "Starter categories & accounts loaded" });
      await refresh();
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not load starter defaults",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setBootstrapping(false);
    }
  };

  const handleArchiveToggle = async (cat: FinanceCategoryRow) => {
    try {
      const res = await fetch(`/api/finance/categories/${cat.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isArchived: !cat.is_archived }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to update category.");
      }
      toast({
        variant: "success",
        title: cat.is_archived ? "Category restored" : "Category archived",
      });
      await refresh();
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not update category",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const attemptDelete = async (reclassifyId?: string) => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const qs = reclassifyId ? `?reclassifyToId=${encodeURIComponent(reclassifyId)}` : "";
      const res = await fetch(`/api/finance/categories/${deleteTarget.id}${qs}`, {
        method: "DELETE",
      });

      if (res.status === 409) {
        const err = (await res.json()) as { error?: string };
        setInUseMessage(
          err.error ||
            "This category is linked to existing entries. Choose a replacement category to reclassify them, or archive it instead.",
        );
        const sameNature = categories.filter(
          (c) =>
            c.id !== deleteTarget.id &&
            c.nature === deleteTarget.nature &&
            !c.is_archived,
        );
        setReclassifyToId(sameNature[0]?.id ?? "");
        return;
      }

      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to delete category.");
      }

      toast({
        variant: "success",
        title: reclassifyId
          ? "Records reclassified and category deleted"
          : "Category deleted",
      });
      setDeleteTarget(null);
      setInUseMessage(null);
      await refresh();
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

  const visible = categories.filter((c) => showArchived || !c.is_archived);
  const incomeCategories = visible.filter((c) => c.nature === "income");
  const expenseCategories = visible.filter((c) => c.nature === "expense");

  const replacementOptions = deleteTarget
    ? categories.filter(
        (c) =>
          c.id !== deleteTarget.id &&
          c.nature === deleteTarget.nature &&
          !c.is_archived,
      )
    : [];

  const renderSection = (
    title: string,
    nature: FinanceNature,
    items: FinanceCategoryRow[],
  ) => (
    <section className="rounded-lg border border-[#242424] bg-[#121212]">
      <div className="flex items-center justify-between border-b border-[#242424] px-5 py-4">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-[#F5F5F5]">
            {title}
          </h2>
          <p className="mt-0.5 text-xs text-[#8A8A93]">
            {nature === "income"
              ? "Used for salary, benefits, and other inflows."
              : "Used for direct expenses, recurring bills, and card purchases."}
          </p>
        </div>
        <Badge variant="neutral">{items.length}</Badge>
      </div>

      {items.length === 0 ? (
        <div className="p-6 text-center text-xs text-[#8A8A93]">
          No {nature} categories found.
        </div>
      ) : (
        <div className="divide-y divide-[#242424]">
          {items.map((cat) => (
            <div
              key={cat.id}
              className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-[#181818]"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full border border-[#363636]"
                  style={{ backgroundColor: cat.color || "#8A8A93" }}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-sm font-medium text-[#F5F5F5]">
                      {cat.name}
                    </span>
                    {cat.is_archived ? (
                      <Badge variant="neutral">Archived</Badge>
                    ) : null}
                    {cat.default_budget_group ? (
                      <Badge variant="outline">{cat.default_budget_group}</Badge>
                    ) : null}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setEditingCategory(cat);
                    setFormOpen(true);
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Edit</span>
                </Button>

                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleArchiveToggle(cat)}
                >
                  {cat.is_archived ? (
                    <>
                      <ArchiveRestore className="h-3.5 w-3.5" />
                      <span>Restore</span>
                    </>
                  ) : (
                    <>
                      <Archive className="h-3.5 w-3.5" />
                      <span>Archive</span>
                    </>
                  )}
                </Button>

                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setDeleteTarget(cat);
                    setInUseMessage(null);
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5 text-[#F87171]" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );

  return (
    <div className="space-y-8">
      <PageHeader
        title="Categories"
        description="Organize income and expense classifications. Categories classify entries; budget groups allocate monthly percentage slices."
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setShowArchived((prev) => !prev)}
            >
              {showArchived ? "Hide archived" : "Show archived"}
            </Button>
            {categories.length === 0 ? (
              <Button
                variant="secondary"
                size="sm"
                loading={bootstrapping}
                onClick={handleBootstrap}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Load starter defaults</span>
              </Button>
            ) : null}
            <Button
              variant="primary"
              onClick={() => {
                setEditingCategory(null);
                setFormOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              <span>New category</span>
            </Button>
          </>
        }
      />

      {categories.length === 0 ? (
        <EmptyState
          icon={<Tags className="h-5 w-5" />}
          title="No categories configured yet"
          description="Load editable starter income and expense categories or create your own structure."
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button
                variant="primary"
                loading={bootstrapping}
                onClick={handleBootstrap}
              >
                Load starter categories & accounts
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  setEditingCategory(null);
                  setFormOpen(true);
                }}
              >
                Create manually
              </Button>
            </div>
          }
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {renderSection("Expense Categories", "expense", expenseCategories)}
          {renderSection("Income Categories", "income", incomeCategories)}
        </div>
      )}

      {formOpen ? (
        <CategoryFormModal
          key={editingCategory?.id ?? "new-cat"}
          open={formOpen}
          category={editingCategory}
          onClose={() => {
            setFormOpen(false);
            setEditingCategory(null);
          }}
          onSaved={refresh}
        />
      ) : null}

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => {
          setDeleteTarget(null);
          setInUseMessage(null);
        }}
        title={
          inUseMessage
            ? `Reclassify or Archive "${deleteTarget?.name ?? ""}"`
            : `Delete "${deleteTarget?.name ?? ""}"?`
        }
        maxWidthClass="max-w-md"
      >
        {inUseMessage ? (
          <div className="space-y-4">
            <p className="text-sm leading-relaxed text-[#A1A1AA]">
              {inUseMessage}
            </p>

            {replacementOptions.length > 0 ? (
              <Select
                label="Reclassify existing records to"
                value={reclassifyToId}
                onChange={(e) => setReclassifyToId(e.target.value)}
              >
                {replacementOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            ) : (
              <p className="text-xs text-[#FBBF24]">
                No other active {deleteTarget?.nature} category is available for reclassification. Archive this category instead.
              </p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#242424] pt-4">
              <Button
                variant="secondary"
                onClick={async () => {
                  if (deleteTarget) {
                    await handleArchiveToggle(deleteTarget);
                    setDeleteTarget(null);
                    setInUseMessage(null);
                  }
                }}
                disabled={deleting}
              >
                Archive instead
              </Button>
              {replacementOptions.length > 0 ? (
                <Button
                  variant="danger"
                  loading={deleting}
                  onClick={() => attemptDelete(reclassifyToId)}
                >
                  Reclassify & Delete
                </Button>
              ) : null}
            </div>
          </div>
        ) : (
          <div>
            <p className="text-sm leading-relaxed text-[#A1A1AA]">
              Unused categories can be deleted permanently. If this category is already referenced by entries, you will be asked to archive or reclassify them.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <Button
                variant="ghost"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                loading={deleting}
                onClick={() => attemptDelete()}
              >
                Delete category
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function CategoryFormModal({
  open,
  onClose,
  category,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  category: FinanceCategoryRow | null;
  onSaved: () => Promise<void>;
}) {
  const { toast } = useToast();
  const isEditing = Boolean(category);

  const [name, setName] = useState(category?.name ?? "");
  const [nature, setNature] = useState<FinanceNature>(
    category?.nature ?? "expense",
  );
  const [color, setColor] = useState(category?.color ?? "#A1A1AA");
  const [defaultBudgetGroup, setDefaultBudgetGroup] = useState(
    category?.default_budget_group ?? "",
  );
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      toast({ variant: "error", title: "Category name is required" });
      return;
    }

    setSaving(true);
    try {
      const url = category
        ? `/api/finance/categories/${category.id}`
        : "/api/finance/categories";
      const method = category ? "PATCH" : "POST";

      const payload = category
        ? {
            name: name.trim(),
            color,
            defaultBudgetGroup:
              category.nature === "expense"
                ? defaultBudgetGroup.trim() || null
                : null,
          }
        : {
            name: name.trim(),
            nature,
            color,
            defaultBudgetGroup:
              nature === "expense" ? defaultBudgetGroup.trim() || null : null,
          };

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to save category.");
      }

      toast({
        variant: "success",
        title: category ? "Category updated" : "Category created",
      });
      await onSaved();
      onClose();
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not save category",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={category ? "Edit Category" : "New Category"}
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Category name"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Groceries, Salary, Health"
        />

        <Select
          label="Nature"
          value={nature}
          disabled={isEditing}
          onChange={(e) => setNature(e.target.value as FinanceNature)}
        >
          <option value="expense">Expense</option>
          <option value="income">Income</option>
        </Select>

        {nature === "expense" ? (
          <Input
            label="Suggested budget group (optional)"
            value={defaultBudgetGroup}
            onChange={(e) => setDefaultBudgetGroup(e.target.value)}
            placeholder="e.g. Fixed Expenses, Leisure, Variable"
            hint="Used as a suggestion when configuring monthly percentage budget slices."
          />
        ) : null}

        <div>
          <span className="mb-2 block text-xs font-medium text-[#A1A1AA]">
            Indicator color
          </span>
          <div className="flex flex-wrap gap-2">
            {COLOR_SWATCHES.map((swatch) => (
              <button
                key={swatch}
                type="button"
                onClick={() => setColor(swatch)}
                aria-label={`Select color ${swatch}`}
                className={`h-7 w-7 rounded-md border cursor-pointer transition-transform ${
                  color === swatch
                    ? "scale-105 border-[#FFFFFF] ring-2 ring-[#FFFFFF]/40"
                    : "border-[#363636]"
                }`}
                style={{ backgroundColor: swatch }}
              />
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[#242424] pt-4">
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={saving}>
            {category ? "Save changes" : "Create category"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
