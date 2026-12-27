"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";

export type ToastVariant = "info" | "success" | "error";

export interface ToastAction {
  label: string;
  href: string;
}

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
  action?: ToastAction;
}

interface ToastContextValue {
  toasts: ToastItem[];
  toast: (opts: {
    title: string;
    description?: string;
    variant?: ToastVariant;
    action?: ToastAction;
  }) => void;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    ({
      title,
      description,
      variant = "info",
      action,
    }: {
      title: string;
      description?: string;
      variant?: ToastVariant;
      action?: ToastAction;
    }) => {
      const id =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random()}`;
      setToasts((prev) => [
        ...prev.slice(-4),
        { id, title, description, variant, action },
      ]);
      // Toasts that offer a next step stay longer so there is time to reach it.
      setTimeout(
        () => {
          dismissToast(id);
        },
        action ? 9000 : 4200,
      );
    },
    [dismissToast],
  );

  const value = useMemo(
    () => ({ toasts, toast, dismissToast }),
    [toasts, toast, dismissToast],
  );

  return <ToastContext.Provider value={value}>{children}</ToastContext.Provider>;
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return ctx;
}
