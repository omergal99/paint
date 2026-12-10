# URL Query Parameters — Debug Loading

This app is a static client-side ES module bundle. It does **not** read `.env`
files at runtime. Debug behaviour is controlled exclusively via URL query
parameters appended to the page URL.

## Parameters

| Parameter | Value | Effect |
|-----------|-------|--------|
| `debugLoading` | `1`, `2`, `3`, or `all` | Selects the ribbon mask, canvas mask, background startup work, or all stages. Omit it for normal startup. |
| `loadingMs` | Integer (ms) | Delay for the selected stage after its normal readiness point. Capped at 120000 ms. Ignored unless `debugLoading` selects a stage. |

## Examples

```
# Hold only the header mask for 2 seconds:
http://127.0.0.1:5512/index.html?debugLoading=1&loadingMs=2000

# Hold only the canvas mask for 2 seconds:
http://127.0.0.1:5512/index.html?debugLoading=2&loadingMs=2000

# Delay post-ready background tasks without blocking the editor:
http://127.0.0.1:5512/index.html?debugLoading=3&loadingMs=2000

# Inspect all stages, including both masks:
http://127.0.0.1:5512/index.html?debugLoading=all&loadingMs=2000

# Hold all stages for 60 seconds (60000 milliseconds):
http://127.0.0.1:5512/index.html?debugLoading=all&loadingMs=60000

# Normal fast startup (production behaviour, no artificial delay):
http://127.0.0.1:5512/index.html
```

## Implementation

Stage 1 is released by `paint:header-ready` in `js/app.js` after the saved
header settings are applied. Stage 2 is released after the optional image
restore and canvas zoom geometry are ready. When “Load last image on startup”
is enabled, the paint area keeps the regular Loading paint area label while
restoring; the header is available first. Stage 3
delays only sidebar completion and queued History recovery work and does not
delay `paint:ready`. Use `performance.getEntriesByType('mark')` in DevTools to
inspect the `boot:*` phase timeline, including `boot:header-ready` and
`boot:background-ready`.

The canvas fallback timer is cancelled as soon as the real readiness path
requests release, before any stage-2 debug delay begins.
