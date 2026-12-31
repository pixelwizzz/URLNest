# URLNest Design System (`DESIGN.md`)

**Direction:** **Midnight Transit** — inspired by metropolitan rail maps fired in midnight-blue enamel and porcelain station signage (`wayfinding-cartography-signage-midnight-transit-diagram`, `seed:16dfc7f50d330036`).  
**Modes:** `Operate` (`/`, `/app/*`, `/login`, `/setup`) and `Read` (`/docs`, `/docs/*`).  
**Binding Rule:** Every color, font, spacing step, radius, and motion duration across Phase 4 (Impeccable) and Phase 5 (GSAP docs diagrams) MUST come from these tokens. Do not invent off-token colors, fonts, or decorative animations.

---

## 1. Color Tokens

All foreground/background text pairings meet **WCAG AA (>= 4.5:1 normal text, >= 3:1 large text & UI borders)**. Color is never the sole carrier of status—pair with icon/shape and explicit text labels.

### Light Theme — Porcelain Canvas & Midnight Enamel Rail (`[data-theme="light"]`)

| Token | Value | Contrast / Role |
|---|---|---|
| `--bg` | `#F4F7FB` | Porcelain page ground |
| `--bg-elevated` | `#F9FBFD` | Subtle raised band |
| `--surface` | `#FFFFFF` | Primary panels, ledger tables, forms |
| `--surface-subtle` | `#EBF0F7` | Table header rows, inactive segment track |
| `--surface-hover` | `#E1E9F4` | Hover row / interactive fill |
| `--surface-sunken` | `#DCE5F0` | Skeleton base, recessed wells |
| `--rail-bg` | `#0F1E36` | Midnight Enamel left navigation rail (desktop & mobile drawer) |
| `--rail-surface` | `#162A4A` | Rail hover / engine footer well |
| `--rail-border` | `#223A61` | Hairline divider inside rail |
| `--rail-text` | `#F2F6FC` | Rail primary ink (`14.8:1` on `--rail-bg`) |
| `--rail-muted` | `#A4B8D4` | Rail secondary ink (`7.3:1` on `--rail-bg`) |
| `--rail-active-bg` | `#1B49C8` | Active nav item fill (`#FFFFFF` ink = `7.6:1`) |
| `--text` | `#0F1E36` | Primary text (`16.5:1` on `--surface`, `15.6:1` on `--bg`) |
| `--text-secondary` | `#2B3F5C` | Secondary labels (`9.8:1` on `--surface`) |
| `--text-muted` | `#465B78` | Muted metadata, captions, placeholders (`6.3:1` on `--bg`, `6.8:1` on `--surface`) |
| `--border` | `#D3DFEE` | 1px structural hairlines |
| `--border-strong` | `#96ABC7` | Focusable input borders, table rules |
| `--accent` | `#1B49C8` | Signal Cobalt — primary actions, links, active selections (`7.6:1` on `--surface`, `7.1:1` on `--bg`) |
| `--accent-hover` | `#153BA3` | Primary button & link hover |
| `--accent-soft` | `#E8EEFB` | Tinted selection / preview banner (`--accent` text = `6.3:1`) |
| `--accent-ink` | `#FFFFFF` | Text on `--accent` fill (`7.6:1`) |
| `--success` | `#0A6C4F` | Emerald Line — active 302, Redis hit, healthy probe (`7.1:1` on `--surface`) |
| `--success-soft` | `#E6F6F0` | Emerald soft tint (`--success` = `6.2:1`) |
| `--warning` | `#9A4D06` | Amber Line — cache miss, expiring soon, degraded (`5.9:1` on `--surface`) |
| `--warning-soft` | `#FFF3E6` | Amber soft tint (`--warning` = `5.2:1`) |
| `--danger` | `#B91C1C` | Scarlet Line — 410 Gone, error, destructive (`6.1:1` on `--surface`) |
| `--danger-soft` | `#FEECEC` | Scarlet soft tint (`--danger` = `5.4:1`) |
| `--shadow-float` | `0 20px 44px -12px rgb(15 30 54 / 0.24), 0 2px 8px rgb(15 30 54 / 0.08)` | Floating dialogs/drawers only |
| `--backdrop` | `rgb(9 19 36 / 0.56)` | Modal/drawer scrim |

### Dark Theme — Midnight Enamel Workspace (`[data-theme="dark"]`)

| Token | Value | Contrast / Role |
|---|---|---|
| `--bg` | `#0B1526` | Deep Midnight Enamel page ground |
| `--bg-elevated` | `#0F1D33` | Subtle raised band |
| `--surface` | `#102038` | Primary panels, ledger tables, forms |
| `--surface-subtle` | `#162A47` | Table header rows, segment track |
| `--surface-hover` | `#1D3558` | Hover row / interactive fill |
| `--surface-sunken` | `#08101D` | Skeleton base, recessed wells |
| `--rail-bg` | `#081120` | Darker enamel anchor rail |
| `--rail-surface` | `#11213B` | Rail hover / footer well |
| `--rail-border` | `#1D3254` | Rail hairline divider |
| `--rail-text` | `#EDF2FA` | Rail primary ink |
| `--rail-muted` | `#95ABC7` | Rail secondary ink (`6.8:1`) |
| `--rail-active-bg` | `#2558E6` | Active nav fill (`#FFFFFF` ink = `5.8:1`) |
| `--text` | `#EDF2FA` | Primary text (`14.7:1` on `--surface`, `16.2:1` on `--bg`) |
| `--text-secondary` | `#C4D2E6` | Secondary labels (`10.4:1` on `--surface`) |
| `--text-muted` | `#95ABC7` | Muted metadata, captions, placeholders (`6.4:1` on `--surface`) |
| `--border` | `rgb(237 242 250 / 0.14)` | 1px structural hairlines |
| `--border-strong` | `rgb(237 242 250 / 0.32)` | Input borders, rules |
| `--accent` | `#7AA2FF` | High-contrast Cobalt text/links/focus (`6.9:1` on `--surface`, `5.8:1` on `--accent-soft`) |
| `--accent-fill` | `#2558E6` | Solid Cobalt button background (`#FFFFFF` `--accent-ink` = `5.8:1`) |
| `--accent-hover` | `#3B6CF0` | Primary button hover (`#FFFFFF` = `4.7:1`) |
| `--accent-soft` | `rgb(37 88 230 / 0.20)` | Tinted selection / preview banner |
| `--accent-ink` | `#FFFFFF` | Text on `--accent-fill` |
| `--success` | `#34D399` | Emerald Line (`9.6:1` on `--surface`) |
| `--success-soft` | `rgb(16 185 129 / 0.16)` | Emerald soft tint |
| `--warning` | `#FBBF24` | Amber Line (`10.9:1` on `--surface`) |
| `--warning-soft` | `rgb(245 158 11 / 0.17)` | Amber soft tint |
| `--danger` | `#FCA5A5` | Scarlet Line (`9.1:1` on `--surface`) |
| `--danger-soft` | `rgb(239 68 68 / 0.18)` | Scarlet soft tint |
| `--shadow-float` | `0 24px 52px -12px rgb(0 0 0 / 0.72), 0 4px 12px rgb(0 0 0 / 0.45)` | Floating dialogs/drawers only |
| `--backdrop` | `rgb(4 9 18 / 0.74)` | Modal/drawer scrim |

### Diagram Semantic Tokens (`--dd-*`, used in `RouteTrace` and `/docs` SVG schematics)

| Token | Light | Dark |
|---|---|---|
| `--dd-paper` | `#FFFFFF` | `#0E1B30` |
| `--dd-paper-2` | `#EBF0F7` | `#162946` |
| `--dd-ink` | `#0F1E36` | `#EDF2FA` |
| `--dd-muted` | `#465B78` | `#95ABC7` |
| `--dd-rule` | `#CBD7E8` | `rgb(237 242 250 / 0.20)` |
| `--dd-rule-solid` | `#96ABC7` | `#3D5578` |
| `--dd-accent` | `var(--accent)` | `var(--accent)` |
| `--dd-accent-tint` | `var(--accent-soft)` | `var(--accent-soft)` |
| `--dd-success` | `var(--success)` | `var(--success)` |
| `--dd-success-tint` | `var(--success-soft)` | `var(--success-soft)` |
| `--dd-warning` | `var(--warning)` | `var(--warning)` |
| `--dd-warning-tint` | `var(--warning-soft)` | `var(--warning-soft)` |
| `--dd-danger` | `var(--danger)` | `var(--danger)` |
| `--dd-danger-tint` | `var(--danger-soft)` | `var(--danger-soft)` |

---

## 2. Typography

- **Interface & Reading Family (`--font-sans`):** `"Golos Text", system-ui, -apple-system, BlinkMacSystemFont, sans-serif` (self-hosted WOFF2 weights `400, 500, 600, 700` via `impeccable font-fetch` in `frontend/src/styles/fonts/`).
- **Monospace Family (`--font-mono`):** `"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace` (self-hosted via `@fontsource/jetbrains-mono`; used strictly for short codes, destination URLs, Redis keys, HTTP status codes, latencies, and code snippets).
- **Fixed Type Scale (never sub-12px anywhere in UI or tables):**
  - `--text-xs`: `0.75rem` (`12px`) — table headers, metadata, timestamps, badge labels, diagram captions
  - `--text-sm`: `0.8125rem` (`13px`) — dense table cells, filter controls, secondary copy
  - `--text-base`: `0.875rem` (`14px`) — standard app UI body, form inputs, buttons
  - `--text-prose`: `1rem` (`16px`) — `/docs` article body (`line-height: 1.65`, `max-width: 62ch`)
  - `--text-lg`: `1.125rem` (`18px`) — section titles (`h2` in panels)
  - `--text-xl`: `1.375rem` (`22px`) — KPI numerals, docs subheadings
  - `--text-2xl`: `1.75rem` (`28px`) — page headings (`h1`)
  - `--text-3xl`: `2rem` (`32px`) — auth showcase heading (desktop)
- **Numerals:** `font-variant-numeric: tabular-nums` on all KPI counters, table metrics, dates, latencies, and diagram steps.

---

## 3. Spacing, Layout & Radii

- **Spacing Scale (4px base grid):**
  - `--sp-1`: `4px` | `--sp-2`: `8px` | `--sp-3`: `12px` | `--sp-4`: `16px` | `--sp-5`: `20px` | `--sp-6`: `24px` | `--sp-8`: `32px` | `--sp-10`: `40px`
- **Shell Geometry:**
  - Desktop (`> 900px`): `224px` fixed-width Midnight Enamel left rail + fluid workspace (`max-width: 1360px` inner canvas), `56px` top utility bar.
  - Mobile (`<= 900px`): Top bar (`56px`) + slide-over navigation drawer, zero horizontal scroll at `390px`, minimum `44px × 44px` touch targets on all interactive controls.
- **Border Radius:**
  - `--r-sm`: `4px` — badges, segmented tabs, inline chips, code blocks
  - `--r-md`: `5px` — inputs, selects, buttons
  - `--r-lg`: `6px` — panels, drawers, command dialog
  - `--r-none`: `0px` — table rows
  - `--r-full`: `999px` — transit interchange status nodes only (never pill buttons by default)
- **Borders & Elevation:**
  - Static surfaces use `1px solid var(--border)` with zero drop shadow and **no nested cards inside cards**.
  - Active navigation/tabs use fill/border contrast or leading icon—never a one-sided `3px` left border stripe.

---

## 4. Motion Durations & Rules

- **UI State Transitions (`Operate`):**
  - `--motion-fast`: `150ms cubic-bezier(0.22, 1, 0.36, 1)` (hover background, border color, focus ring instant)
  - `--motion-panel`: `200ms cubic-bezier(0.22, 1, 0.36, 1)` (drawer slide, modal reveal)
  - **No** scroll-triggered fade-ins on dashboard or `/docs`, **no** `transition: all`, and **no** decorative looping animations.
- **Docs Interactive Diagrams (Phase 5 GSAP only):**
  - `--motion-diagram-step`: `0.65s` (`power2.out` packet travel & node highlight)
  - `--motion-diagram-pulse`: `0.35s` (`power1.out` state transition)
  - Controlled strictly by reader actions (`Play`, `Pause`, `Prev`, `Next`, `Replay`, clickable node/step); `gsap.matchMedia()` renders static final step states instantly when `prefers-reduced-motion: reduce` is active.
- **Reduced Motion (Global):** Never use `* { transition-duration: 0.01ms !important }`; disable skeleton shimmer and transform offsets selectively while preserving clear state transitions.
