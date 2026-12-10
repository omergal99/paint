// js/tools/TextTool.js
// Functional text tool: the live editor is a DOM textarea and committed text
// metadata is rendered by TextLayerService. Layout values stay shared so the
// editor and committed layer keep the same font-size-dependent geometry.

import { EVENTS, KEYBOARD_KEYS } from '../core/constants.js';
import { hexToRgb } from '../utils/color.js';
import { t } from '../i18n/messages.js';
import { createRecentTextDropdown } from '../ui/RecentTextDropdown.js';
import { appendDialogIndicator, DIALOG_INDICATOR_VARIANTS } from '../ui/DialogIndicator.js';
import {
  normalizeTextDirectionMode,
  resolveTextDirection,
  TEXT_DIRECTION_MODES,
} from '../document/textDirection.js';
import {
	normalizeTextStyleRanges,
	rebaseTextStyleRanges,
	setTextStyleForWholeObject,
	setTextStyleRange,
} from '../document/TextDocumentStore.js';
import {
  TEXT_EDITOR_LAYOUT,
  getTextFont,
  getTextObjectXFromAnchor,
  getTextStrokeWidth,
  getTextStyleSet,
  measureTextObject,
  renderTextObject,
} from '../document/TextLayerRenderer.js';

const getStyleSet = (ctx) => {
  return getTextStyleSet(ctx.getTextStyle?.() || []);
}

const getFontDeclaration = (ctx, fontSize, styles) => {
  return getTextFont({ fontSize, fontFamily: ctx.getFontFamily(), styles });
}

const getRenderSize = (ctx) => {
  // The stored font size is screen-facing. Canvas coordinates need the
  // inverse viewport scale, while the textarea lives inside the scaled stage.
  return Math.max(1, Math.round(ctx.getFontSize() * 100 / ctx.viewportManager.zoom));
}

const getLineHeight = (fontSize) => fontSize * TEXT_EDITOR_LAYOUT.lineHeightPercent;
const getCanvasTextOffset = (fontSize) => (
  fontSize * TEXT_EDITOR_LAYOUT.canvasTextOffsetPercent / 100
);
const getInitialEditorLeft = (activeEditor, anchorX) => {
  const direction = activeEditor.dir === TEXT_DIRECTION_MODES.auto
    ? resolveTextDirection(activeEditor.value)
    : activeEditor.dir;
  return anchorX - (direction === TEXT_DIRECTION_MODES.rtl ? activeEditor.offsetWidth : 0);
};
const getEditorTextAnchorX = (editorLeft, editorWidth, direction) => (
  editorLeft + (direction === TEXT_DIRECTION_MODES.rtl ? editorWidth : 0)
);

const createTextToolbarIcon = ({ pathData, circles = [] }) => {
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.classList.add('icon');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('aria-hidden', 'true');
  icon.setAttribute('focusable', 'false');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', pathData);
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '2');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  icon.append(path);
  circles.forEach(({ cx, cy }) => {
    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    circle.setAttribute('cx', String(cx));
    circle.setAttribute('cy', String(cy));
    circle.setAttribute('r', '2');
    circle.setAttribute('fill', 'var(--w10-bg)');
    circle.setAttribute('stroke', 'currentColor');
    circle.setAttribute('stroke-width', '2');
    icon.append(circle);
  });
  return icon;
};

export const createTextTool = () => {
  let editor = null;
  let editorShell = null;
  let historyDropdown = null;
  let context = null;
  let origin = null;
  let editorBoxLeft = null;
  let toolbarAnchorX = null;
  let activeEditorStyles = null;
  let liveStyleRanges = [];
  let lastKnownText = '';
  let historyUnsubscribe = null;
  let historyToolbarListener = null;
  let historyLocaleListener = null;
  let strokeStyleListener = null;
  let fontFamilyListener = null;
  let textStyleListener = null;
  let directionModeListener = null;
  let editorResizeObserver = null;

  const getEditorParent = (ctx) => ctx.scaleEl || ctx.stage;

  const syncToolbarWidth = (ctx) => {
    if (!editor || !editorShell) return;
    const toolbar = editorShell.querySelector('.text-editor-toolbar');
    if (!toolbar) return;
    const zoom = Math.max(0.01, Number(ctx.viewportManager.zoom || 100) / 100);
    toolbar.style.width = `${editor.offsetWidth * zoom}px`;
    if (origin && editorBoxLeft !== null) {
      editorShell.style.left = `${editorBoxLeft}px`;
      toolbar.style.left = `${(toolbarAnchorX ?? editorBoxLeft) - editorBoxLeft}px`;
    }
  };

  const applyEditorStyle = (ctx) => {
    if (!editor) return;

    const fontSize = getRenderSize(ctx);
    const styles = activeEditorStyles || getStyleSet(ctx);
    editor.style.font = getFontDeclaration(ctx, fontSize, styles);
    editor.style.lineHeight = `${getLineHeight(fontSize)}px`;
    editor.style.padding = '0';
    editor.style.margin = '0';
    editor.style.textIndent = '0';
    editor.style.textDecoration = styles.has('underline') ? 'underline' : 'none';
    editor.style.textShadow = styles.has('shadow')
      ? '2px 2px 3px rgba(0,0,0,.45)'
      : styles.has('neon') ? `0 0 8px ${ctx.canvasManager.primaryColor}` : 'none';
    const strokeWidth = getTextStrokeWidth({
      fontSize,
      strokeWidth: ctx.getTextStrokeWidth?.(),
      styles,
    });
    // Half the stroke width in the live textarea preview so it matches
    // the committed canvas rendering at full stroke.
    const previewStroke = strokeWidth > 0 ? strokeWidth / 2 : 0;
    editor.style.webkitTextStroke = previewStroke > 0
      ? `${previewStroke}px ${styles.has('black-outline')
        ? (ctx.getTextStrokeColor?.() || '#000000')
        : ctx.canvasManager.primaryColor}`
      : 'unset';
    editor.style.color = ctx.canvasManager.primaryColor;

    if (origin && editorShell) {
      editorShell.style.top = `${origin.y + fontSize * TEXT_EDITOR_LAYOUT.topOffsetPercent / 100}px`;
    }
    syncToolbarWidth(ctx);
  };

  const renderHistoryOptions = () => {
    if (!historyDropdown || !context?.textHistoryStore) return 0;
    const entries = context.textHistoryStore.getAll();
    historyDropdown.setEntries(entries);
    return entries.length;
  };

  const clearEditorReferences = () => {
    editorResizeObserver?.disconnect();
    historyUnsubscribe?.();
    if (historyToolbarListener) window.removeEventListener('paint:text-history-toolbar-change', historyToolbarListener);
    if (historyLocaleListener) document.documentElement.removeEventListener('paint:locale-change', historyLocaleListener);
    if (strokeStyleListener) window.removeEventListener('paint:text-stroke-style-change', strokeStyleListener);
    if (fontFamilyListener) window.removeEventListener(EVENTS.textFontFamilyChanged, fontFamilyListener);
    if (textStyleListener) window.removeEventListener('paint:text-style-change', textStyleListener);
    if (directionModeListener) window.removeEventListener('paint:text-direction-mode-change', directionModeListener);
    activeEditorStyles = null;
    liveStyleRanges = [];
    lastKnownText = '';
    historyUnsubscribe = null;
    editorResizeObserver = null;
    historyToolbarListener = null;
    historyLocaleListener = null;
    strokeStyleListener = null;
    fontFamilyListener = null;
    textStyleListener = null;
    directionModeListener = null;
    historyDropdown?.destroy();
    editor = null;
    editorShell = null;
    historyDropdown = null;
    context = null;
    origin = null;
    editorBoxLeft = null;
    toolbarAnchorX = null;
  };

  const cancel = () => {
    if (!editor) return;
    const activeShell = editorShell;
    clearEditorReferences();
    activeShell?.remove();
  };

  const commit = () => {
    if (!editor) return;

    const activeEditor = editor;
    const activeShell = editorShell;
    const ctx = context;
    const text = activeEditor.value;
    const fontSize = getRenderSize(ctx);
    const styles = activeEditorStyles || getStyleSet(ctx);
    const direction = activeEditor.dir === TEXT_DIRECTION_MODES.auto
      ? resolveTextDirection(text)
      : activeEditor.dir;
    const anchor = {
      x: getEditorTextAnchorX(editorBoxLeft ?? origin.x, activeEditor.offsetWidth, direction),
      y: origin.y,
    };
    const styleRanges = normalizeTextStyleRanges(activeEditor._styleRanges || [], text.length);
    // Clear references before remove(): remove() can synchronously emit blur.
    clearEditorReferences();
    activeShell?.remove();

    if (text.trim().length === 0) return false;

    ctx.textHistoryStore?.record({
      text,
      styles: [...styles],
      strokeWidth: styles.has('black-outline') ? (ctx.getTextStrokeWidth?.() || 0) : 0,
      fontSize: ctx.getFontSize(),
      fontFamily: ctx.getFontFamily(),
      direction,
    });
    // Text is a separate composited layer, so pixel signatures alone cannot
    // detect consecutive text commits. Force one snapshot for every object.
    ctx.historyManager.snapshot({ force: true });
    const canvasContext = ctx.canvasManager.ctx;
    const canvasTextOffset = getCanvasTextOffset(fontSize);
    const rgb = hexToRgb(ctx.canvasManager.primaryColor) || { r: 0, g: 0, b: 0 };
    const draft = {
      text,
      x: anchor.x,
      y: anchor.y + canvasTextOffset,
      fontSize,
      fontFamily: ctx.getFontFamily(),
      color: { ...rgb, a: Number(ctx.canvasManager.primaryAlpha ?? 1) },
      styles: [...styles],
      strokeWidth: styles.has('black-outline') ? (ctx.getTextStrokeWidth?.() ?? 1) : 0,
      strokeColor: ctx.getTextStrokeColor?.() || '#000000',
      zIndex: Date.now(),
      styleRanges,
    };
    const measured = measureTextObject({ context: canvasContext, object: draft });
    const textObject = ctx.textDocumentStore?.add({
      ...draft,
      ...measured,
      x: getTextObjectXFromAnchor({
        anchorX: anchor.x,
        width: measured.width,
        direction,
      }),
    });
    // The application supplies TextLayerService. Keep this fallback for small
    // isolated consumers that instantiate TextTool without the full app shell.
    if (textObject && !ctx.textLayerService) renderTextObject({ context: canvasContext, object: textObject });
    if (textObject && ctx.getTextSelectAfterDraw?.() === true) {
      ctx.selectTextObject?.(textObject.id);
    }
    ctx.canvasManager.persistToStorage();
    return Boolean(textObject);
  };

  const open = (point, ctx, initialText) => {
    toolbarAnchorX = null;
    const shell = document.createElement('div');
    shell.className = 'text-editor-shell';
    shell.style.left = `${point.x}px`;
    let clearHistoryConfirmationOpen = false;
    let settingsDialogOpening = false;

    const toolbar = document.createElement('div');
    toolbar.className = 'text-editor-toolbar';
    toolbar.setAttribute('role', 'toolbar');
    toolbar.setAttribute('aria-label', 'Text editor controls');
    toolbar.tabIndex = 0;
    const dragIndicator = document.createElement('span');
    dragIndicator.className = 'text-editor-drag-handle-icon';
    dragIndicator.dataset.tag = 'text-editor-drag-handle-icon';
    dragIndicator.setAttribute('aria-hidden', 'true');
    const ribbonDragIcon = document.querySelector('[data-ribbon-drag-handle] .icon');
    if (ribbonDragIcon) dragIndicator.append(ribbonDragIcon.cloneNode(true));
    else dragIndicator.hidden = true;
    const setHistoryToolbarVisibility = (visible) => {
      const historyVisible = visible !== false;
      // Keep the toolbar shell in the DOM. It is also the drag handle for the
      // live editor, so hiding the element itself made the editor impossible
      // to reposition when recent-text controls were disabled.
      toolbar.hidden = false;
      toolbar.classList.toggle('is-empty', !historyVisible);
      toolbar.removeAttribute('aria-hidden');
      historyControls.hidden = !historyVisible;
    };
    const historyControls = document.createElement('div');
    historyControls.className = 'text-history-controls';
    const historyManagementRow = document.createElement('div');
    historyManagementRow.className = 'text-history-management-row';
    historyManagementRow.dataset.tag = 'text-history-management-row';
    const searchInput = document.createElement('input');
    searchInput.type = 'search';
    searchInput.className = 'text-history-search';
    searchInput.dataset.tag = 'text-history-search';
    searchInput.autocomplete = 'off';
    searchInput.spellcheck = false;
    searchInput.placeholder = t('ui.searchRecentText');
    searchInput.setAttribute('aria-label', t('ui.searchRecentText'));
    searchInput.setAttribute('data-i18n-attr', 'placeholder:ui.searchRecentText,aria-label:ui.searchRecentText');
    const searchStatus = document.createElement('output');
    searchStatus.className = 'text-history-search-status';
    searchStatus.setAttribute('aria-live', 'polite');
    const clearHistoryButton = document.createElement('button');
    clearHistoryButton.type = 'button';
    clearHistoryButton.className = 'text-history-clear';
    clearHistoryButton.dataset.tag = 'text-history-clear-button';
    clearHistoryButton.append(createTextToolbarIcon({
      pathData: 'M4 7h16M9 7V4h6v3m-9 0 1 13h10l1-13M10 11v5m4-5v5',
    }));
    clearHistoryButton.setAttribute('aria-label', t('ui.clearRecentTextHistory'));
    clearHistoryButton.setAttribute('data-i18n-attr', 'aria-label:ui.clearRecentTextHistory,title:ui.clearRecentTextHistory');
    clearHistoryButton.title = t('ui.clearRecentTextHistory');
    clearHistoryButton.dataset.dialogOpener = 'true';
    clearHistoryButton.dataset.dialogIndicator = DIALOG_INDICATOR_VARIANTS.corner;
    appendDialogIndicator(clearHistoryButton, { variant: DIALOG_INDICATOR_VARIANTS.corner });
    const textHistorySettingsButton = document.createElement('button');
    textHistorySettingsButton.type = 'button';
    textHistorySettingsButton.className = 'text-history-settings';
    textHistorySettingsButton.dataset.tag = 'text-history-settings-button';
    textHistorySettingsButton.append(createTextToolbarIcon({
      pathData: 'M4 6h5m4 0h7M4 12h2m4 0h10M4 18h9m4 0h3',
      circles: [{ cx: 11, cy: 6 }, { cx: 7, cy: 12 }, { cx: 15, cy: 18 }],
    }));
    textHistorySettingsButton.setAttribute('aria-label', t('ui.textHistoryLimit'));
    textHistorySettingsButton.setAttribute('data-i18n-attr', 'aria-label:ui.textHistoryLimit,title:ui.textHistoryLimit');
    textHistorySettingsButton.title = t('ui.textHistoryLimit');
    textHistorySettingsButton.dataset.dialogOpener = 'true';
    textHistorySettingsButton.dataset.dialogIndicator = DIALOG_INDICATOR_VARIANTS.corner;
    appendDialogIndicator(textHistorySettingsButton, { variant: DIALOG_INDICATOR_VARIANTS.corner });
    historyManagementRow.append(searchInput, clearHistoryButton, textHistorySettingsButton, searchStatus);
    historyDropdown = createRecentTextDropdown({
      label: t('ui.restoreRecentText'),
      leadingContent: historyManagementRow,
      onSelect: (entry) => {
        nextEditor.value = entry.text;
        liveStyleRanges = [];
        nextEditor._styleRanges = [];
        activeEditorStyles = getTextStyleSet(entry.styles || ctx.getTextStyle?.() || []);
        lastKnownText = nextEditor.value;
        applyEditorStyle(ctx);
        nextEditor.focus();
        nextEditor.setSelectionRange(nextEditor.value.length, nextEditor.value.length);
      },
    });
    historyDropdown.emptyMessage.textContent = t('ui.noRecentTextInMemory');
    const historyList = historyDropdown.element;
    historyList.dataset.tag = 'text-history-select';
    historyControls.append(historyList);
    // OK places the text explicitly (same commit as blur). It is a real button
    // so Tab reaches it directly from the textarea.
    const okButton = document.createElement('button');
    okButton.type = 'button';
    okButton.className = 'text-editor-ok';
    okButton.textContent = t('common.actions.ok');
    okButton.title = t('ui.textEditorOk');
    okButton.dataset.tag = 'text-editor-ok';
    okButton.setAttribute('aria-label', t('ui.textEditorOk'));
    toolbar.append(dragIndicator, historyControls, okButton);
    setHistoryToolbarVisibility(ctx.getTextHistoryToolbarVisible?.() !== false);

    const nextEditor = document.createElement('textarea');
    nextEditor.className = 'op-text-box';
    nextEditor.id = 'text-editor-input';
    nextEditor.name = 'text';
    nextEditor.setAttribute('aria-label', 'Text to draw');
    if (initialText) nextEditor.value = initialText;
    let editorDirectionMode = normalizeTextDirectionMode(
      ctx.getTextDirectionMode?.(),
      TEXT_DIRECTION_MODES.auto,
    );
    nextEditor.dir = editorDirectionMode;
    nextEditor.style.color = ctx.canvasManager.primaryColor;

    // Keep the textarea first so its top-left edge remains the exact text
    // anchor used before the history controls were added.
    shell.append(nextEditor, toolbar);
    editor = nextEditor;
    editorShell = shell;
    context = ctx;
    origin = point;
    editorBoxLeft = null;
    activeEditorStyles = getStyleSet(ctx);
    liveStyleRanges = [];
    lastKnownText = nextEditor.value;
    strokeStyleListener = () => applyEditorStyle(ctx);
    window.addEventListener('paint:text-stroke-style-change', strokeStyleListener);
    fontFamilyListener = () => applyEditorStyle(ctx);
    window.addEventListener(EVENTS.textFontFamilyChanged, fontFamilyListener);
    applyEditorStyle(ctx);
    renderHistoryOptions();

    const syncHistoryManagementLabels = () => {
      searchInput.placeholder = t('ui.searchRecentText');
      searchInput.setAttribute('aria-label', t('ui.searchRecentText'));
      historyDropdown.emptyMessage.textContent = t('ui.noRecentTextInMemory');
      clearHistoryButton.setAttribute('aria-label', t('ui.clearRecentTextHistory'));
      clearHistoryButton.title = t('ui.clearRecentTextHistory');
      textHistorySettingsButton.setAttribute('aria-label', t('ui.textHistoryLimit'));
      textHistorySettingsButton.title = t('ui.textHistoryLimit');
      appendDialogIndicator(clearHistoryButton, {
        variant: DIALOG_INDICATOR_VARIANTS.corner,
      });
      appendDialogIndicator(textHistorySettingsButton, {
        variant: DIALOG_INDICATOR_VARIANTS.corner,
      });
      searchStatus.textContent = searchInput.value.trim().length >= 2
        && historyDropdown.control.options.length === 0
        ? t('ui.noRecentTextMatches')
        : '';
      syncDirectionControls();
    };
    const syncSearchResults = () => {
      const matches = historyDropdown.setQuery(searchInput.value);
      searchStatus.textContent = searchInput.value.trim().length >= 2 && matches.length === 0
        ? t('ui.noRecentTextMatches')
        : '';
    };
    searchInput.addEventListener('input', syncSearchResults);
    textHistorySettingsButton.addEventListener('click', () => {
      if (typeof ctx.openTextHistorySettings !== 'function') return;
      settingsDialogOpening = true;
      try {
        ctx.openTextHistorySettings(textHistorySettingsButton);
      } catch (error) {
        settingsDialogOpening = false;
        throw error;
      }
    });
    historyLocaleListener = syncHistoryManagementLabels;
    document.documentElement.addEventListener('paint:locale-change', historyLocaleListener);
    clearHistoryButton.addEventListener('click', () => {
      void (async () => {
        clearHistoryConfirmationOpen = true;
        let confirmed = false;
        try {
          confirmed = await ctx.dialogService?.confirm?.({
            title: t('ui.clearRecentTextHistory'),
            message: t('ui.clearRecentTextHistoryConfirm'),
            confirmLabel: t('common.actions.clear'),
            cancelLabel: t('common.actions.cancel'),
            actionTag: 'clear-recent-text-history',
            danger: true,
          });
        } catch (error) {
          console.warn('Unable to confirm clearing recent text history:', error);
        } finally {
          clearHistoryConfirmationOpen = false;
        }
        if (!confirmed) {
          nextEditor.focus({ preventScroll: true });
          return;
        }
        ctx.textHistoryStore?.clear();
        searchInput.value = '';
        syncSearchResults();
        nextEditor.focus({ preventScroll: true });
      })();
    });
    okButton.addEventListener('click', () => {
      commit();
    });
    const syncHistoryEntries = () => {
      clearHistoryButton.disabled = renderHistoryOptions() === 0;
    };
    syncHistoryEntries();
    historyUnsubscribe = ctx.textHistoryStore?.subscribe(() => {
      syncHistoryEntries();
      syncSearchResults();
    }) || null;
    historyToolbarListener = (event) => setHistoryToolbarVisibility(event.detail?.visible !== false);
    window.addEventListener('paint:text-history-toolbar-change', historyToolbarListener);

    let dragState = null;
    let savedSelection = { start: 0, end: 0, direction: 'none' };
    const directionButton = document.createElement('button');
    directionButton.type = 'button';
    directionButton.className = 'text-editor-direction';
    directionButton.dataset.tag = 'text-editor-direction';
    const syncDirectionControls = () => {
      nextEditor.dir = editorDirectionMode;
      const direction = editorDirectionMode === TEXT_DIRECTION_MODES.auto
        ? resolveTextDirection(nextEditor.value)
        : editorDirectionMode;
      syncToolbarWidth(ctx);
      const directionLabel = direction === TEXT_DIRECTION_MODES.rtl
        ? t('ui.directionRtl')
        : t('ui.directionLtr');
      directionButton.textContent = direction === TEXT_DIRECTION_MODES.rtl ? 'RTL' : 'LTR';
      directionButton.title = directionLabel;
      directionButton.setAttribute('aria-label', `${t('ui.textDirection')}: ${directionLabel}`);
      if (editorDirectionMode === TEXT_DIRECTION_MODES.auto) {
        directionButton.setAttribute('aria-description', t('ui.directionAuto'));
      } else {
        directionButton.removeAttribute('aria-description');
      }
      directionButton.setAttribute('aria-pressed', String(editorDirectionMode !== TEXT_DIRECTION_MODES.auto));
    };
    const rememberSelection = () => {
      savedSelection = {
        start: nextEditor.selectionStart ?? nextEditor.value.length,
        end: nextEditor.selectionEnd ?? nextEditor.value.length,
        direction: nextEditor.selectionDirection || 'none',
      };
    };
    const applyEditorDirection = (mode) => {
      editorDirectionMode = normalizeTextDirectionMode(mode, editorDirectionMode);
      syncDirectionControls();
    };
    directionButton.addEventListener('click', () => {
      rememberSelection();
      const currentDirection = editorDirectionMode === TEXT_DIRECTION_MODES.auto
        ? resolveTextDirection(nextEditor.value)
        : editorDirectionMode;
      const nextMode = currentDirection === TEXT_DIRECTION_MODES.rtl
        ? TEXT_DIRECTION_MODES.ltr
        : TEXT_DIRECTION_MODES.rtl;
      if (typeof ctx.setTextDirectionMode === 'function') ctx.setTextDirectionMode(nextMode);
      else applyEditorDirection(nextMode);
      nextEditor.focus({ preventScroll: true });
      nextEditor.setSelectionRange(savedSelection.start, savedSelection.end, savedSelection.direction);
    });
    toolbar.insertBefore(directionButton, okButton);

    textStyleListener = (event) => {
      const style = event.detail?.style;
      if (!style) {
        applyEditorStyle(ctx);
        return;
      }
      const start = nextEditor.selectionStart ?? 0;
      const end = nextEditor.selectionEnd ?? start;
      if (end <= start) {
        activeEditorStyles = getTextStyleSet(event.detail?.styles || ctx.getTextStyle?.() || []);
        liveStyleRanges = setTextStyleForWholeObject({
          ranges: liveStyleRanges,
          style,
          textLength: nextEditor.value.length,
        });
      } else {
        liveStyleRanges = setTextStyleRange({
          ranges: liveStyleRanges,
          start,
          end,
          style,
          active: event.detail?.active === true,
          baseActive: activeEditorStyles?.has(style) === true,
          textLength: nextEditor.value.length,
        });
      }
      nextEditor._styleRanges = normalizeTextStyleRanges(liveStyleRanges, nextEditor.value.length);
      applyEditorStyle(ctx);
    };
    window.addEventListener('paint:text-style-change', textStyleListener);
    directionModeListener = (event) => {
      applyEditorDirection(event.detail?.mode ?? ctx.getTextDirectionMode?.());
    };
    window.addEventListener('paint:text-direction-mode-change', directionModeListener);

    const moveShell = (clientX, clientY) => {
      if (!dragState || !origin) return;
      const zoom = Math.max(0.01, Number(ctx.viewportManager.zoom || 100) / 100);
      origin = {
        x: dragState.origin.x + (clientX - dragState.clientX) / zoom,
        y: dragState.origin.y + (clientY - dragState.clientY) / zoom,
      };
      editorBoxLeft = dragState.editorBoxLeft + (clientX - dragState.clientX) / zoom;
      toolbarAnchorX = dragState.toolbarAnchorX + (clientX - dragState.clientX) / zoom;
      applyEditorStyle(ctx);
    };
    const endDrag = () => {
      dragState = null;
      toolbar.removeAttribute('aria-grabbed');
    };
    toolbar.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || event.target.closest('select, button, input')) return;
      event.preventDefault();
      dragState = {
        clientX: event.clientX,
        clientY: event.clientY,
        origin: { ...origin },
        editorBoxLeft,
        toolbarAnchorX,
      };
      toolbar.setAttribute('aria-grabbed', 'true');
      toolbar.setPointerCapture?.(event.pointerId);
    });
    toolbar.addEventListener('pointermove', (event) => moveShell(event.clientX, event.clientY));
    toolbar.addEventListener('pointerup', endDrag);
    toolbar.addEventListener('pointercancel', endDrag);
    toolbar.addEventListener('keydown', (event) => {
      const step = event.shiftKey ? 10 : 1;
      const deltas = {
        [KEYBOARD_KEYS.arrowLeft]: [-step, 0],
        [KEYBOARD_KEYS.arrowRight]: [step, 0],
        [KEYBOARD_KEYS.arrowUp]: [0, -step],
        [KEYBOARD_KEYS.arrowDown]: [0, step],
      };
      const delta = deltas[event.key];
      if (!delta || !origin) return;
      event.preventDefault();
      origin = { x: origin.x + delta[0], y: origin.y + delta[1] };
      editorBoxLeft += delta[0];
      toolbarAnchorX += delta[0];
      applyEditorStyle(ctx);
    });

    getEditorParent(ctx).appendChild(shell);
    applyEditorStyle(ctx);
    editorBoxLeft = getInitialEditorLeft(nextEditor, origin.x);
    toolbarAnchorX = editorBoxLeft;
    syncToolbarWidth(ctx);
    if (typeof ResizeObserver === 'function') {
      editorResizeObserver = new ResizeObserver(() => syncToolbarWidth(ctx));
      editorResizeObserver.observe(nextEditor);
    }
    nextEditor.focus();
    syncDirectionControls();
    if (initialText) nextEditor.setSelectionRange(nextEditor.value.length, nextEditor.value.length);
    nextEditor.addEventListener('input', () => {
      liveStyleRanges = rebaseTextStyleRanges({
        ranges: liveStyleRanges,
        previousText: lastKnownText,
        nextText: nextEditor.value,
      });
      lastKnownText = nextEditor.value;
      nextEditor._styleRanges = normalizeTextStyleRanges(liveStyleRanges, nextEditor.value.length);
      rememberSelection();
      syncDirectionControls();
    });
    nextEditor.addEventListener('select', rememberSelection);
    nextEditor.addEventListener('keydown', (event) => {
      event.stopPropagation();
      if (event.key === 'Escape') {
        event.preventDefault();
        cancel();
        return;
      }
      // Enter places the text by default (Shift+Enter always adds a new line).
      if (event.key === 'Enter' && !event.shiftKey && ctx.getTextEnterSaves?.() !== false) {
        event.preventDefault();
        commit();
      }
    });
    nextEditor.addEventListener('blur', () => {
      // Toolbar controls belong to this editing session. Defer the decision
      // until focus has moved so selecting/restoring text does not commit it.
      setTimeout(() => {
        if (!editor) return;
        if (settingsDialogOpening) {
          settingsDialogOpening = false;
          rememberSelection();
          return;
        }
        if (editorShell?.contains(document.activeElement)) return;
        if (clearHistoryConfirmationOpen || document.activeElement?.closest?.(
          '.text-tool-menu, .text-style-picker, #text-font-family-picker, #settings-dialog, #setting-text-direction-mode',
        )) {
          rememberSelection();
          return;
        }
        commit();
      }, 0);
    });
  };

  return {
    name: 'text',
    cursor: 'text',
    onDown(point, ctx) {
      if (editor) {
        // A canvas click is the explicit “apply and leave text mode” action.
        // Do not immediately open a second textarea at the click position;
        // that made the committed text appear missing and left the tool in
        // Text mode forever after the first blur.
        const committed = commit();
        if (committed && ctx.getTextSelectAfterDraw?.() === true) ctx.setActiveTool?.('select');
        return;
      }
      open(point, ctx);
    },
    onMove() {},
    onUp() {},
    // Clipboard text paste entry point: prefill a fresh editor at the
    // placement anchor, or append when an editor is already open.
    insertTextAt(text, point, ctx) {
      if (typeof text !== 'string' || !text.trim()) return;
      // Drop trailing line breaks so pasted text does not leave an empty caret line
      text = text.replace(/\n+$/, '');
      if (editor) {
        const previousText = editor.value;
        editor.value += text;
        liveStyleRanges = rebaseTextStyleRanges({
          ranges: liveStyleRanges,
          previousText,
          nextText: editor.value,
        });
        lastKnownText = editor.value;
        editor._styleRanges = normalizeTextStyleRanges(liveStyleRanges, editor.value.length);
        editor.focus();
        editor.setSelectionRange(editor.value.length, editor.value.length);
        return;
      }
      open(point, ctx, text);
    },
    onZoomChange(ctx) {
      if (!editor || context !== ctx) return;
      applyEditorStyle(ctx);
    },
    onDeactivate: commit,
  };
}
