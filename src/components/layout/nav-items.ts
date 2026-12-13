import {
  LayoutDashboard,
  Layers,
  CheckSquare,
  CalendarDays,
  FileText,
  Target,
  Sparkles,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
}

export const MAIN_NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "AI Assistant", href: "/ai", icon: Sparkles },
  { label: "Flashcards", href: "/flashcards", icon: Layers },
  { label: "Tasks", href: "/tasks", icon: CheckSquare },
  { label: "Calendar", href: "/calendar", icon: CalendarDays },
  { label: "Notes", href: "/notes", icon: FileText },
  { label: "Goals", href: "/goals", icon: Target },
];
