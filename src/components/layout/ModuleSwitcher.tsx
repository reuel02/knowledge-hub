"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronsUpDown } from "lucide-react";
import {
  APP_MODULES,
  type AppModuleDefinition,
} from "@/lib/modules/registry";
import { cn } from "@/utils/cn";

export interface ModuleSwitcherProps {
  activeModule: AppModuleDefinition;
  onSelect?: () => void;
}

export function ModuleSwitcher({ activeModule, onSelect }: ModuleSwitcherProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const ActiveIcon = activeModule.icon;

  const handleSelectModule = (mod: AppModuleDefinition) => {
    setOpen(false);
    onSelect?.();

    void fetch("/api/profile/module", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ moduleId: mod.id }),
    }).catch(() => {
      // Non-blocking profile persistence
    });

    router.push(mod.defaultHref);
  };

  return (
    <div ref={containerRef} className="relative px-3 pt-3 pb-1">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={`Switch area (current: ${activeModule.title})`}
        className={cn(
          "flex w-full items-center justify-between gap-2.5 rounded-md border px-2.5 py-2 text-left transition-colors duration-150 cursor-pointer",
          open
            ? "border-[#363636] bg-[#181818]"
            : "border-[#242424] bg-[#121212] hover:border-[#363636] hover:bg-[#161616]",
        )}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#242424] bg-[#181818] text-[#FFFFFF]">
            <ActiveIcon className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <span className="block truncate text-xs font-semibold text-[#F5F5F5]">
              {activeModule.title}
            </span>
            <span className="block truncate text-[11px] text-[#8A8A93]">
              Active area
            </span>
          </div>
        </div>
        <ChevronsUpDown
          className="h-3.5 w-3.5 shrink-0 text-[#8A8A93]"
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div
          id={menuId}
          role="listbox"
          aria-label="Select workspace area"
          className="absolute inset-x-3 top-full z-40 mt-1.5 rounded-lg border border-[#363636] bg-[#121212] p-1"
        >
          {APP_MODULES.map((mod) => {
            const Icon = mod.icon;
            const selected = mod.id === activeModule.id;

            return (
              <button
                key={mod.id}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => handleSelectModule(mod)}
                className={cn(
                  "flex w-full items-center justify-between gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors duration-150 cursor-pointer",
                  selected
                    ? "bg-[#181818] text-[#FFFFFF]"
                    : "text-[#A1A1AA] hover:bg-[#181818] hover:text-[#F5F5F5]",
                )}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0",
                      selected ? "text-[#FFFFFF]" : "text-[#8A8A93]",
                    )}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <span className="block truncate text-xs font-medium text-[#F5F5F5]">
                      {mod.title}
                    </span>
                    <span className="block truncate text-[11px] text-[#8A8A93]">
                      {mod.shortDescription}
                    </span>
                  </div>
                </div>
                {selected ? (
                  <Check
                    className="h-3.5 w-3.5 shrink-0 text-[#FFFFFF]"
                    aria-hidden="true"
                  />
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
