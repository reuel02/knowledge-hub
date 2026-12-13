"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, Menu, X } from "lucide-react";
import React, { useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { cn } from "@/utils/cn";
import { BrandMark } from "./BrandMark";
import { MAIN_NAV_ITEMS } from "./nav-items";
import { TimezoneSync } from "./TimezoneSync";

export interface AppShellProps {
  userEmail: string;
  userName?: string | null;
  timezone: string;
  children: React.ReactNode;
}

export function AppShell({
  userEmail,
  userName,
  timezone,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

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

  const isRouteActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  const navContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex h-14 items-center gap-2.5 border-b border-[#252525] px-4">
          <Link
            href="/dashboard"
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-2.5 text-[#F5F5F5] transition-opacity hover:opacity-85"
          >
            <BrandMark className="h-5 w-5 text-[#FFFFFF]" />
            <div className="leading-none">
              <span className="block text-sm font-semibold tracking-tight text-[#FFFFFF]">
                Knowledge Hub
              </span>
              <span className="mt-0.5 block text-[10px] font-medium uppercase tracking-widest text-[#737373]">
                Personal Study
              </span>
            </div>
          </Link>
        </div>

        <nav aria-label="Main navigation" className="px-2.5 py-4">
          <ul className="space-y-1">
            {MAIN_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isRouteActive(item.href);

              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors",
                      active
                        ? "bg-[#161616] font-medium text-[#FFFFFF] border border-[#252525]"
                        : "border border-transparent text-[#A3A3A3] hover:bg-[#101010] hover:text-[#F5F5F5]",
                    )}
                  >
                    <Icon
                      className={cn(
                        "h-4 w-4 shrink-0 transition-colors",
                        active
                          ? "text-[#FFFFFF]"
                          : "text-[#737373] group-hover:text-[#F5F5F5]",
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

      <div className="border-t border-[#252525] p-3">
        <div className="mb-2.5 px-2">
          <p className="truncate text-xs font-medium text-[#F5F5F5]">
            {userName || userEmail}
          </p>
          {userName ? (
            <p className="truncate text-[11px] text-[#737373]">{userEmail}</p>
          ) : null}
          <p className="mt-1 truncate font-mono text-[10px] text-[#525252]">
            {timezone}
          </p>
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          disabled={signingOut}
          className="flex w-full items-center gap-2 rounded-md border border-transparent px-2.5 py-2 text-xs font-medium text-[#A3A3A3] transition-colors hover:border-[#252525] hover:bg-[#161616] hover:text-[#F5F5F5] disabled:opacity-50 cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{signingOut ? "Signing out..." : "Sign out"}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh bg-[#090909] text-[#F5F5F5]">
      <TimezoneSync currentTimezone={timezone} />

      {/* Desktop fixed sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-[#252525] bg-[#101010] lg:block">
        {navContent}
      </aside>

      {/* Mobile sticky header */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#252525] bg-[#101010] px-4 lg:hidden">
        <Link
          href="/dashboard"
          className="flex items-center gap-2 text-[#FFFFFF]"
        >
          <BrandMark className="h-5 w-5" />
          <span className="text-sm font-semibold tracking-tight">
            Knowledge Hub
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="flex h-9 w-9 items-center justify-center rounded-md border border-[#252525] bg-[#161616] text-[#F5F5F5]"
          aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
      </header>

      {/* Mobile slide-over drawer */}
      {mobileOpen ? (
        <div
          className="fixed inset-0 z-40 bg-black/70 lg:hidden"
          onClick={() => setMobileOpen(false)}
        >
          <aside
            className="h-full w-64 border-r border-[#252525] bg-[#101010]"
            onClick={(event) => event.stopPropagation()}
          >
            {navContent}
          </aside>
        </div>
      ) : null}

      {/* Main workspace area */}
      <main className="lg:pl-60">
        <div className="mx-auto min-h-[calc(100dvh-3.5rem)] w-full max-w-6xl px-4 py-6 sm:px-6 lg:min-h-dvh lg:px-8 lg:py-8">
          {children}
        </div>
      </main>
    </div>
  );
}
