// js/app/settingsStore.js
// The persisted settings schema: defaults, per-key validators and the store
// factory. Phase 3 modularisation — `main.js` only calls `createSettingsStore()`,
// so the schema has exactly one owner and can grow new keys without touching the
// composition root.
import { createSettingsStore } from '../settings/SettingsStore.js';
import {
  DEFAULT_SETTINGS,
  CUSTOM_ACTION_DISPLAY_MODES,
  CUSTOM_ACTION_LAYOUTS,
  HISTORY_AUTOSAVE_MODES,
  HISTORY_AUTOSAVE_INTERVAL_OPTIONS,
  HISTORY_LIMIT_OPTIONS,
  SESSION_AUTOSAVE_MODES,
  SESSION_SAVE_LIMIT_OPTIONS,
  SESSION_AUTOSAVE_INTERVAL_OPTIONS,
  isValidAutoSaveActionsPerSave,
  INTERFACE_DENSITIES,
  INTERFACE_SPACING_SCALES,
  RIBBON_DRAG_HANDLE_ICONS,
  TEXT_HISTORY_LIMIT_OPTIONS,
  isValidRibbonGroupOrder,
  isValidStatusFlashDuration,
  STORAGE_KEYS,
} from '../core/constants.js';
import { ADJUSTMENTS } from '../canvas/AdjustmentEngine.js';
import { isValidCustomActionList } from './customActionCatalog.js';
import { isValidTextDirectionMode } from '../document/textDirection.js';

const isAdjustmentParams = (value) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  return Object.entries(value).every(([id, params]) => {
    const metadata = ADJUSTMENTS[id];
    if (!metadata || !params || typeof params !== 'object' || Array.isArray(params)) return false;
    if (metadata.kind === 'pattern') return Object.keys(params).length === 0;
    const amount = Number(params.value);
    if (!Number.isFinite(amount) || amount < metadata.min || amount > metadata.max) return false;
    if (id === 'noise' && params.seed !== undefined
      && (!Number.isInteger(params.seed) || params.seed < 0 || params.seed > 0xffffffff)) return false;
    return Object.keys(params).every((key) => key === 'value' || (id === 'noise' && key === 'seed'));
  });
};

/** Validators gate what may be persisted; anything else falls back to the default. */
const SETTINGS_VALIDATORS = Object.freeze({
  showZoomReset: (value) => typeof value === 'boolean',
  selectionResizeKeepAspect: (value) => typeof value === 'boolean',
  selectionPreviewWithoutFrame: (value) => typeof value === 'boolean',
  keepSelectionFrameFixed: (value) => typeof value === 'boolean',
  showRotateInSelection: (value) => typeof value === 'boolean',
  canvasBackground: (value) => ['none', 'solid', 'transparent', 'checkerboard', 'grid'].includes(value),
  solidBackgroundColor: (value) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value),
  solidBackgroundColorCustomized: (value) => typeof value === 'boolean',
  canvasViewportPadding: (value) => Number.isFinite(Number(value)) && Number(value) >= 0 && Number(value) <= 30,
  canvasViewportBackgroundColor: (value) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value),
  defaultZoom: (value) => Number.isFinite(Number(value)) && Number(value) > 0,
  interfaceDirection: (value) => ['auto', 'ltr', 'rtl'].includes(value),
  interfaceDensity: (value) => INTERFACE_DENSITIES.includes(value),
  interfaceSpacingScale: (value) => INTERFACE_SPACING_SCALES.includes(Number(value)),
  textDirectionMode: isValidTextDirectionMode,
  historyAutoSaveMode: (value) => HISTORY_AUTOSAVE_MODES.includes(value),
  historyAutoSaveIntervalSeconds: (value) => HISTORY_AUTOSAVE_INTERVAL_OPTIONS.includes(Number(value)),
  historyAutoSaveActionsPerSave: isValidAutoSaveActionsPerSave,
  historyLimit: (value) => HISTORY_LIMIT_OPTIONS.includes(Number(value)),
  sessionAutoSave: (value) => typeof value === 'boolean',
  sessionAutoSaveMode: (value) => SESSION_AUTOSAVE_MODES.includes(value),
  sessionSaveLimit: (value) => SESSION_SAVE_LIMIT_OPTIONS.includes(Number(value)),
  sessionAutoSaveIntervalSeconds: (value) => SESSION_AUTOSAVE_INTERVAL_OPTIONS.includes(Number(value)),
  sessionAutoSaveActionsPerSave: isValidAutoSaveActionsPerSave,
  textHistoryLimit: (value) => TEXT_HISTORY_LIMIT_OPTIONS.includes(Number(value)),
  statusFlashDuration: isValidStatusFlashDuration,
  showStatusPointer: (value) => typeof value === 'boolean',
  showStatusSelection: (value) => typeof value === 'boolean',
  showStatusCanvasSize: (value) => typeof value === 'boolean',
  favoriteShapes: (value) => Array.isArray(value) && value.every((item) => typeof item === 'string' && item),
  customActions: isValidCustomActionList,
  customActionsLayout: (value) => Object.values(CUSTOM_ACTION_LAYOUTS).includes(value),
  customActionsDisplay: (value) => Object.values(CUSTOM_ACTION_DISPLAY_MODES).includes(value),
  ribbonGroupOrder: isValidRibbonGroupOrder,
  showRibbonGroupDragHandle: (value) => typeof value === 'boolean',
  ribbonGroupDragHandleIcon: (value) => Object.values(RIBBON_DRAG_HANDLE_ICONS).includes(value),
  adjustParams: isAdjustmentParams,
});

/**
 * @param {object} [options]
 * @param {Storage} [options.storage] injectable for tests
 * @param {string} [options.key] storage key override
 */
export const createPaintSettingsStore = ({ storage = globalThis.localStorage, key = STORAGE_KEYS.settings } = {}) => createSettingsStore({
  storage,
  key,
  defaults: DEFAULT_SETTINGS,
  validators: SETTINGS_VALIDATORS,
  migrate: (stored) => {
    const migrated = { ...stored };
    if (migrated.keepSelectionFrameFixed === undefined) {
      migrated.keepSelectionFrameFixed = false;
    }
    delete migrated.rotateSelectionFrameWithContent;
    if (migrated.solidBackgroundColorCustomized === undefined) {
      const savedColor = migrated.solidBackgroundColor;
      migrated.solidBackgroundColorCustomized = typeof savedColor === 'string'
        && /^#[0-9a-f]{6}$/i.test(savedColor);
    }
    return migrated;
  },
});

export { SETTINGS_VALIDATORS };