# Knowledge Hub — Modular Life Management Architecture

Knowledge Hub operates as a typed container for independent life-management areas sharing a unified authentication, design system, and persistence foundation.

## 1. Initial Modules

| Module ID | Title | Entry Route | Scope |
|---|---|---|---|
| `studies` | Studies | `/dashboard` (also `/studies` redirect) | Dashboard, AI Assistant (`/ai`, `/ai/usage`, `/ai/settings`), Flashcards & FSRS, Tasks, Calendar, Notes, Monthly Study-Day Goals. |
| `finance` | Finance | `/finance` | Overview (`/finance`), Transactions/Accounts/Transfers (`/finance/transactions`), Recurring (`/finance/recurring`), Credit Cards (`/finance/cards`), Budget & Goals (`/finance/budget`), Categories (`/finance/categories`). |

## 2. Typed Module Registry (`src/lib/modules/registry.ts`)

Every area is registered declaratively inside `APP_MODULES` as an `AppModuleDefinition`:

- `id`: Stable module identifier (`"studies" | "finance"`).
- `title` & `shortDescription`: Display labels in the global area switcher (`ModuleSwitcher`).
- `icon`: Lucide icon component.
- `defaultHref`: Destination when switching into the module or resolving root `/`.
- `matchPrefixes`: Route prefixes owned by the module, used both by `resolveModuleFromPathname()` and `getProtectedRoutePrefixes()` in Next.js proxy middleware (`src/lib/supabase/middleware.ts`).
- `navItems`: Contextual sidebar items (`label`, `href`, `icon`, `exact`).

## 3. Contextual Shell & Navigation Isolation

- [`AppShell`](file:///home/antigravity/reuel02/knowledge-plataform/src/components/layout/AppShell.tsx) resolves the active module solely from the current `pathname`.
- [`ModuleSwitcher`](file:///home/antigravity/reuel02/knowledge-plataform/src/components/layout/ModuleSwitcher.tsx) sits at the top of the sidebar and mobile drawer, allowing instant switching between areas.
- **Zero cross-module leakage**: In `studies`, only study routes and metrics appear; in `finance`, only finance routes and metrics appear. Study Goals (`/goals`) and Calendar (`/calendar`) remain exclusively in `studies`.
- **AI isolation**: All Gemini AI routes (`/api/ai/*`, `/ai/*`) and study context builders stay exclusively inside `studies`. Finance does not send any data to Gemini or external AI providers.

## 4. Compatibility, Last Active Module & Direct URLs

- All existing Stage 1 & Stage 2 URLs (`/dashboard`, `/flashcards`, `/tasks`, `/calendar`, `/notes`, `/goals`, `/ai`) remain mounted directly with zero data or history loss.
- `/studies` redirects server-side to `/dashboard`.
- When switching modules or visiting a module URL directly, `kh_active_module` (cookie) and `profiles.last_active_module` (PostgreSQL column added in `0006_finance_schema.sql`) are updated non-blockingly via `PATCH /api/profile/module`.
- On root `/` access (`src/app/page.tsx`) or post-login auth redirect (`src/lib/supabase/middleware.ts`), the user opens their last active module (defaulting to `studies` for new users). Direct URL navigation (e.g. opening `/finance/cards` or `/flashcards/review`) always takes precedence and is never overridden by preference cookies.

## 5. Adding a Future Module

To add a third module (for example `health` or `projects`) without touching Studies or Finance business rules:

1. Extend `ModuleId` and append a new `AppModuleDefinition` entry to `APP_MODULES` in `src/lib/modules/registry.ts`.
   - `getProtectedRoutePrefixes()` and `resolveModuleFromPathname()` pick it up automatically.
   - `AppShell` and `ModuleSwitcher` render its contextual navigation automatically.
2. Add additive, prefixed SQL migrations (`supabase/migrations/0008_<module>_schema.sql` and RLS policies) referencing `public.profiles(id)`.
3. Implement domain types/logic/services under `src/features/<module>/` and routes under `src/app/(dashboard)/<module>/` (wrapping dynamic loaders in `<Suspense>` for Next.js 16 `cacheComponents` compatibility) plus `src/app/api/<module>/`.
4. Add unit tests for module resolution (`src/lib/modules/__tests__/registry.test.ts`) and domain rules.
