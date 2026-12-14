"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, Menu, X } from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import {
  MODULE_COOKIE_NAME,
  resolveModuleFromPathname,
  type ModuleNavItem,
} from "@/lib/modules/registry";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { cn } from "@/utils/cn";
import { BrandMark } from "./BrandMark";
import { ModuleSwitcher } from "./ModuleSwitcher";

export interface AppShellProps {
  userFooter: React.ReactNode;
  children: React.ReactNode;
}

export function AppShell({ userFooter, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const activeModule = resolveModuleFromPathname(pathname);
  const lastSyncedModuleRef = useRef<string | null>(null);

  useEffect(() => {
    if (lastSyncedModuleRef.current === activeModule.id) return;
    lastSyncedModuleRef.current = activeModule.id;

    document.cookie = `${MODULE_COOKIE_NAME}=${activeModule.id}; path=/; max-age=31536000; samesite=lax`;
    void fetch("/api/profile/module", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ moduleId: activeModule.id }),
    }).catch(() => {
      // Non-blocking sync; direct URL navigation never blocked
    });
  }, [activeModule.id]);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
      router.push("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  const isRouteActive = (item: ModuleNavItem) =>
    item.exact
      ? pathname === item.href
      : pathname === item.href || pathname.startsWith(`${item.href}/`);

  const navContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex h-14 items-center border-b border-[#242424] px-4">
          <Link
            href={activeModule.defaultHref}
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-2.5 text-[#F5F5F5] transition-opacity duration-150 hover:opacity-85"
          >
            <BrandMark className="h-5 w-5 text-[#FFFFFF]" />
            <span className="text-sm font-semibold tracking-tight text-[#FFFFFF]">
              Knowledge Hub
            </span>
          </Link>
        </div>

        <ModuleSwitcher
          activeModule={activeModule}
          onSelect={() => setMobileOpen(false)}
        />

        <nav
          aria-label={`${activeModule.title} navigation`}
          className="px-3 py-3"
        >
          <ul className="space-y-1">
            {activeModule.navItems.map((item) => {
              const Icon = item.icon;
              const active = isRouteActive(item);

              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors duration-150",
                      active
                        ? "border border-[#242424] bg-[#181818] font-medium text-[#FFFFFF]"
                        : "border border-transparent text-[#A1A1AA] hover:bg-[#141414] hover:text-[#F5F5F5]",
                    )}
                  >
                    <Icon
                      className={cn(
                        "h-4 w-4 shrink-0 transition-colors duration-150",
                        active
                          ? "text-[#FFFFFF]"
                          : "text-[#8A8A93] group-hover:text-[#F5F5F5]",
                      )}
                      aria-hidden="true"
                    />
                    <span>{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>

      <div className="border-t border-[#242424] p-3">
        {userFooter}
        <button
          type="button"
          onClick={handleSignOut}
          disabled={signingOut}
          className="flex w-full items-center gap-2 rounded-md border border-transparent px-2.5 py-2 text-xs font-medium text-[#A1A1AA] transition-colors duration-150 hover:border-[#242424] hover:bg-[#161616] hover:text-[#F5F5F5] disabled:opacity-50 cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{signingOut ? "Signing out..." : "Sign out"}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh bg-[#090909] text-[#F5F5F5]">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-[#242424] bg-[#0E0E0E] lg:block">
        {navContent}
      </aside>

      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#242424] bg-[#0E0E0E] px-4 lg:hidden">
        <Link
          href={activeModule.defaultHref}
          className="flex items-center gap-2 text-[#FFFFFF]"
        >
          <BrandMark className="h-5 w-5" />
          <span className="text-sm font-semibold tracking-tight">
            Knowledge Hub
          </span>
          <span className="rounded border border-[#242424] bg-[#121212] px-1.5 py-0.5 text-[11px] font-medium text-[#A1A1AA]">
            {activeModule.title}
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="flex h-9 w-9 items-center justify-center rounded-md border border-[#242424] bg-[#121212] text-[#F5F5F5]"
          aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
      </header>

      {mobileOpen ? (
        <div
          className="fixed inset-0 z-40 bg-black/75 lg:hidden"
          onClick={() => setMobileOpen(false)}
        >
          <aside
            className="h-full w-64 border-r border-[#242424] bg-[#0E0E0E]"
            onClick={(event) => event.stopPropagation()}
          >
            {navContent}
          </aside>
        </div>
      ) : null}

      <main className="lg:pl-60">
        <div className="mx-auto min-h-[calc(100dvh-3.5rem)] w-full max-w-6xl px-5 py-6 sm:px-8 lg:min-h-dvh lg:py-8">
          {children}
        </div>
      </main>
    </div>
  );
}
