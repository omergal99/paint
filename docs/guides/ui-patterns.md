# UI patterns

Reusable interaction contracts. Each one already exists in the codebase — this
file records *why* they behave that way, so the next component copies the
behaviour instead of rediscovering it.

## Action menu: click locks, hover previews, leave restores

Owner: `js/ui/ActionMenuController.js`.

| Input | Result |
|---|---|
| Click a trigger / item | The menu **locks open** and stays open (a click is a deliberate choice). |
| Hover another item | The item highlights as a *preview* without changing the locked selection. |
| Mouse leave the menu | The preview highlight is dropped and the locked selection is restored. |

Why: a pointer user must be able to open a menu and move toward a submenu
without it closing (hover intent), while a click must not be undone by the
pointer drifting back (explicit intent). Escape closes the menu and returns
focus to the trigger — and it is only consumed **when a menu was actually
open**, so this document-level listener can never block the native `<dialog>`
dismiss (ADR 0001).

## Dialog ownership

- One owner per dialog. Deep links (`?dialog=settings&tab=about`) resolve
  through `js/app/router.js`; the opener decides what "settings" means.
- Closing always clears the URL, so a reload never resurrects a dismissed dialog.
- Native dismissal (Escape, backdrop click) stays intact: a global handler must
  never `preventDefault()` Escape unless it consumed the event.
- Static dialogs are framed by `standardizeDialogFrames()` during app startup;
  dialogs created later use `standardizeDialogFrame({ dialog })`. Both use a
  titled header with `.settings-close`, a scrollable `.dialog-body`, and a
  bordered `.dialog-footer`. Settings keeps its tabbed shell while sharing the
  same header/footer tokens.

## Menu and mirror icons

- Every menu item, submenu entry, and sidebar mirror section includes a
  decorative icon that is hidden from assistive technology; the text label
  remains the accessible name.
- Use the existing menu icon sizing and `currentColor` stroke conventions.
  Do not replace a visible label with an icon-only control.

## Custom Actions

- The allowlisted catalog in `js/app/customActionCatalog.js` owns stable action
  IDs, source controls, labels, and icon sources. Every available action must
  render an icon.
- Right-click and drag-and-drop are shortcuts for adding or removing catalog
  actions; the saved settings contain IDs only, never executable data.
- The saved layout means one or two actions per line: horizontal Ribbons use
  rows, while left/right Ribbons use columns. The two-per-line layout is the
  default.
- Context menus use `ActionMenuController`; keep Escape, focus return, and
  outside-click behavior shared with the rest of the app.

## Mirrored controls (one setting, many surfaces)

`RibbonMirror` + the `js/ui/mirrors/*Mirror.js` descriptors render the ribbon's
options inside the sidebar.

- A mirror control always targets the **ribbon control itself** (`id` /
  `data-tag`), never a copy of its state, so the two cannot diverge.
- Descriptor shape: `{ key, titleKey, layout: 'sections' | 'tabs',
  sections: [{ id, titleKey, items }], visibility: bool }`.
- Titles/labels prefer a `*Key` field and carry `data-i18n-runtime` so a locale
  switch re-translates JS-built nodes.

## Disclosure sections (`<details class="disclosure-section">`)

- **Named for what they are** (expand/collapse), not where they live — the
  Sidebar settings panels reuse the same card for the "Toolbar view" /
  "Tools Header" visibility rows and the custom palette.
- **Open by default**; the user's own choice is remembered per section id in
  `paint:disclosure-sections` (the old `paint:mirror-sections` value is read
  once as a fallback so remembered choices survive the rename).
- The chevron rotates (`-90deg` collapsed → `0deg` open) and mirrors under RTL.
- One helper (`applySectionState`, exported from `RibbonMirror.js`) owns the
  rule for every builder, including the visibility block — a second builder is
  exactly how one section stayed collapsed by accident.

## Static labels vs dynamic text

A node carrying `data-i18n` in the markup is **re-asserted on every locale
pass**. Any node a feature fills at runtime must either opt out with
`data-i18n-ignore`, or hand ownership to the locale controller with
`data-i18n-runtime` when it holds a real message key. Two shipped bugs came from
forgetting this: the sidebar header title and the History auto-save state.

## Localized rich-text messages

Keep the complete, natural sentence in each locale. Use the small, shared
Rich Text grammar for semantic inline formatting; do not split a sentence into
translated prefix/emphasis/suffix keys or use arbitrary HTML.

```js
savedFile: {
  format: 'rich-text',
  text: 'The file <bdi>{filename}</bdi> was saved.',
}
```

In HTML, use `data-i18n-rich-text="ui.savedFile"`. `t()` continues to return
plain text for labels, attributes, and status messages.

- Supported tags are `strong`, `em`, `bdi`, and `<link:stable-id>`.
- Use `&lt;`, `&gt;`, and `&amp;` for literal characters; raw `<`, `>`, and `&`
  are invalid. The same parser validates runtime output and the catalogs.
- Interpolation uses the existing `{name}` syntax. Dynamic values always
  become text nodes and are never parsed as tags or entities; translators
  explicitly wrap only values needing bidi isolation in `<bdi>`.
- Preserve placeholder names and named-link IDs in every ready locale. Link
  text and position are translated; application code supplies safe
  destinations, for example `richTextLinks: { docs: { href: '/docs' } }`.
  External links receive `target="_blank"` and `rel="noopener noreferrer"`.
- Legacy annotation metadata remains supported for existing callers; prefer
  the Rich Text grammar for new full-sentence inline formatting.

## Composition root wiring

`js/main.js` is the composition root and still owns significant coordination.
New feature state should live with its owner; extract a focused controller once
its contract is stable rather than growing another unrelated section in the
root. Schema, validators and registry definitions live in
`js/app/settingsStore.js` and `js/app/settingsRegistry.js`.

There is no Storybook or standalone visual catalog yet. Until a live gallery is
added, this guide and the owning component/module are the source of truth. A
future gallery should render the real components and states, not copied
examples that can drift.

## Everyday rule (during development)

The service worker precaches every module reachable from `js/app.js`. After you
**add, rename, move or delete any module under `js/`**, run:

```bash
npm run sw:sync        # regenerates the SHELL list in sw.js from the import graph
npm run sw:check       # verify only (used by npm test + npm run verify:release)
```

`npm test` fails with the exact missing assets if you forget, so this is caught
before handoff, not at release time.

## Version bumps (releases)

```bash
npm run version:patch  # bumps package.json, then version:sync
```

`version:sync` writes `js/version.js` (`APP_VERSION`) and regenerates the
service-worker cache key from the app version and precache content. Build and
release-verification lifecycle hooks also run this sync automatically:

| Source | Value |
|---|---|
| `package.json` | `1.9.1` |
| `js/version.js` | `APP_VERSION = '1.9.1'` |
| `sw.js` | `CACHE_NAME = 'paint-shell-v1-9-1-<shell-hash>'` |

The hash changes whenever a precached source changes. Never edit `CACHE_NAME`
by hand; run `npm run sw:sync` only when syncing manually during development.

## Production builds need none of this

`npm run build` rewrites the shell list and appends a content fingerprint to
both the cache name and the worker URL, so a redeploy of the same version can
never serve a stale shell. See the comments in `scripts/build.mjs`.

## Before handing off or releasing

```bash
npm test                 # includes the offline-shell contract test
npm run check:i18n
npm run verify:docs
npm run verify:release   # full gate: version, shell, icons, tests, diff check
```

`verify:release` prints every shell/cache finding once, each with its fix.

## Why the precache always re-fetches

`cacheShell()` in `sw.js` re-fetches each shell asset on install and only falls
back to the cached copy when the network is unavailable. Trusting a
previous entry made a same-named cache serve stale modules until someone bumped
the cache name by hand — which is exactly the drift this workflow removes.