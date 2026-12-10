import {
  clearCanvasState,
  installCanvasAutosave,
  loadCanvasState,
  saveCanvasState,
  STORAGE_FAILURE_KINDS,
  WORKING_CANVAS_MAX_AGE_MS,
} from './storage.js';
import { installTelemetry } from './telemetry.js';
import { APP_VERSION } from './version.js';
import { markBoot } from './app/bootTiming.js';
import { EVENTS } from './core/constants.js';
import { t } from './i18n/messages.js';

const canvas = document.getElementById('paint-canvas');
const presentedStorageFailures = new Set();
let canvasManager = null;
let eventBus = null;
let statusBar = null;
let dialogService = null;
let destroyEditor = null;
let setPwaUpdateSafetyGuard = null;
let setWorkingCanvasAutosave = null;
let shouldRestoreLastImage = () => false;

import { getDebugLoadingDelay, releaseRibbonLoading } from './core/initAppLoadingService.js';

// The static shell paints immediately, then main.js applies saved layout,
// locale, and ribbon visibility. Mask that short reconciliation window so the
// ribbon never visibly jumps between defaults and the user's saved layout.
// Flip this single constant to false if the product prefers the instant shell.
const RIBBON_STARTUP_MASK_ENABLED = true;
const RIBBON_STARTUP_MASK_DELAY_MS = getDebugLoadingDelay(1);
const ribbon = document.getElementById('ribbon');
if (ribbon) {
  if (RIBBON_STARTUP_MASK_ENABLED) {
    window.addEventListener(EVENTS.headerReady, () => {
      if (RIBBON_STARTUP_MASK_DELAY_MS > 0) {
        window.setTimeout(() => releaseRibbonLoading(ribbon), RIBBON_STARTUP_MASK_DELAY_MS);
      } else {
        releaseRibbonLoading(ribbon);
      }
    }, { once: true });
  } else {
    releaseRibbonLoading(ribbon);
  }
}

let headerReadyAnnounced = false;
const announceHeaderReady = () => {
  if (headerReadyAnnounced) return;
  headerReadyAnnounced = true;
  markBoot('boot:header-ready');
  window.dispatchEvent(new CustomEvent(EVENTS.headerReady));
};

const currentCanvasMetadata = () => ({
  width: canvasManager.width,
  height: canvasManager.height,
});

const downloadRecoveryCopy = async () => {
  const blob = await canvasManager.toBlob('image/png');
  if (!(blob instanceof Blob) || !globalThis.URL?.createObjectURL) throw new Error('PNG download is unavailable');
  const url = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'paint-recovery.png';
    anchor.hidden = true;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    // The click consumes the URL synchronously in supported browsers. Revoke
    // it on the next task so the download is not stranded in app memory.
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }
};

const showStorageFailure = async (failure, { onDiscard = null } = {}) => {
  if (!failure) return false;
  if (presentedStorageFailures.has(failure.kind)) return false;
  presentedStorageFailures.add(failure.kind);
	statusBar.flash(failure.message || 'Autosave could not finish. Your image is still open.');

  if (failure.kind === STORAGE_FAILURE_KINDS.quota) {
    const download = await dialogService.confirm({
      title: 'Autosave storage is full',
      message: 'Your image is still open. Download a PNG copy now before continuing.',
      confirmLabel: 'Download now',
      cancelLabel: 'Keep editing',
      actionTag: 'download-recovery',
    });
    if (!download) return false;
    try {
      await downloadRecoveryCopy();
      statusBar.flash('Recovery PNG downloaded');
      return true;
    } catch (error) {
      console.warn('Recovery PNG download failed:', error);
      statusBar.flash('Could not download a recovery PNG');
      return false;
    }
  }

  if ((failure.kind === STORAGE_FAILURE_KINDS.corrupt || failure.kind === STORAGE_FAILURE_KINDS.database) && onDiscard) {
    const discard = await dialogService.confirm({
      title: failure.kind === STORAGE_FAILURE_KINDS.corrupt ? 'Damaged autosave found' : 'Autosave needs reset',
      message: failure.kind === STORAGE_FAILURE_KINDS.corrupt
        ? 'The saved recovery image cannot be read. Discard that autosave? Your currently open image will not be changed.'
        : 'Paint could not open its autosave database. Reset only the autosave record and keep the current image open?',
      confirmLabel: 'Reset autosave',
      cancelLabel: 'Keep it',
      danger: true,
      actionTag: 'reset-autosave',
    });
    if (!discard) return false;
    const result = await onDiscard();
    if (result?.ok) {
      statusBar.flash('Damaged autosave was removed');
      return true;
    }
    statusBar.flash(result?.failure?.message || 'Autosave could not be reset');
  }
  return false;
};

const restoreWorkingCanvas = async () => {
  const result = await loadCanvasState({ maxAgeMs: WORKING_CANVAS_MAX_AGE_MS });
  if (!result.ok) {
    await showStorageFailure(result.failure, { onDiscard: clearCanvasState });
    return false;
  }
  if (result.record) {
    const restored = await canvasManager.loadImageBlob(result.record.blob, result.record.width, result.record.height);
    if (restored) {
      statusBar.flash(result.legacy ? 'Restored recent image (upgrading autosave)' : 'Restored recent image');
      return true;
    }
    await showStorageFailure({
      kind: STORAGE_FAILURE_KINDS.corrupt,
      message: 'Saved recovery data is damaged. Your open image is still safe.',
    }, { onDiscard: clearCanvasState });
    return false;
  }

  // LocalStorage was the former working-document store. It is read exactly
  // once only when IndexedDB has no usable current record, then removed only
  // after a successful Blob save. We never write the enormous data URL again.
  const restoredLegacy = await canvasManager.restoreLegacyFromStorage({ maxAgeMs: WORKING_CANVAS_MAX_AGE_MS });
  if (!restoredLegacy) return false;
  const promoted = await saveCanvasState({
    getBlob: () => canvasManager.toBlob('image/png'),
    metadata: currentCanvasMetadata(),
  });
  if (promoted.ok) {
    canvasManager.clearStoredState();
    statusBar.flash('Restored recent image');
  } else {
    await showStorageFailure(promoted.failure);
  }
  return true;
};

const startEditorRuntime = async () => {
  markBoot('boot:editor-import-start');
  ({ canvasManager, eventBus, statusBar, dialogService, destroyEditor, setPwaUpdateSafetyGuard, setWorkingCanvasAutosave, shouldRestoreLastImage } = await import('./main.js'));
  markBoot('boot:main-module-evaluated');
  const disposeAutosave = installCanvasAutosave({
    canvas,
    eventBus,
    getBlob: () => canvasManager.toBlob('image/png'),
    getMetadata: currentCanvasMetadata,
    onResult: (result) => {
      if (result.ok) presentedStorageFailures.clear();
    },
    onError: (failure) => { void showStorageFailure(failure); },
  });
  setWorkingCanvasAutosave?.({ flush: disposeAutosave.flush });
  setPwaUpdateSafetyGuard?.({
    isSafeToReload: disposeAutosave.isSafeToReload,
    getState: disposeAutosave.getState,
    prepareForReload: disposeAutosave.prepareForReload,
  });
  const telemetry = installTelemetry({
    onMetric: (name, value) => {
      if (name === 'error' || name === 'unhandled-rejection') {
        console.error(`[paint:${name}]`, value);
      }
    },
  });
  const flushAutosave = () => { void disposeAutosave.flush?.(); };
  const onVisibilityChange = () => {
    if (document.hidden) flushAutosave();
  };
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('pagehide', (event) => {
    flushAutosave();
    if (event.persisted) telemetry.pause();
    else {
      telemetry.destroy();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      disposeAutosave();
      destroyEditor?.();
      eventBus.destroy();
    }
  });
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) telemetry.resume();
  });

  // Startup is blank by default. When the History preference opts in, the
  // IndexedDB recovery decision completes before `paint:ready` fires. The
  // header is ready independently, so it remains usable while this happens.
  const restore = shouldRestoreLastImage();
  announceHeaderReady();
  void (restore ? restoreWorkingCanvas() : Promise.resolve(false))
    .catch((error) => {
      console.warn('Unable to restore working canvas:', error);
      return showStorageFailure({ kind: STORAGE_FAILURE_KINDS.database, message: 'Autosave could not open. Your image is still open.' }, { onDiscard: clearCanvasState });
    })
    .finally(() => {
      // The settings hydration repaints the background during main.js module
      // evaluation - BEFORE this autosave controller existed - so its
      // document-changed signal had no listener. Re-announce the final startup
      // state (hydrated blank background or restored image) now that the
      // autosave listens, otherwise the next reload restores stale pixels and
      // the chosen background colour never persists (W4-15).
      if (canvasManager?.isCleanDocument?.() !== true) {
        eventBus?.emit?.(EVENTS.documentChanged, { width: canvasManager.width, height: canvasManager.height });
      }
      markBoot('boot:interactive');
      window.dispatchEvent(new CustomEvent('paint:ready'));
    });
};

if (canvas) {
  // The static shell already contains the first useful Paint frame. Yield one
  // browser paint before importing the large editor graph so slow mobile
  // navigation does not make controls such as the canvas-size status become
  // the delayed LCP candidate. The app remains native ES modules-this is a
  // measured scheduling boundary, not a bundler/runtime dependency.
  const launch = () => {
    void startEditorRuntime().catch((error) => {
      console.error('Paint editor startup failed:', error);
      announceHeaderReady();
      window.dispatchEvent(new CustomEvent('paint:ready'));
    });
  };
  const schedule = globalThis.requestAnimationFrame || ((callback) => window.setTimeout(callback, 0));
  schedule(() => window.setTimeout(launch, 0));
}

if ('serviceWorker' in navigator && window.isSecureContext) {
  // Deploys on static hosting (GitHub Pages) do not push an event: the browser
  // only notices a new worker when it re-fetches `sw.js`. Without an explicit
  // check the previous worker keeps serving the old shell - the cache name only
  // changes when the version is bumped, so same-version deploys stay stale
  // indefinitely. Ask for an update on load, whenever the tab becomes visible,
  // and on a slow timer, then reload once the new worker takes control.
  let refreshing = false;
  let hadController = Boolean(navigator.serviceWorker.controller);
  const reloadOnce = () => {
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  };
  const onControllerChange = () => {
    if (!hadController) {
      hadController = true;
      return;
    }
    reloadOnce();
  };

  const trackUpdates = (registration) => {
    if (!registration) return;
    // A new worker that reaches "installed" while another is already in control
    // is waiting behind it; skipWaiting hands over so the caches get purged.
    registration.addEventListener('updatefound', () => {
      const installing = registration.installing;
      if (!installing) return;
      installing.addEventListener('statechange', () => {
        if (installing.state === 'installed' && navigator.serviceWorker.controller) {
          installing.postMessage({ type: 'SKIP_WAITING' });
        }
      });
    });
  };

  navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

  const checkForUpdate = async (registration) => {
    try {
      await registration.update();
    } catch (error) {
      console.warn('Service worker update check failed:', error);
    }
  };

  window.addEventListener('load', async () => {
    try {
      const workerUrl = `./sw.js?version=${encodeURIComponent(APP_VERSION)}`;
      const registration = await navigator.serviceWorker.register(workerUrl, { scope: './' });
      trackUpdates(registration);
      await checkForUpdate(registration);
      navigator.serviceWorker.ready.then(trackUpdates).catch(() => {});
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) void checkForUpdate(registration);
      });
    } catch (error) {
      console.warn('Offline mode unavailable:', error);
    }
  }, { once: true });
}
