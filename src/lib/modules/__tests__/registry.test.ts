import { describe, expect, it } from "vitest";
import { Wallet } from "lucide-react";
import {
  APP_MODULES,
  DEFAULT_MODULE_ID,
  getModuleById,
  getProtectedRoutePrefixes,
  isValidModuleId,
  resolveModuleFromPathname,
  type AppModuleDefinition,
} from "../registry";

describe("module registry", () => {
  it("resolves Studies and Finance paths accurately", () => {
    expect(resolveModuleFromPathname("/dashboard").id).toBe("studies");
    expect(resolveModuleFromPathname("/ai/settings").id).toBe("studies");
    expect(resolveModuleFromPathname("/flashcards/review").id).toBe("studies");
    expect(resolveModuleFromPathname("/tasks").id).toBe("studies");
    expect(resolveModuleFromPathname("/calendar").id).toBe("studies");
    expect(resolveModuleFromPathname("/notes").id).toBe("studies");
    expect(resolveModuleFromPathname("/goals").id).toBe("studies");
    expect(resolveModuleFromPathname("/studies").id).toBe("studies");

    expect(resolveModuleFromPathname("/finance").id).toBe("finance");
    expect(resolveModuleFromPathname("/finance/transactions").id).toBe("finance");
    expect(resolveModuleFromPathname("/finance/recurring").id).toBe("finance");
    expect(resolveModuleFromPathname("/finance/cards").id).toBe("finance");
    expect(resolveModuleFromPathname("/finance/budget").id).toBe("finance");
    expect(resolveModuleFromPathname("/finance/categories").id).toBe("finance");

    expect(resolveModuleFromPathname("/unknown-path").id).toBe(DEFAULT_MODULE_ID);
  });

  it("keeps Studies and Finance navigation completely isolated", () => {
    const studies = getModuleById("studies");
    const finance = getModuleById("finance");

    expect(studies.navItems.some((item) => item.href.startsWith("/finance"))).toBe(
      false,
    );
    expect(
      finance.navItems.every((item) => item.href === "/finance" || item.href.startsWith("/finance/")),
    ).toBe(true);
    expect(finance.navItems.some((item) => item.href === "/goals")).toBe(false);
    expect(finance.navItems.some((item) => item.href === "/ai")).toBe(false);
  });

  it("exposes all protected prefixes across registered modules", () => {
    const prefixes = getProtectedRoutePrefixes();
    expect(prefixes).toContain("/dashboard");
    expect(prefixes).toContain("/flashcards");
    expect(prefixes).toContain("/finance");
    expect(prefixes).toContain("/studies");
  });

  it("validates module IDs and falls back safely to Studies", () => {
    expect(isValidModuleId("studies")).toBe(true);
    expect(isValidModuleId("finance")).toBe(true);
    expect(isValidModuleId("unknown")).toBe(false);
    expect(isValidModuleId(null)).toBe(false);

    expect(getModuleById("unknown").id).toBe("studies");
  });

  it("supports registering a third module without rewriting resolution logic", () => {
    type ExtendedModuleId = "studies" | "finance" | "health";
    const extendedModules: readonly AppModuleDefinition<ExtendedModuleId>[] = [
      ...(APP_MODULES as readonly AppModuleDefinition<ExtendedModuleId>[]),
      {
        id: "health",
        title: "Health",
        shortDescription: "Workouts & sleep",
        icon: Wallet,
        defaultHref: "/health",
        matchPrefixes: ["/health"],
        navItems: [{ label: "Overview", href: "/health", icon: Wallet, exact: true }],
      },
    ];

    expect(resolveModuleFromPathname("/health/workouts", extendedModules).id).toBe(
      "health",
    );
    expect(resolveModuleFromPathname("/finance/cards", extendedModules).id).toBe(
      "finance",
    );
    expect(getProtectedRoutePrefixes(extendedModules)).toContain("/health");
  });
});
