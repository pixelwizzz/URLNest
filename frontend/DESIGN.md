# URLNest Design System (`DESIGN.md`)

**Direction:** **Mineral Pine & True Graphite** — grounded in Taste Skill's `calm-colour` + OKLCH `palette.mjs` system (`#0E5A52` / `#266C63` mineral pine on true-neutral `#FAFAFA` / `#111213` surfaces) paired with URLNest's slim left-rail shell, action-and-ledger-first hierarchy, and transit-corridor `RouteTrace`.  
**Modes:** `Operate` (`/`, `/app/*`, `/login`, `/setup`) and `Read` (`/docs`, `/docs/*`).  
**Binding Rule:** Every color, font, spacing step, radius, and motion duration across Phase 4 (Impeccable) and Phase 5 (GSAP docs diagrams) MUST come from these tokens. Do not invent off-token colors, fonts, or decorative animations.

---

## 1. Color Tokens

92% true neutral (`chroma < 0.015`, zero blue/navy/purple/cream ground tints), with **Mineral Pine** reserved strictly for primary actions, active navigation, chart data, and keyboard focus. All text pairings pass **WCAG AA (>= 4.5:1; muted >= 7:1 on primary grounds)**.

### Light Theme — True Alabaster & Charcoal Rail (`[data-theme="light"]`)

| Token              | Value                                                                    | Contrast / Role                                                               |
| ------------------ | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| `--bg`             | `#FAFAFA`                                                                | True-neutral alabaster page ground                                            |
| `--bg-elevated`    | `#F3F4F4`                                                                | Subtle raised band, preview strip                                             |
| `--surface`        | `#FFFFFF`                                                                | Primary panels, ledger tables, forms                                          |
| `--surface-subtle` | `#EFEFEF`                                                                | Table header rows, inactive segment track                                     |
| `--surface-hover`  | `#E8EAEA`                                                                | Hover row / interactive fill                                                  |
| `--surface-sunken` | `#E3E5E5`                                                                | Skeleton base, recessed wells                                                 |
| `--rail-bg`        | `#161819`                                                                | True-graphite left navigation rail                                            |
| `--rail-surface`   | `#212426`                                                                | Rail hover / engine footer well                                               |
| `--rail-border`    | `#2C3033`                                                                | Hairline divider inside rail                                                  |
| `--rail-text`      | `#F4F5F5`                                                                | Rail primary ink (`16.3:1` on `--rail-bg`)                                    |
| `--rail-muted`     | `#A4A8AC`                                                                | Rail secondary ink (`7.3:1` on `--rail-bg`)                                   |
| `--rail-active-bg` | `#0E5A52`                                                                | Active nav item fill (`#FFFFFF` ink = `8.07:1`)                               |
| `--text`           | `#161819`                                                                | Primary text (`16.7:1` on `--surface`, `16.0:1` on `--bg`)                    |
| `--text-secondary` | `#35393C`                                                                | Secondary labels, breakdown bars (`10.9:1` on `--surface`)                    |
| `--text-muted`     | `#4F5357`                                                                | Muted metadata, captions, placeholders (`7.5:1` on `--bg`)                    |
| `--border`         | `#DFDFE2`                                                                | 1px structural hairlines                                                      |
| `--border-strong`  | `#B8BCC0`                                                                | Input borders, table rules                                                    |
| `--accent`         | `#0E5A52`                                                                | Mineral Pine — primary focus, links, active markers (`8.07:1` on `--surface`) |
| `--accent-fill`    | `#0E5A52`                                                                | Solid primary button fill (`#FFFFFF` `--accent-ink` = `8.07:1`)               |
| `--accent-hover`   | `#0A4640`                                                                | Primary button hover (`#FFFFFF` = `10.4:1`)                                   |
| `--accent-soft`    | `#E3ECEA`                                                                | Subtle pine wash (`--accent` text = `6.9:1`)                                  |
| `--accent-ink`     | `#FFFFFF`                                                                | Text on `--accent-fill`                                                       |
| `--success`        | `#1A6B3C`                                                                | Active 302, Redis hit, healthy probe (`6.6:1` on `--surface`)                 |
| `--success-soft`   | `#E7F4EC`                                                                | Emerald soft tint                                                             |
| `--warning`        | `#8F5204`                                                                | Cache miss, expiring soon, degraded (`6.2:1` on `--surface`)                  |
| `--warning-soft`   | `#FBF2E4`                                                                | Amber soft tint                                                               |
| `--danger`         | `#A82424`                                                                | 410 Gone, error, destructive (`6.5:1` on `--surface`)                         |
| `--danger-soft`    | `#FCEBEB`                                                                | Scarlet soft tint                                                             |
| `--shadow-float`   | `0 20px 44px -12px rgb(17 18 19 / 0.22), 0 2px 8px rgb(17 18 19 / 0.08)` | Floating dialogs/drawers only                                                 |
| `--backdrop`       | `rgb(17 18 19 / 0.56)`                                                   | Modal/drawer scrim                                                            |

### Dark Theme — True Carbon Graphite (`[data-theme="dark"]`)

| Token              | Value                                                               | Contrast / Role                                                       |
| ------------------ | ------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `--bg`             | `#111213`                                                           | True carbon near-black ground (zero navy/blue tint)                   |
| `--bg-elevated`    | `#161819`                                                           | Subtle raised band, preview strip                                     |
| `--surface`        | `#1B1D1F`                                                           | Primary panels, ledger tables, forms (`1.3:1+` step off `--bg`)       |
| `--surface-subtle` | `#232628`                                                           | Table header rows, segment track                                      |
| `--surface-hover`  | `#2A2E31`                                                           | Hover row / interactive fill                                          |
| `--surface-sunken` | `#0C0D0E`                                                           | Skeleton base, recessed wells                                         |
| `--rail-bg`        | `#0B0C0D`                                                           | Deeper carbon anchor rail                                             |
| `--rail-surface`   | `#181A1C`                                                           | Rail hover / footer well                                              |
| `--rail-border`    | `#26292C`                                                           | Rail hairline divider                                                 |
| `--rail-text`      | `#F0F1F2`                                                           | Rail primary ink                                                      |
| `--rail-muted`     | `#9DA2A6`                                                           | Rail secondary ink (`7.8:1`)                                          |
| `--rail-active-bg` | `#266C63`                                                           | Active nav fill (`#FFFFFF` ink = `6.16:1`)                            |
| `--text`           | `#F0F1F2`                                                           | Primary text (`16.7:1` on `--bg`, `15.1:1` on `--surface`)            |
| `--text-secondary` | `#C6C9CC`                                                           | Secondary labels, breakdown bars (`10.8:1` on `--surface`)            |
| `--text-muted`     | `#9DA2A6`                                                           | Muted metadata, captions, placeholders (`7.1:1` on `--surface`)       |
| `--border`         | `#2B2E32`                                                           | 1px structural hairlines                                              |
| `--border-strong`  | `#42474C`                                                           | Input borders, rules                                                  |
| `--accent`         | `#4EC2B4`                                                           | Calm Mineral Sage text/links/focus (`8.0:1` on `--surface`, non-neon) |
| `--accent-fill`    | `#266C63`                                                           | Solid Mineral Pine button fill (`#FFFFFF` `--accent-ink` = `6.16:1`)  |
| `--accent-hover`   | `#2D7D73`                                                           | Primary button hover (`#FFFFFF` = `4.95:1`)                           |
| `--accent-soft`    | `#192927`                                                           | Subtle pine tint (`--accent` text = `6.5:1`)                          |
| `--accent-ink`     | `#FFFFFF`                                                           | Text on `--accent-fill`                                               |
| `--success`        | `#56C27D`                                                           | Active 302, healthy (`8.3:1` on `--surface`)                          |
| `--success-soft`   | `#15281D`                                                           | Green dark tint                                                       |
| `--warning`        | `#E0A545`                                                           | Cache miss, expiring (`8.1:1` on `--surface`)                         |
| `--warning-soft`   | `#2B2112`                                                           | Amber dark tint                                                       |
| `--danger`         | `#E87B7B`                                                           | 410 Gone, error (`6.6:1` on `--surface`)                              |
| `--danger-soft`    | `#2E1718`                                                           | Red dark tint                                                         |
| `--shadow-float`   | `0 24px 52px -12px rgb(0 0 0 / 0.72), 0 4px 12px rgb(0 0 0 / 0.45)` | Floating dialogs/drawers only                                         |
| `--backdrop`       | `rgb(5 6 7 / 0.74)`                                                 | Modal/drawer scrim                                                    |

### Diagram Semantic Tokens (`--dd-*`, used in `RouteTrace` and `/docs` SVG schematics)

| Token               | Light                 | Dark                  |
| ------------------- | --------------------- | --------------------- |
| `--dd-paper`        | `#FFFFFF`             | `#16181A`             |
| `--dd-paper-2`      | `#EFEFEF`             | `#202326`             |
| `--dd-ink`          | `#161819`             | `#F0F1F2`             |
| `--dd-muted`        | `#4F5357`             | `#9DA2A6`             |
| `--dd-rule`         | `#D2D5D8`             | `#2E3237`             |
| `--dd-rule-solid`   | `#9AA0A6`             | `#4C5258`             |
| `--dd-accent`       | `var(--accent)`       | `var(--accent)`       |
| `--dd-accent-tint`  | `var(--accent-soft)`  | `var(--accent-soft)`  |
| `--dd-success`      | `var(--success)`      | `var(--success)`      |
| `--dd-success-tint` | `var(--success-soft)` | `var(--success-soft)` |
| `--dd-warning`      | `var(--warning)`      | `var(--warning)`      |
| `--dd-warning-tint` | `var(--warning-soft)` | `var(--warning-soft)` |
| `--dd-danger`       | `var(--danger)`       | `var(--danger)`       |
| `--dd-danger-tint`  | `var(--danger-soft)`  | `var(--danger-soft)`  |

---

## 2. Typography

- **Display & Section Heading Family (`--font-display`):** `"Bricolage Grotesque", "Manrope", system-ui, sans-serif` (self-hosted WOFF2 weights `600–700`; used on `h1`, `h2`, and wordmark).
- **Interface & Reading Family (`--font-sans`):** `"Manrope", system-ui, -apple-system, BlinkMacSystemFont, sans-serif` (self-hosted WOFF2 weights `400–700` in `frontend/src/styles/fonts/`).
- **Monospace Family (`--font-mono`):** `"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace` (self-hosted via `@fontsource/jetbrains-mono`; strictly for short codes, destination URLs, Redis keys, and code snippets—never decorative UI labels).
- **Fixed Type Scale (never sub-12px anywhere in UI or tables; root `html` stays `16px`):**
  - `--text-xs`: `0.75rem` (`12px`)
  - `--text-sm`: `0.8125rem` (`13px`)
  - `--text-base`: `0.875rem` (`14px`)
  - `--text-prose`: `1rem` (`16px`) — `/docs` article body (`line-height: 1.65`, `max-width: 62ch`)
  - `--text-lg`: `1.125rem` (`18px`)
  - `--text-xl`: `1.375rem` (`22px`)
  - `--text-2xl`: `1.75rem` (`28px`)
  - `--text-3xl`: `2rem` (`32px`)
- **Numerals:** `font-variant-numeric: tabular-nums` across all KPIs, tables, dates, latencies, and diagram steps.

---

## 3. Spacing, Layout & Radii

- **Spacing Scale (4px base grid):** `4px`, `8px`, `12px`, `16px`, `20px`, `24px`, `32px`, `40px`.
- **Shell Geometry:** `224px` dark graphite left rail + fluid workspace (`max-width: 1360px`), `56px` single-row utility bar; drawer + `44px` minimum touch targets at `<= 900px`; zero horizontal scroll at `390px`.
- **Border Radius (Smooth Circular Corners):** `8px` (`--r-xs`) small tags/tracks, `10px` (`--r-sm`) segmented controls & copy chips, `12px` (`--r-md`) inputs/buttons/rail items, `16px` (`--r-lg`) panels/drawers/dialogs, `0px` table rows, `999px` (`--r-pill`) status badges, mode pills, and transit interchange nodes.
- **Borders & Elevation:** Soft `1px solid var(--border)` on static surfaces (`--shadow-card` subtle depth on light surface), zero nested cards, zero `3px` side-tab stripes.

---

## 4. Motion Durations & Rules

- **UI State Transitions (`Operate`):** `150ms cubic-bezier(0.22, 1, 0.36, 1)` (`--motion-fast`), `200ms cubic-bezier(0.22, 1, 0.36, 1)` (`--motion-panel`). Zero scroll-triggered entrances or decorative loops.
- **Docs Interactive Diagrams (Phase 5 GSAP only):** `0.65s` (`power2.out`) step transitions, `0.35s` (`power1.out`) state transitions, `gsap.matchMedia()` static fallback for `prefers-reduced-motion: reduce`.
