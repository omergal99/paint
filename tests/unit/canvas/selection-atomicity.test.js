import quieterAssert from '../../helpers/quieter-assert.mjs';
const assert = quieterAssert;
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { APP_VERSION } from '../../../js/version.js';
import { RELEASE_NOTES } from '../../../js/releaseNotes.js';

const root = path.resolve(import.meta.dirname, '../../../');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

// Phase 8: selection and clipboard correctness.

test('an outside press while a shape lift is pending draws a new shape (W4-01b)', () => {
  // Regression: after select-after-draw lifted a shape, a press that started
  // outside the selection opened a throwaway marquee and needed a second press
  // to actually draw. The select tool now hands that in-flight gesture to the
  // shape tool so one press draws the next shape.
  const select = read('js/tools/SelectTool.js');
  assert.match(select, /ctx\.canvasManager\.floatingCanvas && ctx\._deferShapeToolReactivate === true/);
  assert.match(select, /ctx\.commitFloatingSelection\(\);/);
  assert.match(select, /ctx\.setActiveTool\?\.\(target\);/);
  assert.match(select, /shapeTool\?\.onDown\?\.\(point, ctx\);/);
  // The tool manager must be reachable so the freshly active tool can be found.
  // It is exposed as a lazy getter: `toolContext` is built *before* the
  // ToolManager exists, so an eager shorthand there would hit the temporal dead
  // zone and crash boot with "used before initialization".
  const mainSource = read('js/main.js');
  assert.match(mainSource, /get toolManager\(\) \{\s*return toolManager;\s*\},/);
  // Everything written before `const toolManager = ...` must not read it
  // eagerly (arrow bodies are fine; they resolve at call time).
  const contextZone = mainSource.slice(0, mainSource.indexOf('const toolManager ='));
  assert.doesNotMatch(contextZone, /^\ttoolManager,$/m,
    'an eager shorthand inside toolContext would run before ToolManager exists');
});

test('selection handles stay a fixed size on screen at every zoom level', () => {
  // The handles live inside #canvas-scale, which carries the zoom transform, so
  // they used to grow and shrink with the canvas. ViewportManager already
  // publishes `--zoom-inverse` (1 / zoom) on that element; a canvas size of
  // base/zoom therefore renders as a constant screen size.
  const css = read('css/styles.css');
  const viewport = read('js/canvas/ViewportManager.js');
  assert.match(viewport, /setProperty\('--zoom-inverse', String\(1 \/ scale\)\)/);

  const handles = css.slice(css.indexOf('.selection-handle {'));
  assert.match(handles, /transform: scale\(var\(--zoom-inverse, 1\)\)/);
  assert.match(handles, /transform-origin: center/);
  assert.doesNotMatch(handles, /translateZ\(0\)/);

  // The rotate handle sits in the same transformed box and needs the same fix.
  const rotate = css.slice(css.indexOf('.selection-rotate {'));
  assert.match(rotate, /transform: scale\(var\(--zoom-inverse, 1\)\)/);
});

test('the handles really are inside the zoom-transformed box', () => {
  // Guards the premise of the fix: if the markup ever moves the handles out of
  // #canvas-scale the inverse zoom would shrink them instead of normalising.
  const html = read('index.html');
  const scaleOpen = html.indexOf('<div class="canvas-scale" id="canvas-scale"');
  const scaleClose = html.indexOf('/canvas-scale -->');
  const firstHandle = html.indexOf('data-selection-handle="nw"');
  const rotateHandle = html.indexOf('id="selection-rotate"');
  assert.ok(scaleOpen > -1 && scaleClose > scaleOpen);
  assert.ok(firstHandle > scaleOpen && firstHandle < scaleClose);
  assert.ok(rotateHandle > scaleOpen && rotateHandle < scaleClose);
});

test('selection handle offsets follow the configured size and distinguish bounds from floats', () => {
  const overlay = read('js/app/selectionOverlayController.js');
  const css = read('css/styles.css');
  assert.match(overlay, /--selection-handle-size/);
  assert.match(overlay, /\? size : 9\) \/ 2/);
  const resize = overlay.slice(overlay.indexOf('const bindSelectionHandles ='));
  assert.match(resize, /if \(wholeCanvas\)[\s\S]*?canvasManager\.resample\(\{ source: originalSource, width: w, height: h \}\)/);
  assert.match(resize, /const originalCanvasRect = wholeCanvas[\s\S]*?canvasManager\.canvas\?\.getBoundingClientRect\?\.\(\)/);
  assert.match(resize, /positionStageAtAnchor\(w, h\)/);
  assert.match(resize, /else if \(originalFloating\) \{\s*canvasManager\.floatingCanvas = scaleCanvas\(originalFloating, w, h\)/);
  assert.match(resize, /historyManager\?\.beginTransaction\?\.\(\)/);
  assert.match(resize, /historyManager\?\.commitTransaction\?\.\(\)/);
  assert.match(resize, /path: fitPathToBounds\(original\.path, original, nextBounds\)/);
  assert.match(resize, /setSelection\(\{[\s\S]*?\}, \{ preview: true \}\)/);
  assert.match(css, /\.selection-handle\s*\{[\s\S]*?width: var\(--selection-handle-size/);
});

test('a selection move records one atomic history entry, not a half-applied step', () => {
  const history = read('js/history/HistoryManager.js');
  const select = read('js/tools/SelectTool.js');
  const main = read('js/main.js');

  // Lifting the region opens a transaction instead of pushing a step that only
  // captures the hole, not the move.
  assert.match(history, /beginTransaction\(\) \{/);
  assert.match(history, /commitTransaction\(\) \{/);
  assert.match(history, /abortTransaction\(\) \{/);
  assert.match(history, /const captured = this\.snapshot\(\{ force: true \}\);/);
  assert.match(select, /ctx\.historyManager\.beginTransaction\(\);/);
  assert.match(select, /setTransactionChanged\?\.\(Boolean\(dx \|\| dy\)\)/);
  assert.doesNotMatch(select, /ctx\.historyManager\.snapshot\(\);/);

  // The entry is recorded when the selection is committed, not at pointerdown.
  const commit = main.slice(main.indexOf('const commitFloatingSelection ='), main.indexOf('const commitFloatingSelection =') + 900);
  assert.match(commit, /historyManager\.commitTransaction\(\);/);
});

test('undo finalizes the floating selection before restoring pixels', () => {
  // Finalizing the float commits its pending atomic transaction before undo
  // captures redo and restores the pre-lift pixels.
  const history = read('js/history/HistoryManager.js');
  const main = read('js/main.js');
  assert.match(history, /this\.onBeforeRestore\?\.\(\);/);
  assert.match(main, /historyManager\.onBeforeRestore = \(\) => \{\s*toolManager\.cancelActiveGesture\(\);\s*commitFloatingSelection\(\);/);
  assert.match(main, /historyManager\.commitTransaction\(\);/);

  const discard = main.slice(main.indexOf('const discardFloatingSelection ='));
  assert.match(discard.slice(0, 400), /historyManager\.abortTransaction\(\);/);
});

test('redo snapshots selection metadata before floating pixels are finalized', () => {
  const history = read('js/history/HistoryManager.js');
  for (const method of ['async _undoNow()', 'async _redoNow()']) {
    const body = history.slice(history.indexOf(method), history.indexOf('\n  }', history.indexOf(method)) + 4);
    assert.match(body, /const stateBeforeFinalizing = this\.captureState\?\.\(\);[\s\S]*this\.onBeforeRestore\?\.\(\);/);
    assert.match(body, /state: stateBeforeFinalizing/);
  }
});

test('undo settles an open transaction before the empty-stack guard', () => {
  // The transaction's "before" entry is held outside the undo stack, so it must
  // be committed first or an in-flight move would be silently dropped.
  const history = read('js/history/HistoryManager.js');
  const guard = history.slice(history.indexOf('async _undoNow()'), history.indexOf('async _undoNow()') + 500);
  const commitAt = guard.indexOf('this.commitTransaction();');
  const stackAt = guard.indexOf('this.undoStack.length === 0');
  assert.ok(commitAt > -1, '_undoNow must settle an open transaction');
  assert.ok(stackAt > -1);
  assert.ok(commitAt < stackAt, 'the transaction must commit before the empty-stack guard');
});

test('the selection frame paints differently while selecting and when active', () => {
  // Two states driven by the *gesture*, not by the size of the region: the frame
  // must stay in the "selecting" colour for the whole marquee drag, otherwise
  // "Selection outline color" shows for about one frame and looks broken.
  const overlay = read('js/app/selectionOverlayController.js');
  const appearance = read('js/services/selection/selectionAppearance.js');
  const css = read('css/styles.css');

  assert.match(overlay, /active: Boolean\(canvasManager\.floatingCanvas\)/);
  assert.doesNotMatch(overlay, /active: isActiveSelection\(\)/);

  // Two distinct colours, thicker stroke when active.
  assert.match(appearance, /activeOutlineColor/);
  assert.match(appearance, /strokeStyle = active \? appearance\.activeOutlineColor : appearance\.outlineColor/);
  assert.match(appearance, /activeOutlineWidth: 2/);

  // Both are overridable from Settings through CSS custom properties.
  assert.match(css, /--selection-outline-color:/);
  assert.match(css, /--selection-outline-active-color:/);
});

test('frame-free selection preview is shared by the Selection menu and sidebar', () => {
  const main = read('js/main.js');
  const overlay = read('js/app/selectionOverlayController.js');
  const appearance = read('js/services/selection/selectionAppearance.js');
  const panel = read('js/services/selection/selectionPropertiesPanel.js');

  // The sidebar and Selection menu share one setting contract.
  assert.match(panel, /id="setting-selection-preview"/);
  const html = read('index.html');
  assert.match(html, /id="selection-preview-toggle" data-selection-preview-toggle/);
  assert.match(panel, /data-selection-preview-toggle/);
  assert.match(appearance, /if \(!context \|\| !region \|\| !region\.w \|\| !region\.h \|\| preview\) return false;/);
  assert.match(overlay, /preview: isPreviewActive\(\)/);
  // Handles, rotate and the frame all hide while previewing.
  assert.match(overlay, /const hidden = isPreviewActive\(\) \|\| !isToolActive\(\)/);
  assert.match(main, /document\.querySelector\('\[data-selection-preview-toggle\]'\)\?\.checked === true/);
  assert.match(main, /selectionPreviewWithoutFrame:/);
});

test('the clipboard service owns copy, cut and paste for every trigger', () => {
  const service = read('js/services/clipboard/clipboardService.js');
  const main = read('js/main.js');

  // Native events, the only path that works without a permission prompt.
  assert.match(service, /addEventListener\('paste', handlePaste\)/);
  assert.match(service, /addEventListener\('copy', handleCopy\)/);
  assert.match(service, /addEventListener\('cut', handleCut\)/);
  // Focus decides ownership: a text field keeps its own clipboard behaviour.
  assert.match(service, /if \(isEditableTarget\(event\.target\)\) return;/);
  // One listener per event, and main.js only wires the service up.
  assert.match(main, /clipboardService\.attach\(\);/);
  assert.doesNotMatch(main, /addEventListener\('paste'/);
  assert.doesNotMatch(main, /addEventListener\('copy'/);
  // Ribbon buttons and custom bindings use the same service.
  assert.match(main, /\[SHORTCUT_ACTIONS\.paste\]: \(\) => clipboardService\.paste\(\)/);
  assert.match(main, /\[SHORTCUT_ACTIONS\.copy\]: \(\) => clipboardService\.copy\(\)/);
  assert.match(main, /\[SHORTCUT_ACTIONS\.cut\]: \(\) => clipboardService\.cut\(\)/);
  assert.match(main, /paste: \(\) => commandRegistry\.execute\(\{ action: SHORTCUT_ACTIONS\.paste \}\)/);
  assert.match(main, /clipboardService\.destroy\(\);/);
});

test('clicking inside a selection does not flash the background fill', () => {
  // Lifting the region fills it with the background colour, but the overlay was
  // only repainted on the next pointermove - so the region showed white between
  // pointerdown and the first move. The lift now repaints immediately.
  const select = read('js/tools/SelectTool.js');
  const lift = select.slice(select.indexOf('if (!ctx.canvasManager.floatingCanvas)'));
  assert.match(lift.slice(0, 700), /fillRegion\(selection, ctx\.canvasManager\.backgroundColor\);/);
  assert.match(lift.slice(0, 700), /ctx\.setSelection\(\{ \.\.\.selection \}\);/);
});

test('selection appearance controls are translated, not hard-coded English', () => {
  // The controls moved from Settings to the Image sidebar mirror, which builds
  // them from one template - so the markup is asserted on the module, not on
  // a copy that can drift inside index.html.
  const panel = read('js/services/selection/selectionPropertiesPanel.js');
  const messages = read('js/i18n/messages.js');
  const html = read('index.html');
  for (const key of ['ui.selectionHandleSize', 'ui.selectionOutlineColor', 'ui.selectionActiveColor', 'ui.selectionPreview', 'ui.selectionReset']) {
    assert.ok(panel.includes(`data-i18n="${key}"`), `selection panel must reference ${key}`);
    assert.ok(messages.includes(key.split('.')[1]), `messages.js must define ${key}`);
  }
  // Not duplicated in Settings ▸ General any more.
  assert.doesNotMatch(html, /setting-selection-handle-size/);

  const settings = read('js/services/selection/selectionSettings.js');
  assert.match(settings, /applyCssVariable/);
  assert.match(panel, /data-css-var="--selection-outline-color"/);
  assert.match(panel, /id="setting-selection-preview"/);
  // Numeric badge + reset are part of the same panel.
  assert.match(panel, /id="selection-handle-size-value"/);
  assert.match(panel, /id="setting-selection-reset"/);
  // Delegated, not per-element: the Image mirror mounts lazily, so listeners
  // bound at start would never reach the slider.
  assert.match(settings, /documentRef\?\.addEventListener\('input', handleControlInput\)/);
  assert.match(settings, /target\?\.matches\?\.\('\[data-css-var\]'\)/);
  assert.match(settings, /SELECTION_APPEARANCE_DEFAULTS/);
});

test('the image mirror mounts the selection properties panel', () => {
  const mirror = read('js/ui/mirrors/imageMirror.js');
  assert.match(mirror, /id: 'selection-properties'/);
  assert.match(mirror, /host\.append\(buildSelectionPropertiesPanel\(\)\.node\)/);
  assert.match(mirror, /import \{ buildSelectionPropertiesPanel \}/);
});

test('the live preview reads the same variables the canvas overlay uses', () => {
  // If the preview kept its own copy of the colours it would drift from the
  // real selection frame; both must read the CSS custom properties.
  const preview = read('js/services/selection/selectionPreview.js');
  for (const variable of ['--selection-handle-size', '--selection-outline-color', '--selection-outline-active-color']) {
    assert.ok(preview.includes(variable), `preview must read ${variable}`);
  }
  const css = read('css/styles.css');
  assert.match(css, /\.selection-preview-sample-frame \{[\s\S]*?var\(--selection-outline-color/);
  assert.match(css, /\.selection-preview-sample-active \{[\s\S]*?var\(--selection-outline-active-color/);
});

test('the marquee reports that the user is still defining the area', () => {
  const select = read('js/tools/SelectTool.js');
  const main = read('js/main.js');
  const statusBar = read('js/ui/StatusBar.js');
  assert.match(select, /ctx\.setMarqueeStatus\?\.\(true\)/);
  assert.match(select, /ctx\.setMarqueeStatus\?\.\(false\)/);
  // The status slot always shows the real measurement. A transient hint could be
  // left on screen when a pointerup is missed, hiding the selection size.
  assert.match(main, /statusBar\.setSelection\(region\);/);
  assert.ok(!main.includes('statusBar.setMarqueeSelecting?.(true)'),
    'the marquee hint must not take over the selection slot');
});

test('frame-free selection preview remains separate from the canvas overlay', () => {
  // The overlay keeps a single unambiguous affordance (rotate); preview is
  // available from the Selection menu and the Image sidebar properties.
  const html = read('index.html');
  const overlay = html.slice(html.indexOf('class="selection-overlay-actions"'));
  assert.ok(overlay.includes('id="selection-rotate"'));
  assert.ok(!overlay.includes('data-selection-preview-toggle'), 'no canvas preview button');
  const main = read('js/main.js');
  const overlayController = read('js/app/selectionOverlayController.js');
  assert.doesNotMatch(main, /selectionPreviewButton/);
  assert.match(main, /const isSelectionPreviewEnabled = \(\) =>\s*document\.querySelector\('\[data-selection-preview-toggle\]'\)\?\.checked === true;/);
  // Preview still hides the frame and every handle.
  assert.match(overlayController, /const hidden = isPreviewActive\(\) \|\|/);
});

test('the selection overlay carries the rotate handle', () => {
  const html = read('index.html');
  const start = html.indexOf('class="selection-overlay-actions"');
  assert.ok(start > -1, 'the overlay actions wrapper must exist');
  const wrapper = html.slice(start, html.indexOf('</div>', start));
  assert.ok(wrapper.includes('id="selection-rotate"'));
});

test('an unchanged transaction records nothing instead of a no-op undo step', () => {
  // A click that lifts and drops a selection in the same place produces
  // identical pixels. Recording that would add a history entry where Ctrl+Z
  // appears to do nothing - exactly the "flaky undo" symptom.
  const history = read('js/history/HistoryManager.js');
  const commit = history.slice(history.indexOf('  commitTransaction() {'));
  assert.match(commit.slice(0, 800), /sig && sig === transaction\.signature/);
  assert.match(commit.slice(0, 800), /this\._releaseEntry\(transaction\.entry\);/);
  assert.match(commit.slice(0, 800), /return false;/);
});

test('transactions do not nest and disposing one keeps the stack usable', () => {
  const history = read('js/history/HistoryManager.js');
  const begin = history.slice(history.indexOf('  beginTransaction() {'));
  // A second begin commits the first, so a lost pointerup cannot leak an entry.
  assert.match(begin.slice(0, 400), /if \(this\._transaction\) this\.commitTransaction\(\);/);
  const abort = history.slice(history.indexOf('  abortTransaction() {'));
  assert.match(abort.slice(0, 400), /_releaseEntry\(transaction\.entry\)/);
  assert.match(history, /get hasOpenTransaction\(\)/);
});

test('discarding a floating selection abandons its pending entry', () => {
  // Discard is what Escape and "click outside" do. The pixels of the lift must
  // not stay on the undo stack, or the next Ctrl+Z restores a state the user
  // never actually made.
  const main = read('js/main.js');
  const discard = main.slice(main.indexOf('const discardFloatingSelection ='));
  assert.match(discard.slice(0, 400), /historyManager\.abortTransaction\(\);/);
});

test('redo is reachable again after a discarded selection', () => {
  // Clearing the redo stack is part of taking a new action; the transaction API
  // must keep doing it or redo silently dies after every move.
  const history = read('js/history/HistoryManager.js');
  const commit = history.slice(history.indexOf('  commitTransaction() {'));
  assert.match(commit.slice(0, 900), /this\._clearRedoStack\(\);/);
  assert.match(commit.slice(0, 900), /this\._trimToLimits\(\);/);
});

test('the release gate fails when the shipped version has no release notes', () => {
  // The bug this prevents: bumping package.json and shipping yesterday's notes.
  const gate = read('scripts/release-notes-check.mjs');
  assert.match(gate, /newest\.version !== APP_VERSION/);
  assert.match(gate, /No release notes entry for shipping version/);
  assert.match(gate, /unreleased/i);
  assert.match(gate, /non-empty English string/);
  // ...and it must actually run as part of the release gate.
  const release = read('scripts/release-check.mjs');
  assert.match(release, /release-notes-check\.mjs/);
});

test('the status slot always reports the selection size', () => {
  // Two regressions came from the same "Selecting..." hint: releasing the pointer
  // blanked the slot, and a missed pointerup left it stuck, so an existing
  // selection showed no size at all. The label is now owned by setSelection.
  const main = read('js/main.js');
  const marker = 'const setSelection =';
  const block = main.slice(main.indexOf(marker), main.indexOf(marker) + 1400);
  assert.match(block, /statusBar\.setSelection\(region\);/);
  assert.ok(!/setMarqueeSelecting/.test(block), 'the slot must not be taken over by the marquee hint');
});

test('release notes history is preserved, newest first', () => {
  // Regression: the 1.7.0 entry was `version: APP_VERSION`, so bumping to 1.8.0
  // relabelled it and 1.7.0's notes vanished from About.
  const versions = RELEASE_NOTES.map((entry) => entry.version);
  assert.ok(versions.includes('1.7.0'), '1.7.0 must remain in the history');
  assert.ok(versions.includes('1.9.1'), '1.9.1 must remain in the history');
  assert.ok(versions.includes('1.8.0'), 'the October 1.8.0 release must remain in the history');
  assert.ok(versions.includes('1.6.1'));
  assert.equal(RELEASE_NOTES.find((entry) => entry.version === '1.8.0')?.date, '2026-10-02');
  assert.equal(new Set(versions).size, versions.length, 'no version may appear twice');
  // Strictly descending, comparing patch numbers too (1.6.1 > 1.6.0).
  const toParts = (v) => v.split('.').map(Number);
  const compare = (a, b) => {
    const left = toParts(a);
    const right = toParts(b);
    for (let i = 0; i < 3; i += 1) {
      const diff = (left[i] || 0) - (right[i] || 0);
      if (diff !== 0) return diff;
    }
    return 0;
  };
  for (let i = 1; i < versions.length; i += 1) {
    assert.ok(compare(versions[i - 1], versions[i]) > 0,
      `history must be newest first: ${versions[i - 1]} then ${versions[i]}`);
  }
  // Release notes are plain English strings and never depend on locale catalogs.
  for (const entry of RELEASE_NOTES) {
    assert.ok(Array.isArray(entry.highlights) && entry.highlights.length > 0);
    for (const highlight of entry.highlights) {
      assert.equal(typeof highlight, 'string');
      assert.ok(highlight.trim(), `${entry.version}: no release note may be blank`);
    }
  }
  assert.equal(RELEASE_NOTES[0].date, '2026-11-28');
  assert.match(read('js/app/aboutPanel.js'), /li\.textContent = highlight/);
  assert.doesNotMatch(read('js/i18n/messages.js'), /releaseNotes:\s*\{\s*v/);
  for (const locale of ['ar', 'de', 'es', 'fr', 'he', 'ja', 'pt-br']) {
    assert.doesNotMatch(
      read(`js/i18n/catalogs/${locale}.js`),
      /releaseNotes\.(?:v\d|unreleased)/,
      `${locale} does not duplicate English release-note copy`,
    );
  }
});

test('the release gate refuses a rewritten history', () => {
  const gate = read('scripts/release-notes-check.mjs');
  assert.match(gate, /Duplicate release note entry/);
  assert.match(gate, /are not newest-first/);
  assert.match(gate, /release note highlight must be a non-empty English string/);
});

test('the text editor shell previews at true canvas scale, chrome stays fixed', () => {
  // Regression: a zoom-inverse transform on `.text-editor-shell` made the editor
  // render text at screen size `fontSize` while the canvas renders it at
  // `fontSize * zoom`, so the preview and the result stopped lining up at any
  // zoom other than 100%. The shell must scale WITH the canvas; only chrome is
  // normalised.
  const css = read('css/styles.css');
  const shell = css.slice(css.indexOf('.text-editor-shell {'), css.indexOf('.text-editor-shell > .text-editor-resize {'));
  assert.ok(!/transform:\s*scale\(var\(--zoom-inverse/.test(shell),
    'the editor shell must not be zoom-inverted: it is a preview of canvas output');
  // The toolbar remains constrained to the zoomed editor width. The recent
  // text control fills its row; its popup may be wider than the trigger.
  assert.match(css, /\.text-editor-toolbar \{[\s\S]{0,900}?transform: scale\(var\(--zoom-inverse, 1\)\)/);
  assert.match(css, /\.text-editor-toolbar \{[\s\S]{0,120}?position: absolute;[\s\S]{0,100}?top: 100%;/);
  assert.match(css, /\.text-editor-toolbar \{[\s\S]{0,500}?width: 100%;/);
  assert.match(css, /\.text-history-select \{[\s\S]{0,240}?flex: 0 1 auto;[\s\S]{0,180}?width: 100%;[\s\S]{0,100}?min-width: 0;/);
  assert.match(css, /\.persistent-dropdown-options \{[\s\S]{0,300}?width: max\(100%, 280px\);[\s\S]{0,100}?max-width: min\(360px, calc\(100vw - 24px\)\);/);
  const textTool = read('js/tools/TextTool.js');
  assert.match(textTool, /toolbar\.style\.width = `\$\{editor\.offsetWidth \* zoom\}px`/);
  assert.match(textTool, /new ResizeObserver\(\(\) => syncToolbarWidth\(ctx\)\)/);
  // ViewportManager must actually publish the variable it consumes.
  assert.match(read('js/canvas/ViewportManager.js'), /setProperty\('--zoom-inverse', String\(1 \/ scale\)\)/);
});

test('text commit anchors to the canvas-space origin, not the scaled DOM rect', () => {
  // The commit path must use `origin` (image pixels). Reading a
  // getBoundingClientRect would mix the viewport zoom and the shell's own
  // transform into the placement maths.
  const textTool = read('js/tools/TextTool.js');
  const commit = textTool.slice(textTool.indexOf('const commit = ()'), textTool.indexOf('const open = ('));
  assert.match(commit, /const anchor = origin;/);
  assert.match(commit, /x: anchor\.x,/);
  assert.match(commit, /y: anchor\.y \+ canvasTextOffset,/);
  assert.doesNotMatch(commit, /getBoundingClientRect/);
});

test('open dropdown toggles are visibly pressed', () => {
  // ActionMenuController already publishes aria-expanded, so one rule covers the
  // whole app; without it an open menu looked identical to a hovered button.
  const css = read('css/styles.css');
  assert.match(css, /\.rbtn\[aria-expanded="true"\][\s\S]{0,400}?box-shadow: inset 0 -2px 0 var\(--w10-accent\)/);
  assert.match(css, /\.rbtn\[aria-expanded="true"\]:hover/);
  assert.match(css, /\.rbtn\[aria-expanded="true"\] \.menu-arrow[\s\S]{0,120}?rotate\(180deg\)/);
  assert.match(read('js/ui/ActionMenuController.js'), /setAttribute\('aria-expanded', String\(shouldOpen\)\)/);
});

test('the selection preview sample fits a collapsed sidebar', () => {
  const css = read('css/styles.css');
  const sample = css.slice(css.indexOf('.selection-preview-sample {'));
  assert.match(sample.slice(0, 200), /width: 100px/);
  assert.match(sample.slice(0, 200), /max-width: 100%/);
});

test('idle and active outline colours are independent settings', () => {
  // Regression report: changing "Selection outline color" appeared to do nothing
  // because the active colour was bound to the same control.
  const panel = read('js/services/selection/selectionPropertiesPanel.js');
  assert.match(panel, /data-css-var="--selection-outline-color"/);
  assert.match(panel, /data-css-var="--selection-outline-active-color"/);
  // Distinct ids, so one control cannot overwrite the other.
  assert.match(panel, /id="setting-selection-outline-color"/);
  assert.match(panel, /id="setting-selection-active-color"/);
  const settings = read('js/services/selection/selectionSettings.js');
  assert.match(settings, /'--selection-outline-color': '#0078d4'/);
  assert.match(settings, /'--selection-outline-active-color': '#0b3d91'/);
});

test('interactive drag-rotation uses the injected tool accessor', () => {
  // Regression: `onPointerDown` read a bare `activeToolName`, which does not exist
  // in canvasTransforms, so every pointerdown on the rotate handle threw
  // ReferenceError and drag-rotation was dead. The click path never read it,
  // which is why clicking still looked like it worked.
  const transforms = read('js/app/canvasTransforms.js');
  const onPointerDown = transforms.slice(
    transforms.indexOf('const onPointerDown ='),
    transforms.indexOf('const onPointerDown =') + 600,
  );
  assert.match(onPointerDown, /getActiveToolName\(\) !== 'select'/);
  // Strip comments first: the explanation above names the very identifier the
  // negative check looks for.
  const onPointerDownCode = onPointerDown.split('\n').filter((line) => !line.trim().startsWith('//')).join('\n');
  assert.doesNotMatch(onPointerDownCode, /\bactiveToolName\b/);

  // The accessor must actually be declared as a dependency and supplied.
  assert.match(transforms, /getActiveToolName,/);
  assert.match(read('js/main.js'), /getActiveToolName: \(\) => activeToolName,/);

  // The drag must listen on window for move/up, or a cursor drag cannot rotate.
  assert.match(transforms, /window\.addEventListener\('pointermove', onMove\)/);
  assert.match(transforms, /window\.addEventListener\('pointerup', onUp, \{ once: true \}\)/);
  assert.match(transforms, /clientToImage\(moveEvent\.clientX, moveEvent\.clientY\)/);
});

test('every undo trigger routes through one runUndo/runRedo pair', () => {
  // The ribbon button, the History sidebar buttons and Ctrl+Z must share one
  // implementation, otherwise they drift and one of them silently stops undoing.
  // `runUndo` also discards a floating selection first, which is what makes a
  // selection move reversible instead of a no-op.
  const main = read('js/main.js');
  assert.match(main, /const runUndo = \(\) => \{\s*return historyManager\.undo\(\);\s*\}/);
  assert.match(main, /const runRedo = \(\) => \{\s*return historyManager\.redo\(\);\s*\}/);
  assert.match(main, /\[SHORTCUT_ACTIONS\.undo\]: runUndo/);
  assert.match(main, /\[SHORTCUT_ACTIONS\.redo\]: runRedo/);
  const html = read('index.html');
  assert.match(html, /id="btn-undo"[^>]*data-action="undo"/);
  assert.match(html, /id="btn-redo"[^>]*data-action="redo"/);
  assert.match(html, /id="history-undo-btn"[^>]*data-action="undo"/);
  assert.match(html, /id="history-redo-btn"[^>]*data-action="redo"/);
  assert.match(main, /createActionDispatcher\(\{\s*commandRegistry,\s*root: document\.body,?\s*\}\)/);
  assert.match(read('js/ui/ActionDispatcher.js'), /commandRegistry\.execute\(\{ action, event \}\)/);
});

test('selection handles centre on their point at any configured size', () => {
  // Regression: the offset was hardcoded to 4 (half of the 9px default), so
  // growing the handle in Settings shifted every affordance by half the growth.
  const overlay = read('js/app/selectionOverlayController.js');
  assert.match(overlay, /getPropertyValue\('--selection-handle-size'\)/);
  assert.match(overlay, /handle\.style\.left = `\$\{x - half\}px`;/);
  assert.match(overlay, /handle\.style\.top = `\$\{y - half\}px`;/);
  assert.doesNotMatch(overlay, /handle\.style\.left = `\$\{x - 4\}px`;/);
  // The handle scales about its own centre, so the layout half-size is correct
  // and must not be divided by zoom as well.
  assert.match(read('css/styles.css'), /\.selection-handle \{[\s\S]{0,900}?transform-origin: center/);
});

test('unambiguous dates are zero-padded to DD/MMM/YYYY', () => {
  // Regression: the day was rendered unpadded ("2/Oct/2026"), so release notes
  // and session rows did not share one width. `pad2` existed but was unused.
  assert.match(read('js/utils/datetime.js'), /pad2\(date\.getDate\(\)\)/);
  assert.doesNotMatch(read('js/utils/datetime.js'), /\$\{date\.getDate\(\)\}/);
  // Every stored release date must be a full ISO day so the renderer formats it.
  for (const entry of RELEASE_NOTES) {
    assert.match(entry.date, /^\d{4}-\d{2}-\d{2}$/, `${entry.version} needs a full ISO date`);
  }
});

test('the newest release note describes the shipping version', () => {
  // Reads the real modules, not a regex over source: this is the same check the
  // release gate runs, so a mismatch here is a mismatch in CI too.
  assert.equal(RELEASE_NOTES[0].version, APP_VERSION);
  assert.ok(!/unreleased/i.test(RELEASE_NOTES[0].version));
  assert.ok(RELEASE_NOTES[0].highlights.length > 0);
  assert.match(read('js/releaseNotes.js'), /version: APP_VERSION,[\s\S]*date: '2026-11-28'/);
});

test('disposing releases an open transaction instead of leaking its entry', () => {
  const history = read('js/history/HistoryManager.js');
  const dispose = history.slice(history.indexOf('  dispose() {'));
  assert.match(dispose.slice(0, 700), /_releaseEntry\(this\._transaction\?\.entry\)/);
  assert.match(dispose.slice(0, 700), /this\._transaction = null;/);
});