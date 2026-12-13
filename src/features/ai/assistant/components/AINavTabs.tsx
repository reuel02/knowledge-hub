"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, SlidersHorizontal, Sparkles } from "lucide-react";
import { cn } from "@/utils/cn";

const AI_TABS = [
  { href: "/ai", label: "Assistant", icon: Sparkles, exact: true },
  { href: "/ai/usage", label: "Usage & Budget", icon: BarChart3, exact: false },
  { href: "/ai/settings", label: "AI Settings", icon: SlidersHorizontal, exact: false },
] as const;

export function AINavTabs() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="AI Workspace Navigation"
      className="flex flex-wrap items-center gap-1.5 border-b border-[#242424] pb-3"
    >
      {AI_TABS.map((tab) => {
        const active = tab.exact
          ? pathname === tab.href
          : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        const Icon = tab.icon;

        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={cn(
              "inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors",
              active
                ? "border-[#FFFFFF] bg-[#FFFFFF] text-[#090909]"
                : "border-[#242424] bg-[#121212] text-[#A1A1AA] hover:border-[#2F2F2F] hover:text-[#F5F5F5]",
            )}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{tab.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
