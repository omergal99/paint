// js/ui/DialogIndicator.js
// Appends the shared "opens a dialog" arrow to a control. The glyph itself is
// owned by js/ui/icons/dialogArrow.js; this module only owns placement and the
// "append exactly once" guard.
import { getIconHtml } from './icons/index.js';

export const DIALOG_INDICATOR_VARIANTS = Object.freeze({
  inline: 'inline',
  compact: 'compact',
  corner: 'corner',
});

const DIALOG_INDICATOR_CLASSES = Object.freeze({
  [DIALOG_INDICATOR_VARIANTS.inline]: '',
  [DIALOG_INDICATOR_VARIANTS.compact]: 'dialog-arrow-icon-compact',
  [DIALOG_INDICATOR_VARIANTS.corner]: 'dialog-arrow-icon-corner',
});

const DIALOG_INDICATOR_TAGS = Object.freeze([
  'btn-canvas-size',
  'btn-manage-workspace',
  'btn-remove-bg',
  'btn-rotate-free',
  'btn-adjustments',
  'brush-open-studio',
  'history-clear-btn',
  'ai-connect-button',
  'history-settings-link',
  'settings-history-clear',
  'settings-reset',
  'settings-clear-data',
  'custom-actions-manage',
  'custom-actions-context-manage',
]);

const DIRECT_INDICATOR = ':scope > .dialog-arrow-icon';

export const appendDialogIndicator = (
  element,
  { variant = DIALOG_INDICATOR_VARIANTS.inline } = {},
) => {
  if (!element || typeof element.insertAdjacentHTML !== 'function') return null;
  if (!Object.hasOwn(DIALOG_INDICATOR_CLASSES, variant)) {
    throw new TypeError(`Unknown dialog indicator variant: ${variant}`);
  }
  if (element.querySelector(DIRECT_INDICATOR)) return null;
  // insertAdjacentHTML appends the markup without re-parsing (and therefore
  // without re-binding) the element's existing children and listeners.
  const extraClass = DIALOG_INDICATOR_CLASSES[variant];
  element.insertAdjacentHTML('beforeend', ` ${getIconHtml('dialogArrow', extraClass)}`);
  return element.querySelector(DIRECT_INDICATOR) || null;
};

export const initializeDialogIndicators = ({ root = globalThis.document } = {}) => {
  const actions = new Set(DIALOG_INDICATOR_TAGS
    .map((tag) => root?.querySelector?.(`[data-tag="${tag}"]`))
    .filter(Boolean));
  root?.querySelectorAll?.('[data-dialog-opener]').forEach((action) => actions.add(action));
  actions.forEach((action) => appendDialogIndicator(action, {
    variant: action.dataset?.dialogIndicator || DIALOG_INDICATOR_VARIANTS.inline,
  }));
  return actions.size;
};
