# URLNest UI Redesign Plan

## Overview

Replace URLNest's generic, AI-looking UI across all application (`app`) and documentation (`docs`) routes while preserving all existing behavior, routes, API contracts, form field names, and data flows. Per user decision in Phase 0, URLNest keeps `/` as the operational dashboard (no separate marketing landing page), so **Impeccable** owns all `app` and `docs` UI direction and **GSAP skills** own the interactive documentation diagrams.

## Project Type & Scope

- **Project Type:** WEB (`frontend/` React 19 + Vite + TypeScript + TanStack Query + React Router + GSAP)
- **Branch:** `ui-redesign` (one commit per phase)
- **Routes in Scope:**
  - `app`: `/`, `/app`, `/app/links`, `/app/links/:id`, `/app/settings`, `/login`, `/setup`
  - `docs`: `/docs`, `/docs/:sectionId` (`getting-started`, `using-urlnest`, `redirect-flow`, `analytics-pipeline`, `system-architecture`, `data-model-security`)
- **Explicit Exclusions:**
  - No backend API, database, worker, route path, or form field-name changes (`backend/`, `shared/` untouched).
  - AG Kit design skills (`frontend-design`, `design-spec`) are OFF; AG Kit does not choose colors, fonts, layout, or animation style.
  - Taste Skill's finish gate remains disarmed; Impeccable's `.agents/hooks.json` remains active.

## Precedence & Ownership

1. Explicit user instructions and `UI_REDESIGN.md` phase gates (`STOP` after each phase)
2. Accessibility and working behavior (WCAG AA contrast, keyboard operability, 44px touch targets, no horizontal scroll at 390px, `prefers-reduced-motion`)
3. `PRODUCT.md` (captured in Phase 2 via Impeccable)
4. `DESIGN.md` (authored in Phase 3 after direction approval)
5. Phase owners: AG Kit (planning/order/verification) | Impeccable (context, critique, audit, `DESIGN.md`, `app`/`docs` UI) | GSAP skills (interactive `docs` diagrams only)

## Affected Files (Reference Map)

- `frontend/index.html`, `frontend/src/main.tsx`, `frontend/src/App.tsx`
- `frontend/src/styles/tokens.css`, `frontend/src/styles/app.css`, `frontend/src/styles/public-sans.css`
- `frontend/src/components/` (`AppShell.tsx`, `BreakdownPanel.tsx`, `CommandMenu.tsx`, `CopyButton.tsx`, `CreateLinkDrawer.tsx`, `RouteTrace.tsx`, `StatusBadge.tsx`, `TimeseriesChart.tsx`)
- `frontend/src/pages/` (`OverviewPage.tsx`, `LinksPage.tsx`, `LinkDetailPage.tsx`, `SettingsPage.tsx`, `LoginPage.tsx`, `SetupPage.tsx`, `DocsPage.tsx`)
- `frontend/src/docs-portal/` (`DiagramPlayer.tsx`, `docs-data.ts`, `diagrams/Schematics.tsx`)
- `frontend/src/__tests__/app.test.ts`

---

## Task Breakdown

### Phase 1: Plan (Current — AG Kit)

- **Task 1.1:** Create branch `ui-redesign` and author `ui-redesign-plan.md` without choosing colors, fonts, layout, or animation style.
  - **Agent / Skill:** `project-planner` (`plan-writing`, `architecture`)
  - **INPUT → OUTPUT → VERIFY:** `UI_REDESIGN.md` + Phase 0 inventory → `ui-redesign-plan.md` committed on `ui-redesign` → Verify `git branch` is `ui-redesign` and zero app code files modified.
- **GATE:** **STOP** for user approval.

### Phase 2: Context & Diagnosis (Impeccable — No Redesign Edits)

- **Task 2.1:** Capture `PRODUCT.md` via Impeccable `init` using `context/project-overview.md` and `context/ui-context.md` as product truth (do NOT run `document` yet).
  - **Agent / Skill:** `impeccable` (`reference/init.md`)
  - **INPUT → OUTPUT → VERIFY:** Existing project docs & routes → `PRODUCT.md` created → Verify `PRODUCT.md` exists on disk.
- **Task 2.2:** Run Impeccable `critique`, `audit`, and `detect` across `frontend/src/` and every running route at 1440px and 390px, capturing "before" screenshots.
  - **Agent / Skill:** `impeccable` (`reference/critique.md`, `reference/audit.md`, `.agent/skills/impeccable/scripts/impeccable.cmd`)
  - **INPUT → OUTPUT → VERIFY:** Running Vite/backend dev preview + `frontend/src/` → Desktop (1440px) & mobile (390px) "before" screenshots + single P0–P3 issue list grouped by route → Verify detector output pasted and all routes covered.
- **GATE:** Commit Phase 2 artifacts and **STOP** for user approval.

### Phase 3: Choose a Direction (Impeccable)

- **Task 3.1:** Run Impeccable `shape` for the `app` shell/dashboard and `docs` section, proposing two distinct directions (palette, type pairing, layout idea, product/user fit) without Taste Skill (0 marketing routes).
  - **Agent / Skill:** `impeccable` (`reference/shape.md`, `reference/new-work.md`)
  - **INPUT → OUTPUT → VERIFY:** Phase 2 P0–P3 diagnosis + `PRODUCT.md` → Two complete direction proposals presented (and sample preview on one app route + one docs page if approved/requested per gate) → Verify user selects a direction.
- **Task 3.2 (after user direction approval):** Author shared design tokens (color, type, spacing, radius, motion durations) into `DESIGN.md`.
  - **Agent / Skill:** `impeccable`
  - **INPUT → OUTPUT → VERIFY:** Approved direction → `DESIGN.md` written and Phase 3 committed → Verify tokens are complete for light/dark themes and WCAG AA targets.
- **GATE:** **STOP** for user approval before Phase 4.

### Phase 4: Rebuild, One Route at a Time (Impeccable)

Run only the Impeccable commands called for by the Phase 2 diagnosis, in strict order (`distill` → `layout` → `typeset` → `colorize` → `clarify` → `bolder` OR `quieter`; never `animate`/`overdrive` on `docs`), using `DESIGN.md` tokens only and preserving all API calls, form field names, and routes:

- **Task 4.1 (First Route — Pilot):** Rebuild shared `AppShell` + `/` (`/app`) `OverviewPage` (light & dark themes, preview & live states).
  - **INPUT → OUTPUT → VERIFY:** `DESIGN.md` + Phase 2 diagnosis → Updated shell & overview components → Verify `pnpm --filter @urlnest/frontend typecheck` + `test` pass and 1440px/390px screenshots checked.
  - **GATE:** **STOP** after the first route for user review before continuing remaining routes.
- **Task 4.2:** Rebuild `/app/links` (`LinksPage`) and `/app/links/:id` (`LinkDetailPage`).
  - **INPUT → OUTPUT → VERIFY:** `DESIGN.md` + diagnosis → Updated links & detail views → Verify search, filters, sorting, copy, edit/delete bindings unchanged and responsive at 390px.
- **Task 4.3:** Rebuild `/app/settings` (`SettingsPage`), `/login` (`LoginPage`), and `/setup` (`SetupPage`).
  - **INPUT → OUTPUT → VERIFY:** `DESIGN.md` + diagnosis → Updated settings & auth forms → Verify form field names, validation, CSRF/auth handlers intact.
- **Task 4.4:** Rebuild `/docs` & `/docs/:sectionId` (`DocsPage` prose, navigation, search, spec tables, ADR index — excluding diagram motion/timelines).
  - **INPUT → OUTPUT → VERIFY:** `DESIGN.md` + diagnosis → Updated docs reading experience → Verify build-time search, section switching, code copy, and 390px layout.
- **GATE:** Commit Phase 4 and **STOP** for user approval.

### Phase 5: Interactive Docs Diagrams (GSAP Skills)

- **Task 5.1:** Read `gsap-core`, `gsap-timeline`, `gsap-plugins`, `gsap-performance`, `gsap-react` (and `gsap-scrolltrigger` only if needed). List each proposed diagram (`redirect`, `pipeline`, `architecture`, `invalidation`) with the exact question it answers for the reader.
  - **GATE:** **STOP** for user approval of the proposed diagram list.
- **Task 5.2:** Update `DiagramPlayer.tsx`, `diagrams/Schematics.tsx`, and `docs-data.ts` so every diagram works as a clear still image before animation, uses `DESIGN.md` tokens, provides keyboard-accessible prev/next/replay/clickable-node controls with step text, uses `gsap.matchMedia()` for `prefers-reduced-motion`, cleans up via `useGSAP`, animates only `transform`/`opacity`, and avoids CSS transition conflicts.
  - **INPUT → OUTPUT → VERIFY:** Approved diagram list + `DESIGN.md` → Updated GSAP schematics → Verify interactive playback, keyboard navigation, reduced-motion static state, and zero console errors.
- **GATE:** Commit Phase 5 and **STOP** for user approval.

### Phase 6: Finish & Verify (Impeccable + AG Kit Verification)

- **Task 6.1:** Run Impeccable `harden`, `adapt`, `optimize`, `audit`, `polish` and `detect` (`src/` and all running routes).
  - **INPUT → OUTPUT → VERIFY:** Completed Phase 4 & 5 UI → All P0/P1 findings resolved, detector clean or exceptions explained, "after" screenshots captured at 1440px and 390px (no horizontal scroll).
- **Task 6.2:** Run project verification (`pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`) and AG Kit `/test` + `/verify` scripts (`checklist.py` / `verify_all.py` as applicable).
  - **INPUT → OUTPUT → VERIFY:** Full repo → All checks executed and raw outputs recorded (no unverified claims).
- **Task 6.3:** Run `/impeccable document` to record the final design system, and produce the final summary table (route, skills read, commands run, result).
  - **GATE:** Commit Phase 6.

---

## Phase X: Final Verification Criteria (Executed in Phase 6)

- [ ] Zero open P0 or P1 findings from Impeccable `audit` / `critique`
- [ ] `impeccable detect` findings resolved or each exception documented
- [ ] AI slop checklist (`UI_REDESIGN.md` §9) passes on all routes
- [ ] Zero horizontal scroll at 390px across all routes; 44px touch targets & keyboard focus verified
- [ ] Before and after screenshots (1440px & 390px) captured for every route
- [ ] `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build` pass with existing behavior unchanged
- [ ] Final table delivered: route, skills read, commands run, result
