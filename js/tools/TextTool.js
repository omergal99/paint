// js/tools/TextTool.js
// Functional text tool: the live editor is a DOM textarea and committed text
// metadata is rendered by TextLayerService. Layout values stay shared so the
// editor and committed layer keep the same font-size-dependent geometry.

import { EVENTS, KEYBOARD_KEYS } from '../core/constants.js';
import { hexToRgb } from '../utils/color.js';
import { t } from '../i18n/messages.js';
import { createRecentTextDropdown } from '../ui/RecentTextDropdown.js';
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

export const createTextTool = () => {
  let editor = null;
  let editorShell = null;
  let historyDropdown = null;
  let context = null;
  let origin = null;
  let activeEditorStyles = null;
  let liveStyleRanges = [];
  let lastKnownText = '';
  let historyUnsubscribe = null;
  let historyToolbarListener = null;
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
  };

  const applyEditorStyle = (ctx) => {
    if (!editor) return;

    syncToolbarWidth(ctx);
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
      editorShell.style.left = `${origin.x}px`;
      editorShell.style.top = `${origin.y + fontSize * TEXT_EDITOR_LAYOUT.topOffsetPercent / 100}px`;
    }
  };

  const renderHistoryOptions = () => {
    if (!historyDropdown || !context?.textHistoryStore) return;
    historyDropdown.setEntries(context.textHistoryStore.getAll());
  };

  const clearEditorReferences = () => {
    editorResizeObserver?.disconnect();
    historyUnsubscribe?.();
    if (historyToolbarListener) window.removeEventListener('paint:text-history-toolbar-change', historyToolbarListener);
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
    const anchor = origin;
    const text = activeEditor.value;
    const fontSize = getRenderSize(ctx);
    const styles = activeEditorStyles || getStyleSet(ctx);
    const direction = activeEditor.dir === TEXT_DIRECTION_MODES.auto
      ? resolveTextDirection(text)
      : activeEditor.dir;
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
      strokeWidth: styles.has('black-outline') ? (ctx.getTextStrokeWidth?.() || 1) : 0,
      strokeColor: ctx.getTextStrokeColor?.() || '#000000',
      zIndex: Date.now(),
      styleRanges,
    };
    const measured = measureTextObject({ context: canvasContext, object: draft });
    const textObject = ctx.textDocumentStore?.add({ ...draft, ...measured });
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
    const shell = document.createElement('div');
    shell.className = 'text-editor-shell';
    shell.style.left = `${point.x}px`;

    const toolbar = document.createElement('div');
    toolbar.className = 'text-editor-toolbar';
    toolbar.setAttribute('role', 'toolbar');
    toolbar.setAttribute('aria-label', 'Text editor controls');
    toolbar.tabIndex = 0;
    const setHistoryToolbarVisibility = (visible) => {
      const historyVisible = visible !== false;
      // Keep the toolbar shell in the DOM. It is also the drag handle for the
      // live editor, so hiding the element itself made the editor impossible
      // to reposition when recent-text controls were disabled.
      toolbar.hidden = false;
      toolbar.classList.toggle('is-empty', !historyVisible);
      toolbar.removeAttribute('aria-hidden');
      [historyControls, clearHistoryButton].forEach((control) => {
        control.hidden = !historyVisible;
      });
    };
    const historyControls = document.createElement('div');
    historyControls.className = 'text-history-controls';
    const historyLabel = document.createElement('span');
    historyLabel.className = 'text-editor-toolbar-label';
    historyLabel.id = 'text-history-label';
    historyLabel.textContent = t('ui.recentText');
    historyDropdown = createRecentTextDropdown({
      label: t('ui.restoreRecentText'),
      labelId: historyLabel.id,
      placeholder: t('ui.recentTextPlaceholder'),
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
    const clearHistoryButton = document.createElement('button');
    clearHistoryButton.type = 'button';
    clearHistoryButton.className = 'text-history-clear';
    clearHistoryButton.textContent = t('common.actions.clear');
    clearHistoryButton.setAttribute('aria-label', t('ui.clearRecentTextHistory'));
    // OK places the text explicitly (same commit as blur). It is a real button
    // so Tab reaches it directly from the textarea.
    const okButton = document.createElement('button');
    okButton.type = 'button';
    okButton.className = 'text-editor-ok';
    okButton.textContent = t('common.actions.ok');
    okButton.title = t('ui.textEditorOk');
    okButton.dataset.tag = 'text-editor-ok';
    okButton.setAttribute('aria-label', t('ui.textEditorOk'));
    historyControls.append(historyLabel, historyDropdown.element);
    toolbar.append(historyControls, clearHistoryButton, okButton);
    setHistoryToolbarVisibility(ctx.getTextHistoryToolbarVisible?.() !== false);

    const nextEditor = document.createElement('textarea');
    nextEditor.className = 'op-text-box';
    nextEditor.id = 'text-editor-input';
    nextEditor.name = 'text';
    nextEditor.setAttribute('aria-label', 'Text to draw');
    if (initialText) nextEditor.value = initialText;
    nextEditor.style.color = ctx.canvasManager.primaryColor;

    // Keep the textarea first so its top-left edge remains the exact text
    // anchor used before the history controls were added.
    shell.append(nextEditor, toolbar);
    editor = nextEditor;
    editorShell = shell;
    context = ctx;
    origin = point;
    activeEditorStyles = getStyleSet(ctx);
    liveStyleRanges = [];
    lastKnownText = nextEditor.value;
    strokeStyleListener = () => applyEditorStyle(ctx);
    window.addEventListener('paint:text-stroke-style-change', strokeStyleListener);
    fontFamilyListener = () => applyEditorStyle(ctx);
    window.addEventListener(EVENTS.textFontFamilyChanged, fontFamilyListener);
    applyEditorStyle(ctx);
    renderHistoryOptions();

    clearHistoryButton.addEventListener('click', () => {
      ctx.textHistoryStore?.clear();
      nextEditor.focus();
    });
    okButton.addEventListener('click', () => {
      commit();
    });
    historyUnsubscribe = ctx.textHistoryStore?.subscribe(renderHistoryOptions) || null;
    historyToolbarListener = (event) => setHistoryToolbarVisibility(event.detail?.visible !== false);
    window.addEventListener('paint:text-history-toolbar-change', historyToolbarListener);

    let dragState = null;
    let editorDirectionMode = normalizeTextDirectionMode(
      ctx.getTextDirectionMode?.(),
      TEXT_DIRECTION_MODES.auto,
    );
    let savedSelection = { start: 0, end: 0, direction: 'none' };
    const directionButton = document.createElement('button');
    directionButton.type = 'button';
    directionButton.className = 'text-editor-direction';
    directionButton.dataset.tag = 'text-editor-direction';
    const syncDirectionControls = () => {
      nextEditor.dir = editorDirectionMode;
      const directionLabel = editorDirectionMode === TEXT_DIRECTION_MODES.auto
        ? t('ui.directionAuto')
        : editorDirectionMode === TEXT_DIRECTION_MODES.rtl
          ? t('ui.directionRtl')
          : t('ui.directionLtr');
      directionButton.textContent = directionLabel;
      directionButton.setAttribute('aria-label', `${t('ui.textDirection')}: ${directionLabel}`);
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
      applyEditorDirection(currentDirection === TEXT_DIRECTION_MODES.rtl
        ? TEXT_DIRECTION_MODES.ltr
        : TEXT_DIRECTION_MODES.rtl);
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
      applyEditorStyle(ctx);
    };
    const endDrag = () => {
      dragState = null;
      toolbar.removeAttribute('aria-grabbed');
    };
    toolbar.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || event.target.closest('select, button, input')) return;
      event.preventDefault();
      dragState = { clientX: event.clientX, clientY: event.clientY, origin: { ...origin } };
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
      applyEditorStyle(ctx);
    });

    getEditorParent(ctx).appendChild(shell);
    applyEditorStyle(ctx);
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
        if (!editor || editorShell?.contains(document.activeElement)) return;
        if (document.activeElement?.closest?.(
          '.text-tool-menu, .text-style-picker, #text-font-family-picker, #text-direction-mode, #setting-text-direction-mode',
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
