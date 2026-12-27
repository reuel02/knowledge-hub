"use client";

import React from "react";
import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";

export interface FormFooterProps {
  submitLabel: string;
  saving: boolean;
  disabled?: boolean;
  /** Stays visible until the next attempt, unlike a toast. */
  saveError: string | null;
  confirmingDiscard: boolean;
  onCancel: () => void;
  onKeepEditing: () => void;
}

/**
 * Keeps saving, failure and discard decisions in one place at the bottom of a
 * modal form, visible even when the fields scroll on small screens.
 */
export function FormFooter({
  submitLabel,
  saving,
  disabled,
  saveError,
  confirmingDiscard,
  onCancel,
  onKeepEditing,
}: FormFooterProps) {
  return (
    <div className="sticky -bottom-4 -mx-5 -mb-4 border-t border-[#242424] bg-[#121212] px-5 py-3">
      {saveError ? (
        <div
          role="alert"
          className="mb-3 flex items-start gap-2 text-xs leading-relaxed text-[#F87171]"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <p>{saveError}</p>
        </div>
      ) : null}

      {confirmingDiscard ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3"
        >
          <p className="text-sm text-[#F5F5F5]">Discard what you typed?</p>
          <div className="flex items-center gap-2">
            <Button variant="danger" onClick={onCancel}>
              Discard
            </Button>
            <Button key="keep" variant="primary" onClick={onKeepEditing}>
              Keep editing
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-end gap-2">
          <Button variant="ghost" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
          <Button
            key="submit"
            type="submit"
            variant="primary"
            loading={saving}
            disabled={disabled}
          >
            {submitLabel}
          </Button>
        </div>
      )}
    </div>
  );
}
