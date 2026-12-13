# Knowledge Hub — Design System (`DESIGN.md`)

Mode: **Operate** (high-clarity, restrained dark monochrome tool UI).

## Color Palette

| Token | Value | Role |
| --- | --- | --- |
| `--bg-canvas` | `#090909` | Primary page canvas |
| `--bg-rail` | `#0E0E0E` | Navigation sidebar & mobile top bar |
| `--bg-surface` | `#121212` | Elevated panel & form control surface |
| `--bg-surface-hover` | `#181818` | Interactive hover & active row fill |
| `--border-hairline` | `#242424` | Standard 1px structural divider & border |
| `--border-strong` | `#363636` | Hover border & control edge |
| `--text-primary` | `#F5F5F5` | Primary ink (WCAG AAA on canvas/surface) |
| `--text-secondary` | `#A1A1AA` | Secondary prose & descriptions (>= 7:1 contrast) |
| `--text-muted` | `#8A8A93` | Metadata, timestamps, axis labels (>= 5:1 contrast) |
| `--text-disabled` | `#525252` | Disabled control ink only |
| `--accent-primary` | `#FFFFFF` | Primary interactive button background (`#090909` ink) |
| `--status-success` | `#22C55E` | Completed tasks, active streak, healthy progress |
| `--status-warning` | `#F59E0B` | Pending items, 50-90% budget warning |
| `--status-danger` | `#EF4444` | Destructive actions, errors, budget exhausted |
| `--status-info` | `#3B82F6` | New cards, in-progress states |

## Typography

- **Sans**: `IBM Plex Sans` (`400`, `500`, `600`)
- **Mono**: `IBM Plex Mono` (`400`, `500`, `600`), with `tabular-nums` for all counters, metrics, dates, and financial figures.
- **Type Scale**:
  - `h1` Page Title: `1.75rem` (`28px`), weight `600`, tracking `-0.025em`, `text-wrap: balance`
  - `h2` Section Title: `1.125rem` (`18px`), weight `600`, tracking `-0.015em`
  - `h3` Group Title: `0.9375rem` (`15px`), weight `600`
  - `body`: `0.9375rem` (`15px`) prose / `0.875rem` (`14px`) UI body, line-height `1.55`–`1.65`, `text-wrap: pretty`
  - `label` / `meta`: `0.75rem` (`12px`) minimum functional UI floor (never below `11px`).

## Spacing & Surface Rules

- **Rhythm**: Tight inner groups (`gap-2` / `8px`, `gap-3` / `12px`), clear section separation (`space-y-8` / `32px`), generous page padding (`px-5 py-6 sm:px-8 sm:py-8`).
- **Radius**: `6px` (`rounded-md`) for buttons, inputs, badges; `8px` (`rounded-lg`) for primary panels and dialogs.
- **Flat Hierarchy**: Never nest rounded cards inside rounded cards. Use `1px solid #242424` hairline dividers (`divide-y`, `divide-x`) and typography/whitespace to group sub-metrics and rows inside a single surface.
- **No AI Slop Chrome**: No purple/cyan gradients, no glowing shadows, no decorative pulsing dots, no eyebrows/kickers above headings, no glassmorphism.
