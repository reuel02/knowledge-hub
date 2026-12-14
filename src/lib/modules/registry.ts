import {
  BookOpen,
  CalendarDays,
  CheckSquare,
  CreditCard,
  FileText,
  Layers,
  LayoutDashboard,
  PieChart,
  Repeat,
  Receipt,
  Sparkles,
  Tags,
  Target,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export type ModuleId = "studies" | "finance";

export interface ModuleNavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  exact?: boolean;
}

export interface AppModuleDefinition<TId extends string = ModuleId> {
  id: TId;
  title: string;
  shortDescription: string;
  icon: LucideIcon;
  defaultHref: string;
  matchPrefixes: readonly string[];
  navItems: readonly ModuleNavItem[];
}

export const DEFAULT_MODULE_ID: ModuleId = "studies";
export const MODULE_COOKIE_NAME = "kh_active_module";

export const APP_MODULES: readonly AppModuleDefinition[] = [
  {
    id: "studies",
    title: "Studies",
    shortDescription: "Flashcards, notes, routines & AI tutor",
    icon: BookOpen,
    defaultHref: "/dashboard",
    matchPrefixes: [
      "/dashboard",
      "/ai",
      "/flashcards",
      "/tasks",
      "/calendar",
      "/notes",
      "/goals",
      "/studies",
    ],
    navItems: [
      { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
      { label: "AI Assistant", href: "/ai", icon: Sparkles },
      { label: "Flashcards", href: "/flashcards", icon: Layers },
      { label: "Tasks", href: "/tasks", icon: CheckSquare },
      { label: "Calendar", href: "/calendar", icon: CalendarDays },
      { label: "Notes", href: "/notes", icon: FileText },
      { label: "Goals", href: "/goals", icon: Target },
    ],
  },
  {
    id: "finance",
    title: "Finance",
    shortDescription: "Monthly cash flow, cards & budgets",
    icon: Wallet,
    defaultHref: "/finance",
    matchPrefixes: ["/finance"],
    navItems: [
      {
        label: "Overview",
        href: "/finance",
        icon: LayoutDashboard,
        exact: true,
      },
      {
        label: "Transactions",
        href: "/finance/transactions",
        icon: Receipt,
      },
      {
        label: "Recurring",
        href: "/finance/recurring",
        icon: Repeat,
      },
      {
        label: "Credit Cards",
        href: "/finance/cards",
        icon: CreditCard,
      },
      {
        label: "Budget & Goals",
        href: "/finance/budget",
        icon: PieChart,
      },
      {
        label: "Categories",
        href: "/finance/categories",
        icon: Tags,
      },
    ],
  },
] as const;

export function isValidModuleId(
  value: string | null | undefined,
  modules: readonly AppModuleDefinition<string>[] = APP_MODULES,
): value is ModuleId {
  if (!value) return false;
  return modules.some((mod) => mod.id === value);
}

export function getModuleById<TId extends string = ModuleId>(
  moduleId: string | null | undefined,
  modules: readonly AppModuleDefinition<TId>[] = APP_MODULES as readonly AppModuleDefinition<TId>[],
): AppModuleDefinition<TId> {
  const matched = modules.find((mod) => mod.id === moduleId);
  if (matched) return matched;

  const fallback = modules.find((mod) => mod.id === DEFAULT_MODULE_ID);
  return fallback ?? modules[0];
}

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function resolveModuleFromPathname<TId extends string = ModuleId>(
  pathname: string,
  modules: readonly AppModuleDefinition<TId>[] = APP_MODULES as readonly AppModuleDefinition<TId>[],
): AppModuleDefinition<TId> {
  let bestMatch: { mod: AppModuleDefinition<TId>; prefixLength: number } | null =
    null;

  for (const mod of modules) {
    for (const prefix of mod.matchPrefixes) {
      if (matchesPrefix(pathname, prefix)) {
        if (!bestMatch || prefix.length > bestMatch.prefixLength) {
          bestMatch = { mod, prefixLength: prefix.length };
        }
      }
    }
  }

  if (bestMatch) {
    return bestMatch.mod;
  }

  return getModuleById(DEFAULT_MODULE_ID, modules);
}

export function getProtectedRoutePrefixes(
  modules: readonly AppModuleDefinition<string>[] = APP_MODULES,
): string[] {
  const prefixes = new Set<string>();
  for (const mod of modules) {
    for (const prefix of mod.matchPrefixes) {
      prefixes.add(prefix);
    }
  }
  return Array.from(prefixes);
}
