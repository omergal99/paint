# Goal: Complete December P1 Product Work

## User Request

Implement all seven P1 workstreams from
`docs-internal/plan/P1/feature-roadmap.md`, beginning with stage 0 baseline
reproduction. Update the P1 HTML status page so its work order is detailed and
links to the authoritative roadmap. Move the Excalidraw-inspired workspace
research and all its new notes into P4, leaving a short P1.2 redirect. Finish
the work only after high-confidence code, test, browser, accessibility, RTL,
and performance evidence is available for every applicable acceptance gate.

The original user notes are in `.temp/NOTES_FROM_1_DEC_2026`. They describe
selection visibility, cursor-centered zoom, selection keyboard movement,
rendering sharpness, selection-frame behavior, safe dark-mode canvas defaults,
resize presets, Color Inspector behavior, text editing/direction, selection
history, first-use help, visual feature/release material, and ideas inspired by
Excalidraw. Treat the user's bug reports as genuine observations: reproduce
them carefully and do not dismiss them just because source inspection or a
single test does not show the issue.

The user decisions confirmed for this goal:

- Move the full Excalidraw research into P4 and leave a brief P1.2 redirect.
- Keep current selection-frame rotation behavior as the default; add rotation
  with selected content as an opt-in.
- Use theme-specific canvas defaults only when the user has not explicitly
  chosen a solid canvas color: retain Light's existing default and use
  `rgb(26, 26, 26)` in Dark.
- Allow committed text to be dragged beyond the canvas edges; verify it stays
  recoverable and consistent with other movable objects.
- The P1 HTML should explain the work in enough detail to review and link to
  the roadmap as its canonical detailed source.

## Refined Goal

Complete and independently verify the seven December P1 product workstreams
and their stage-0 reproduction/baseline gate, while preserving Paint's
local-first behavior, pixels, user data, and maintainable module boundaries.
Transfer all Excalidraw-inspired design research to P4 without duplicating
P4's ownership of the Layers architecture. Provide source-linked planning and
implementation evidence so the user can review each workstream and report
feedback confidently.

## Acceptance Criteria

- [ ] Stage 0: For every request cluster in the source notes, inspect the
  owning implementation and existing tests, attempt a deterministic
  reproduction, record the browser/viewport/DPR/direction/settings where
  relevant, and classify the evidence. A reported issue is not closed solely
  because it cannot be reproduced once.
- [ ] Selection and navigation: expose “Previous selection without frame” in
  Selection options as a synchronized, persistent visibility choice; anchor
  zoom at the cursor; and make arrow keys move the active selection without
  stealing native input, text, dialog, or navigation behavior.
- [ ] Text editing and direction: preserve active editing, caret and selection
  range across toolbar actions; apply formatting to a selected range or the
  whole active text as appropriate; support RTL/LTR controls in the text area
  and toolbar/settings; auto-detect from the first strong character until a
  manual override; permit restoring/configuring auto direction; correct the
  committed-text move frame; and support the user's chosen edge-overflow
  behavior without making off-canvas text unrecoverable.
- [ ] Selection history and transforms: Undo/Redo restores an editable,
  movable selection and image state; selection-frame rotation with content is
  opt-in and the existing behavior remains the default; the Rotate Selection
  icon is visually centered.
- [ ] Rendering fidelity: investigate and correct raster/text softness and
  selection-marquee sharpness/alignment at non-100% zoom and multiple DPRs.
  Keep overlay rendering separate from exported canvas pixels and preserve
  unrelated image pixels.
- [ ] Theme and focused interaction polish: apply Dark `rgb(26, 26, 26)` only
  for an uncustomized solid canvas and restore the existing Light default for
  an uncustomized canvas; preserve explicitly chosen colors. Resize presets
  are exactly 50/60/80/90/100/120/150% with manual values retained. The Color
  Inspector caret rotates 180 degrees, follows logical direction, and has no
  unrelated blue active box/background.
- [ ] First-use help and visual feature/release material are accessible,
  localized, dismissible, respect reduced motion, and do not delay initial
  editor readiness. Visuals for Brush, History, Emoji, and other selected
  features have useful alternatives and are loaded only when needed. Do not
  bump the product version or deploy as part of this goal.
- [ ] Move all Excalidraw-inspired workspace notes and gates into P4; P1.2
  becomes a concise redirect. P4 remains the single implementation-plan
  owner for Layers. Distinguish verified live product behavior from
  unverified class-name/design references; do not copy source, branded assets,
  exact compositions, or add an Excalidraw dependency.
- [ ] Expand the P1 HTML work-order details and provide clear links to the
  canonical P1 roadmap and original local notes. Planning coverage must never
  be presented as implementation progress.
- [ ] Add/adjust focused deterministic unit and browser tests for introduced
  behavior without weakening existing assertions. Cover applicable LTR/RTL,
  desktop/narrow mobile (at least 320px and 390px), keyboard and pointer/touch
  journeys, persistence, Undo/Redo, export pixels, and accessibility states.
- [ ] Run comparable performance measurements for affected hot paths using
  the P2 protocol, with at least 10 independent observations per condition
  before claiming a performance improvement or setting a budget. Keep
  performance benchmarks separate from ordinary test runs.
- [ ] Final gates pass: `npm run test:local`, `npm run typecheck`,
  `npm run check:i18n` when localized text changes, `npm run build`,
  `npm run verify:release`, `npm run verify:docs`, `npm run sw:check`, and
  `npm run audit:runtime` when event/history/storage/memory ownership changes;
  also run syntax checks on changed JavaScript and `git diff --check`.
- [ ] An independent Inspector verifies every criterion against code and
  evidence, writes PASS feedback, and no known acceptance-critical issue
  remains unresolved.

## Scope Boundaries

**In scope:**

- P1 stage 0 and all seven P1 product workstreams.
- The requested P1 HTML detail/source-reference improvement.
- Consolidating the Excalidraw research under P4 and leaving a P1.2 redirect.
- Focused implementation, localization, tests, and directly related docs.
- Browser, accessibility, RTL, and performance verification required above.

**Out of scope:**

- Unrelated P2/P3/P5–P8 backlog work or broad architecture rewrites.
- Copying Excalidraw code, CSS, branded assets, exact compositions, or
  installing it as a dependency.
- Implementing the Layers feature itself as part of the Excalidraw research
  transfer; P4 remains its planning owner.
- Product version changes, release publication, deployment, or changes to
  GitHub-hosted branch/deployment settings.
- Destructive removal of user data, existing tests, or unrelated worktree
  changes.

## Applicable Project Conventions

**Quality gate commands:**

- Focused checks during implementation, followed by `npm run test:local`,
  `npm run typecheck`, `npm run check:i18n` when needed, `npm run build`,
  `npm run verify:release`, `npm run verify:docs`, `npm run sw:check`, and
  `npm run audit:runtime` when relevant.
- Final `git diff --check`; browser evidence must name viewport, direction,
  journey, and browser/runtime conditions.
- Performance claims require the P2 methodology and at least 10 independent
  observations per condition.

**Commit convention:**

- Recent repository subjects are `WIP`; no stricter project convention was
  found. Follow the Goal workflow's conventional commit subjects:
  `type(scope): [B/I] description`.
- Include the required Goal `Assisted-by:` trailer and the repository-required
  `Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>`
  trailer on commits.
- Do not stage the pre-existing untracked skill-usage record
  `.skills/audit/statistics/usage/records/2026/2026-12.jsonl`.

**Guidelines:**

- `AGENTS.md`, `CONTRIBUTING.md`, `.skills/README.md`
- `.skills/engineering/coding.md`
- `.skills/engineering/architecture.md`
- `.skills/engineering/ui-components.md`
- `.skills/engineering/performance.md`
- `.skills/quality/rtl-browser-audit.md`
- `.skills/quality/validation.md`
- `.skills/workflows/agent-workflow.md`
- `.skills/workflows/ui-delivery.md`
- Relevant loadable skills: accessibility, deterministic-test-fixer,
  paint-architecture, playwright, translated-message-annotations,
  web-quality-audit, and maintenance.

**Rules:**

- Keep logic, state/persistence, and UI rendering separated; use existing
  infrastructure and settings registries as the single source of truth.
- Every user-visible text change must update shared i18n messages and every
  ready locale, then pass `npm run check:i18n`.
- Preserve canvas pixels, user data, Undo/Redo semantics, accessibility,
  keyboard behavior, and RTL/LTR behavior. Avoid expensive work on pointer
  hot paths.
- Shared layout/direction/canvas/input changes require a whole-app impact
  inventory and browser matrix; classify physical image coordinates before
  modifying them.
- `docs-internal/` is intentionally local-only. Do not force-add it to Git.
- No `CONSTITUTION.md`, `.agents/guidelines/`, or `.github/guidelines/` exists.
  GitHub Actions currently provides test, Lighthouse, and Pages workflows; no
  deploy or publish action is authorized by this goal.
