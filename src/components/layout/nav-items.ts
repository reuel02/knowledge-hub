import {
  getModuleById,
  type ModuleNavItem,
} from "@/lib/modules/registry";

export type NavItem = ModuleNavItem;

export const MAIN_NAV_ITEMS: readonly NavItem[] =
  getModuleById("studies").navItems;

