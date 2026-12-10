# Initial Loading — Developer Options

This document explains the loading-screen behaviour of Paint Online and the
developer-only knobs that exist for local inspection. **None of these options
should ever be active in a committed/production build.**

## Architecture

`js/core/initAppLoadingService.js` is the single source of truth for all
initial-load masking:

| Mask | Element | Released by |
|---|---|---|
| Canvas overlay | `.canvas-loading-mask` (covers `.overlay-canvas`) | final zoom geometry after `paint:image-loaded` or `paint:ready`; safety fallback (10 s) |
| Ribbon header | `.ribbon-loading-mask` (inside `.ribbon`) | `paint:header-ready` after the saved header settings are applied |

Both `js/app.js` (ribbon) and `js/main.js` (canvas) import from this module,
so there is one shared state machine and no duplicated delay logic.

The static shell in `index.html` is shown first. `js/app.js` yields a browser
paint before dynamically importing `js/main.js`; the editor then hydrates
settings and releases the header independently. If “Load last image on
startup” is enabled, the paint area remains covered while the working-canvas
record is restored and its zoom geometry is applied. The paint-area mask keeps
its regular “Loading paint area” label; restore progress is not given a second
loading message.

### Critical and background work

| Stage | Work | Gates editor interaction? | Evidence |
|---|---|---:|---|
| 1 — shell/header | Static HTML/CSS shell, saved settings, ribbon layout, and visibility | The header mask ends at `paint:header-ready`; it does not wait for image restore | Navigation timing; `boot:header-ready` |
| 2 — paint area | Deferred `main.js` module graph, canvas setup, and optional working-canvas recovery | The paint-area mask remains until the restored image and zoom geometry are ready; editing begins at `paint:ready` | `boot:editor-import-start`, `boot:start`, `boot:after-hydrate`, `boot:interactive` |
| 3 — background | Sidebar finish-up and queued History snapshot flush; History IndexedDB opens only when needed | No; it does not gate the header, `paint:ready`, or the paint-area mask | `boot:background-start`, `boot:background-work-start`, `boot:background-ready` |

Settings needed to render the user's initial controls are read synchronously
from the small `omerpaint:settings` preference record. Large raster state is
kept in IndexedDB (`paint-workspace`); the old localStorage canvas key is only
consulted when the user opted into restore and no usable IndexedDB record
exists. Global History is also in IndexedDB and is opened on demand. A
`paint:pending-history-save` data URL is a crash/reload fallback written during
page exit and flushed as background work; it is not the normal startup source.

| Data | Storage | Startup behavior |
|---|---|---|
| Core UI preferences | `localStorage` key `omerpaint:settings`, versioned JSON | Read synchronously before settings hydration so the first editor frame matches saved preferences |
| Viewport preferences (current and initial zoom) | Versioned JSON in `localStorage` key `paint:viewport` | Read synchronously; first read migrates the former `paint:zoom` and `paint:initial-zoom` keys |
| Other small feature preferences (tool, palette, panel state) | Separate `paint:*` `localStorage` keys | Kept with their owning features; values are small and do not contain the working raster |
| Working canvas | IndexedDB `paint-workspace` / `documents` | Opened only when “Load last image on startup” is enabled |
| Legacy working canvas | `localStorage` key `omerpaint:last-canvas` | Read only when restore is enabled and no valid IndexedDB record exists |
| Global History and previews | IndexedDB `omerpaint_global_history` | Opened when History is requested, or when a queued recovery snapshot must be flushed |
| Pending history recovery | `localStorage` key `paint:pending-history-save` | Checked in background after the core editor is ready; may contain a data URL, so keep this exceptional path bounded |

The browser can inspect the complete timing marks in DevTools with:

```js
performance.getEntriesByType('mark')
  .filter(({ name }) => name.startsWith('boot:'))
  .map(({ name, startTime }) => ({ name, ms: Math.round(startTime) }));
```

## Production behaviour

Masks are released by their readiness events with **zero artificial delay**.
The 10-second fallback timer in `startCanvasReleaseFallback()` is a safety net
so users are never blocked by a stuck overlay if a readiness event is missed.

### Service-worker control and reloads

The service worker may claim a page during the first visit. The global
`controllerchange` listener in `js/app.js` ignores that first transition; it
reloads only when a page that already had a controller changes to an updated
worker. This separates initial control from an update, which previously could
make first-time startup look like a second load.

Local check (2026-11-20): a fresh origin at `127.0.0.1:4175`, 1280 × 800,
reported one navigation of type `navigate`; the editor reached its ready state
without a second navigation. This is local browser evidence, not proof for a
production domain or physical mobile device. Test a later worker update on an
already-controlled page separately; a warm tab is not evidence for the
first-visit case.

## Developer options

### `?debugLoading=1|2|3|all&loadingMs=N` (URL parameter)

Selects which stage to inspect. Debug delays are local-only and never change
normal startup without the query parameter.

```
http://localhost:8000/?debugLoading=all&loadingMs=3000
```

- `debugLoading=1` — hold only the ribbon/header mask.
- `debugLoading=2` — hold only the canvas mask.
- `debugLoading=3` — delay background startup work without blocking the editor.
- `debugLoading=all` — inspect all three stages together.
- `loadingMs=N` — delay in milliseconds. Capped at **120 000 ms** (2 min).
  Negative or non-numeric values are clamped to 0.

The canvas safety fallback is cancelled when normal readiness is reached,
before a stage-2 debug delay is scheduled. Thus it cannot unexpectedly hide
the canvas mask before the requested debug interval ends.

### 2. `DEV_LOADING_HOLD` (source constant)

Keeps the loading masks on screen **indefinitely** for manual inspection of
the skeleton effect, spinner, layout, RTL behaviour, etc.

**How to enable:**

1. Open `js/core/initAppLoadingService.js`.
2. Find the line:

   ```js
   export const DEV_LOADING_HOLD = false;
   ```

3. Change `false` → `true`:

   ```js
   export const DEV_LOADING_HOLD = true;
   ```

4. Reload the app. The canvas loading mask and ribbon mask will now stay on
   screen forever (the fallback timer is skipped and `releaseCanvasLoading()` /
   `releaseRibbonLoading()` become no-ops).

5. When you are done inspecting, **change the constant back to `false` and
   reload**.

> **Warning:** This is a source-code constant, not an environment variable or
> URL parameter. It must never be committed as `true`. A CI guard
> (`DEV_LOADING_HOLD is disabled by default (CI guard)` in
> `tests/unit/app/init-app-loading-service.test.js`) asserts that `isDevLoadingHold()`
> returns `false`; if the constant is accidentally committed as `true`, this
> test fails and the pipeline blocks the merge.

## CI guard

`tests/unit/app/init-app-loading-service.test.js` contains a test named:

```
DEV_LOADING_HOLD is disabled by default (CI guard)
```

This test imports `isDevLoadingHold()` from `initAppLoadingService.js` and
asserts it returns `false`. Run it locally with:

```sh
node --test tests/unit/app/init-app-loading-service.test.js
```

## Skeleton effect behind the ribbon mask

`.ribbon-loading-mask` uses a translucent background so the default header
shape is visible as a skeleton while loading:

```css
background: color-mix(in srgb, var(--w10-ribbon-bg) 55%, transparent);
```

The spinner and label inside the mask keep `opacity: 1` so they remain fully
readable over the translucent layer.
