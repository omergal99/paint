# Goal: Custom Actions

## User Request

Add a user-customizable Quick Actions ribbon where Paint commands can be
added, removed, and arranged for quick access, including on mobile.

## Refined Goal

Implement a maintainable, local-first Custom Actions surface for Paint using
stable command identifiers and the existing command ownership. Users can
pin/unpin eligible commands and arrange their actions without cloning DOM or
persisting executable code. The controls must remain usable with pointer,
keyboard, touch, RTL, and narrow layouts while preserving existing editor
behavior.

## Acceptance Criteria

- [ ] Eligible commands can be added and removed from Custom Actions using
  existing command/menu infrastructure.
- [ ] The user can arrange actions by drag-and-drop where supported and has
  keyboard/touch alternatives; duplicates and unknown command IDs are rejected.
- [ ] The ordered action IDs persist locally, are validated on load, and survive
  reload without storing executable code or cloned DOM.
- [ ] Custom Actions are visible and usable in supported desktop and narrow/mobile
  ribbon layouts, including RTL; existing commands and canvas/history state are
  unchanged by opening or arranging the surface.
- [ ] Focused unit and browser tests cover add/remove, order, persistence, invalid
  data, keyboard/touch operation, RTL/narrow layout, and regression diagnostics.
- [ ] Relevant public/internal documentation and all required quality checks are
  updated and pass.

## Scope Boundaries

**In scope:**
- A safe action metadata/execution seam as needed by existing Paint commands.
- A user-specific, locally persisted ordered list of eligible command IDs.
- Accessible add/remove/reorder interactions and desktop/mobile rendering.

**Out of scope:**
- Accounts, cloud sync, arbitrary user scripts, cloned command DOM, or a broad
  command-registry rewrite.
- Unrelated ribbon redesign, new Paint tools, or changes to canvas pixels/history
  caused merely by opening Custom Actions.
- Git commits; the user explicitly requested that work remain uncommitted.

## Applicable Project Conventions

**Quality gate command:**
- `npm run test:local`
- `npm run check:i18n`
- `npm run typecheck`
- `npm run verify:docs`
- `npm run sw:check`
- `git diff --check`

**Commit convention:**
- No commits; preserve the existing staged and unstaged worktree state.

**Guidelines:**
- `AGENTS.md`
- `.skills/workflows/agent-workflow.md`
- `.skills/workflows/token-efficiency.md`
- `.skills/engineering/coding.md`
- `.skills/engineering/architecture.md`
- `.skills/engineering/ui-components.md`
- `.skills/quality/rtl-browser-audit.md`

**Rules:**
- Keep logic, persisted data, and UI rendering separate; use one owner for
  command execution and local persistence.
- Localize all new user-visible text across every ready locale.
- Inventory shared layout and direction consumers; validate LTR/RTL desktop and
  RTL narrow/mobile behavior.
- Do not weaken existing tests or commit changes.
