"use client";

import Link from "next/link";
import {
  APP_MODULES,
  type AppModuleDefinition,
} from "@/lib/modules/registry";
import { cn } from "@/utils/cn";

export interface ModuleSwitcherProps {
  activeModule: AppModuleDefinition;
  onSelect?: () => void;
}

/**
 * Every area stays visible, so switching is a single click. The last active
 * module is persisted by `AppShell` when the pathname changes.
 */
export function ModuleSwitcher({ activeModule, onSelect }: ModuleSwitcherProps) {
  return (
    <nav aria-label="Areas" className="px-3 pt-3 pb-1">
      <ul className="grid grid-cols-2 gap-1 rounded-md border border-[#242424] bg-[#121212] p-1">
        {APP_MODULES.map((mod) => {
          const Icon = mod.icon;
          const selected = mod.id === activeModule.id;

          return (
            <li key={mod.id}>
              <Link
                href={mod.defaultHref}
                onClick={onSelect}
                aria-current={selected ? "true" : undefined}
                title={mod.shortDescription}
                className={cn(
                  "flex h-9 items-center justify-center gap-2 rounded px-2 text-xs font-medium transition-colors duration-150",
                  selected
                    ? "bg-[#242424] text-[#FFFFFF]"
                    : "text-[#A1A1AA] hover:bg-[#181818] hover:text-[#F5F5F5]",
                )}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{mod.title}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
