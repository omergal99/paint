// js/core/initAppLoadingService.js
// Single source of truth for all initial-load masking: canvas overlay + ribbon.
// Both js/app.js (ribbon) and js/main.js (canvas) import from here so there is
// one shared state machine and no duplicated debug-delay logic.
//
// Production: masks are released by their readiness events (paint:image-loaded
// for canvas, paint:header-ready for ribbon) with zero artificial delay.
// Local debug: ?debugLoading=1, 2, 3, or all selects a startup stage;
// loadingMs is milliseconds and delays only the selected stage (max: 120000).
// Example: http://127.0.0.1:5512/index.html?debugLoading=all&loadingMs=60000
// holds all stages for 60 seconds after their normal readiness points.
//
// Dev-only loading hold: set DEV_LOADING_HOLD = true to keep the canvas loading
// mask on screen indefinitely for manual inspection. This bypasses both the
// auto-release fallback timer and releaseCanvasLoading()/releaseRibbonLoading()
// so the UI stays masked until you flip the flag back to false and reload.
// Change this constant directly in the source (not an env var). CI fails if it
// is true when committed.
export const DEV_LOADING_HOLD = false;
const DEBUG_LOADING_STAGES = Object.freeze([1, 2, 3]);
const DEBUG_LOADING_MAX_MS = 120000;

/** True when the dev loading hold is active (loading masks stay open). */
export const isDevLoadingHold = () => DEV_LOADING_HOLD;

export const getDebugLoadingStages = () => {
  const params = new URLSearchParams(globalThis.location?.search || '');
  const selected = params.get('debugLoading');
  if (selected === 'all') return DEBUG_LOADING_STAGES;
  const stage = Number(selected);
  return DEBUG_LOADING_STAGES.includes(stage) ? [stage] : [];
};

/** Return the requested debug hold only when its stage is selected. */
export const getDebugLoadingDelay = (stage = 1) => {
  if (!getDebugLoadingStages().includes(stage)) return 0;
  const params = new URLSearchParams(globalThis.location?.search || '');
  const value = Number(params.get('loadingMs'));
  return Number.isFinite(value) ? Math.min(DEBUG_LOADING_MAX_MS, Math.max(0, Math.round(value))) : 0;
};

let canvasReleased = false;
let ribbonReleased = false;
let canvasReleaseScheduled = false;

// Safety net: if the readiness events never fire, the canvas loading mask
// would stay on screen forever. Release it automatically after a bounded
// window so users are never blocked by a stuck overlay.
const CANVAS_RELEASE_FALLBACK_MS = 10000;
/** @type {ReturnType<typeof setTimeout> | null} */
let canvasReleaseFallbackTimer = null;
/** @type {ReturnType<typeof setTimeout> | null} */
let canvasReleaseDelayTimer = null;

const startCanvasReleaseFallback = () => {
  if (DEV_LOADING_HOLD) return; // Hold loading open for dev inspection
  if (canvasReleaseFallbackTimer) return;
  canvasReleaseFallbackTimer = setTimeout(() => {
    releaseCanvasLoading();
  }, CANVAS_RELEASE_FALLBACK_MS);
};

/**
 * Hide the canvas loading overlay once zoom geometry is final. Idempotent.
 * @param {{delayMs?: number}} [options]
 */
export const releaseCanvasLoading = ({ delayMs = 0 } = {}) => {
  if (DEV_LOADING_HOLD) return; // Hold loading open for dev inspection
  if (canvasReleased || canvasReleaseScheduled) return;
  canvasReleaseScheduled = true;
  if (canvasReleaseFallbackTimer) {
    clearTimeout(canvasReleaseFallbackTimer);
    canvasReleaseFallbackTimer = null;
  }
  if (Number.isFinite(delayMs) && delayMs > 0) {
    canvasReleaseDelayTimer = setTimeout(() => {
      canvasReleaseDelayTimer = null;
      hideCanvasLoading();
    }, delayMs);
    return;
  }
  hideCanvasLoading();
};

const hideCanvasLoading = () => {
  if (canvasReleased) return;
  canvasReleased = true;
  canvasReleaseScheduled = true;
  if (canvasReleaseDelayTimer) {
    clearTimeout(canvasReleaseDelayTimer);
    canvasReleaseDelayTimer = null;
  }
  if (canvasReleaseFallbackTimer) {
    clearTimeout(canvasReleaseFallbackTimer);
    canvasReleaseFallbackTimer = null;
  }
  const mask = document.querySelector('.canvas-loading-mask');
  if (mask && 'hidden' in mask && 'style' in mask) {
    if (!mask.hidden) mask.hidden = true;
    // `style.display = 'none'` is the reliable way to actually remove the
    // mask from layout because `.canvas-loading-mask` sets `display: flex`
    // in the app stylesheet, which beats the UA `[hidden] { display: none }`
    // rule (author stylesheets beat UA). The cast keeps checkJs happy with the
    // duck-typed `in` guard above (plain-object mocks only carry `style`).
    const style = /** @type {CSSStyleDeclaration} */ (mask.style);
    style.display = 'none';
  }
};

/** Hide the ribbon startup mask once the saved header state is ready. Idempotent. */
export const releaseRibbonLoading = (/** @type {HTMLElement | null} */ ribbonEl) => {
  if (DEV_LOADING_HOLD) return; // Hold loading open for dev inspection
  if (ribbonReleased) return;
  ribbonReleased = true;
  ribbonEl?.classList.remove('ribbon-loading');
};

/** True if the canvas loading overlay has been released. */
export const isCanvasReleased = () => canvasReleased;

/** True if the ribbon startup mask has been released. */
export const isRibbonReleased = () => ribbonReleased;

/** Reset internal release flags. Test-only seam. */
export const __resetLoadingStateForTesting = () => {
  canvasReleased = false;
  ribbonReleased = false;
  canvasReleaseScheduled = false;
  if (canvasReleaseFallbackTimer) {
    clearTimeout(canvasReleaseFallbackTimer);
    canvasReleaseFallbackTimer = null;
  }
  if (canvasReleaseDelayTimer) {
    clearTimeout(canvasReleaseDelayTimer);
    canvasReleaseDelayTimer = null;
  }
};

// Start the safety net immediately. Reaching the normal release call cancels
// it before any optional debug delay, so the safety net cannot skip that delay.
startCanvasReleaseFallback();
