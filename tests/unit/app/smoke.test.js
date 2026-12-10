import quieterAssert from '../../helpers/quieter-assert.mjs';
const assert = quieterAssert;
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const root = path.resolve(import.meta.dirname, '../../../');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

const html = read('index.html');
const main = read('js/main.js');
const sidebar = read('js/ui/Sidebar.js');
const historyPanel = read('js/ui/HistoryPanel.js');
const settingsDialog = read('js/ui/SettingsDialog.js');
const app = read('js/app.js');
const serviceWorker = read('sw.js');
const responsiveStyle = read('css/progressive.css');
const constants = read('js/core/constants.js');

test('Crop menu owns Remove Background', () => {
  const cropMenuStart = html.indexOf('id="btn-crop-menu"');
  const cropMenuEnd = html.indexOf('</div>', html.indexOf('aria-label="Crop"'));
  const cropMenu = html.slice(cropMenuStart, cropMenuEnd);

  assert.ok(cropMenu.includes('id="btn-crop"'));
  assert.match(cropMenu, /id="btn-crop"[^>]*data-requires-selection/);
	assert.ok(cropMenu.includes('id="btn-remove-bg"'));
	assert.match(cropMenu, /Remove Background/);
	assert.match(cropMenu, /aria-haspopup="dialog"/);
	assert.match(cropMenu, /id="btn-crop"[^>]*disabled/);
  assert.equal((html.match(/id="btn-remove-bg"/g) || []).length, 1);
  assert.ok(!/<button[^>]*class="[^"]*rbtn[^\"]*"[^>]*id="btn-remove-bg"/.test(html));
});
test('crop commits floating selections through the shared history transition', () => {
	const fileActions = read('js/app/fileActions.js');
	const crop = fileActions.slice(fileActions.indexOf('const crop = () =>'));
	assert.match(crop, /if \(canvasManager\.floatingCanvas\) commitFloatingSelection\(\);/);
	assert.doesNotMatch(crop, /commitFloatingPixels\(sel\)/);
	assert.match(crop, /historyManager\.snapshot\(\);[\s\S]*canvasManager\.extractRegion\(sel\)/);
	assert.match(crop, /if \(!canvasManager\.loadFromSource\(region\)\) \{[\s\S]*setSelection\(sel\);[\s\S]*return false;/);
});
test('Workspace strip has explicit management and split controls', () => {
	assert.doesNotMatch(html, /id="workspace-strip"|class="workspace-strip"/);
	assert.match(main, /const workspaceStripRoot =/);
	assert.match(main, /id = "workspace-tab-bar"/);
	assert.doesNotMatch(html, /workspace-split-toolbar/);
	assert.match(main, /workspace-split-view/);
	assert.match(html, /id="btn-manage-workspace"/);
	assert.match(html, /id="btn-toggle-split-view"/);
	assert.match(html, /id="workspace-manager-dialog"/);
	assert.match(main, /createTabBar/);
	assert.match(main, /createSplitView/);
});
test('First-use help follows the Color Inspector in the ribbon DOM order', () => {
	const inspector = html.indexOf('<div class="color-inspector" id="color-inspector">');
	const help = html.indexOf('id="first-use-help-button"');
	const headerEnd = html.indexOf('</header>', inspector);
	assert.ok(inspector >= 0 && inspector < help && help < headerEnd);
	assert.match(html.slice(html.lastIndexOf('<section', help), help), /class="ribbon-group ribbon-group-help"/);
	assert.match(html.slice(help, help + 240), /data-i18n="ui\.firstUseHelp"/);
});
test('About stats use one shared loading status and resolve their values', () => {
	const aboutStart = html.indexOf('data-settings-panel="about"');
	const aboutEnd = html.indexOf('data-settings-panel="release"');
	const about = html.slice(aboutStart, aboutEnd);
	assert.match(about, /id="about-loading-state"[^>]*data-i18n="ui\.loading"/);
	assert.doesNotMatch(about, /<dd[^>]*>Loading/);
	assert.equal((about.match(/data-i18n="ui\.loading"/g) || []).length, 1);
	assert.match(read('js/app/aboutPanel.js'), /const loading = document\.getElementById\('about-loading-state'\)/);
	assert.match(read('js/app/aboutPanel.js'), /finally \{[\s\S]*loading\.hidden = true/);
	// The debug delay lives in the shared loading service; app.js consumes it.
	assert.match(app, /getDebugLoadingDelay/);
	assert.match(app, /RIBBON_STARTUP_MASK_DELAY_MS/);
	assert.match(read('js/core/initAppLoadingService.js'), /params\.get\('debugLoading'\)/);
	const loadingService = read('js/core/initAppLoadingService.js');
	assert.match(loadingService, /const DEBUG_LOADING_STAGES = Object\.freeze\(\[1, 2, 3\]\)/);
	assert.match(loadingService, /const DEBUG_LOADING_MAX_MS = 120000/);
	assert.match(loadingService, /Math\.min\(DEBUG_LOADING_MAX_MS, Math\.max\(0/);
});
test('More tools are rendered from one localized menu definition and retain source icons', () => {
	const toolbar = read('js/ui/Toolbar.js');
	assert.match(toolbar, /const TOOL_MENU_ITEMS = Object\.freeze/);
	assert.match(toolbar, /_renderToolMenu\(\)/);
	assert.match(toolbar, /source\?\.querySelector\('svg'\)\?\.cloneNode\(true\)/);
	assert.match(toolbar, /labelElement\.dataset\.i18n = labelKey/);
	assert.match(toolbar, /tool: 'pan', labelKey: 'ui\.handPan'/);
	assert.doesNotMatch(html, /class="rbtn small tool-menu-item tool-btn"/);
	assert.match(html, /id="btn-tools-menu"[^>]*aria-haspopup="menu" aria-expanded="false"/);
	const loadingMask = html.match(/<div class="ribbon-loading-mask"[^>]*>([\s\S]*?)<\/div>/)?.[1] || '';
	assert.match(html, /class="ribbon-loading-mask"[^>]*role="status" aria-live="polite"/);
	assert.match(loadingMask, /class="ribbon-loading-spinner" aria-hidden="true"/);
	assert.match(loadingMask, /class="ribbon-loading-label" data-i18n="ui.loadingHeader">Loading header…<\/span>/);
	assert.ok(
		loadingMask.indexOf('ribbon-loading-spinner') < loadingMask.indexOf('ribbon-loading-label'),
		'the spinner precedes the localized loading label in DOM order',
	);
	assert.match(read('css/styles.css'), /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.ribbon-loading-spinner/);
	// Menu actions keep icons and their text together; shortcuts share the
	// remaining inline space instead of using a physical-side offset.
	const menuController = read('js/ui/ActionMenuController.js');
	assert.match(menuController, /groupMenuItemIconLabels/);
	assert.match(menuController, /group\.append\(icon, label\)/);
	assert.match(read('css/styles.css'), /\.menu-shortcut\s*\{[\s\S]*margin-inline-start:\s*auto/);
	assert.match(html, /id="btn-new"[\s\S]*stroke="currentColor"[\s\S]*data-i18n="common\.actions\.new"/);
	// Paste uses the shared sprite (SSOT) instead of an inlined copy of the path.
	assert.match(html, /<symbol[^>]*id="icon-paste"[\s\S]*?stroke="currentColor"/);
	assert.match(html, /id="btn-paste"[\s\S]*?href="#icon-paste"[\s\S]*?data-i18n="common\.actions\.paste"/);
	assert.match(html, /id="btn-open"[\s\S]*data-i18n="ribbon\.file\.openImage"/);
});
test('Clipboard, resize, and fill controls use clear line icons', () => {
	const copy = html.match(/<button[^>]*id="btn-copy"[\s\S]*?<\/button>/)?.[0] || '';
	const resize = html.match(/<button[^>]*id="btn-canvas-size"[\s\S]*?<\/button>/)?.[0] || '';
	const fill = html.match(/<button[^>]*data-tool="fill"[^>]*data-tag="tool-fill"[\s\S]*?<\/button>/)?.[0] || '';
	assert.match(html, /<symbol[^>]*id="icon-copy"[\s\S]*?stroke="currentColor"[\s\S]*?<rect[^>]+fill="none"/);
	assert.match(copy, /<use[^>]+href="#icon-copy"/);
	assert.match(resize, /stroke-linejoin="round"/);
	assert.match(resize, /M14 6V3h3/);
	assert.match(fill, /stroke-linecap="round"/);
	assert.match(fill, /M4 7\.5 8\.5 3/);
});
test('Image action submenus expose consistent icons and translated labels', () => {
	const imageMenuStart = html.indexOf('class="action-menu-items image-more-menu-items"');
	const imageMenuEnd = html.indexOf('<div class="ribbon-group-title">Image</div>');
	const imageMenu = html.slice(imageMenuStart, imageMenuEnd);
	const quickResize = html.match(/<button[^>]*id="btn-resize-quick"[\s\S]*?<\/button>/)?.[0] || '';
	assert.match(quickResize, /data-tag="btn-resize-quick"/);
	assert.match(quickResize, /data-i18n="ribbon\.image\.resize"/);
	assert.match(quickResize, /data-i18n-attr="title:ui\.resizeCanvas"/);
	assert.match(quickResize, /data-dialog-opener/);
	assert.ok(html.indexOf('id="btn-resize-quick"') < html.indexOf('id="btn-image-more"'));
	assert.match(read('js/ui/Toolbar.js'), /getElementById\('btn-resize-quick'\)[\s\S]*handlers\.openResizeDialog\(\)/);
	assert.doesNotMatch(read('js/ui/DialogIndicator.js'), /'btn-resize-quick'/);
	assert.match(imageMenu, /id="btn-crop-menu"[\s\S]*<svg class="icon size4"/);
	assert.match(imageMenu, /id="btn-crop"[\s\S]*data-i18n="ribbon\.image\.cropToSelection"/);
	assert.match(imageMenu, /id="btn-rotate"[\s\S]*<svg class="icon size4"/);
	assert.match(imageMenu, /id="btn-rotate-90"[\s\S]*data-i18n="ui\.rotate90"/);
	assert.match(imageMenu, /id="btn-rotate-free"[\s\S]*data-i18n="ui\.freeRotate"/);
	assert.match(imageMenu, /id="btn-flip"[\s\S]*<svg class="icon size4"/);
	assert.match(imageMenu, /id="btn-flip-horizontal"[\s\S]*data-i18n="ui\.flipHorizontal"/);
	assert.match(imageMenu, /id="btn-flip-vertical"[\s\S]*data-i18n="ui\.flipVertical"/);
	assert.match(imageMenu, /id="btn-canvas-size"[\s\S]*data-i18n="ribbon\.image\.resize"/);
	assert.match(imageMenu, /id="btn-canvas-size"[^>]*data-i18n-attr="title:ui\.resizeCanvas"/);
	assert.match(read('js/ui/DialogIndicator.js'), /'btn-canvas-size'/);
	assert.match(read('css/styles.css'), /\.submenu-label\s*\{[\s\S]*gap:\s*5px/);
	assert.match(read('css/styles.css'), /\.submenu-arrow\s*\{[\s\S]*margin-inline-start:\s*auto/);
	assert.match(html, /data-tag="tool-select"[\s\S]*<path\s+d="M3\.5 7V4\.5/);
});

test('resize scale presets are grouped with the scale field and zoom has a 100% midpoint', () => {
	const resizeDialog = html.slice(html.indexOf('id="resize-dialog"'), html.indexOf('id="settings-dialog"'));
	assert.match(resizeDialog, /id="resize-width"[^>]*aria-describedby="resize-summary"/);
	assert.match(resizeDialog, /id="resize-height"[^>]*aria-describedby="resize-summary"/);
	assert.ok(resizeDialog.indexOf('id="resize-percent"') < resizeDialog.indexOf('data-resize-scale="50"'));
	assert.match(resizeDialog, /class="resize-scale-row"[\s\S]*id="resize-percent"[\s\S]*class="resize-scale-presets"/);
	assert.doesNotMatch(resizeDialog.slice(0, resizeDialog.indexOf('class="resize-presets"')), /resize-scale-presets/);
	assert.match(html, /id="zoom-slider"[^>]*min="0" max="1000" step="5" value="500"/);
	assert.match(read('js/canvas/ViewportManager.js'), /aria-valuetext', `\$\{this\.zoom\}%`/);
	assert.match(read('css/styles.css'), /\.zoom-controls input\[type="range"\]\s*\{[\s\S]*width:\s*170px/);
});

test('zoom controls provide a localized direct return to actual size', () => {
	const zoomReset = html.match(/<button[^>]*id="zoom-reset"[\s\S]*?<\/button>/)?.[0] || '';
	assert.match(zoomReset, /\shidden(?:\s|>)/, 'the 100% reset button is opt-in');
	assert.match(zoomReset, /data-i18n-attr="title:ui\.zoomTo100,aria-label:ui\.zoomTo100"/);
	assert.match(zoomReset, /data-i18n="ui\.zoom100">100%/);
	assert.match(html, /id="setting-show-zoom-reset"/);
	assert.match(read('js/app/settingsHydration.js'), /zoomReset\.hidden = saved\.showZoomReset !== true/);
	assert.match(main, /showZoomReset: showZoomResetCheckbox\?\.checked === true/);
	assert.match(read('js/canvas/ViewportManager.js'), /_onZoomReset = \(\) => this\.setZoom\(100\)/);
	assert.match(read('js/canvas/ViewportManager.js'), /zoomResetBtn\?\.addEventListener\('click', this\._onZoomReset\)/);
});

test('status feedback is announced accessibly and its controller is disposable', () => {
	assert.match(html, /id="status-flash"[^>]*role="status"[\s\S]*aria-live="polite"[\s\S]*aria-atomic="true"/);
	assert.match(html, /data-settings-tab="footer"[^>]*data-i18n="ui\.tabFooter"/);
	assert.match(html, /id="setting-status-flash-duration"/);
	assert.match(html, /id="setting-show-status-pointer"/);
	assert.match(html, /id="setting-show-status-selection"/);
	assert.match(html, /id="setting-show-zoom-slider"/);
	assert.match(html, /data-i18n-rich-text="ui\.showZoomSlider"[\s\S]*Show zoom slider/);
	assert.match(html, /data-i18n-rich-text="ui\.showStatusSelection"[\s\S]*Show selection size/);
	assert.match(html, /id="settings-context-menu"[\s\S]*data-settings-context-action="settings"/);
	assert.doesNotMatch(html.match(/<div class="action-menu settings-context-menu" id="settings-context-menu"[\s\S]*?<\/div>\s*<\/div>/)?.[0] || '', /data-settings-context-action="footer"/);
	assert.match(html, /id="footer-context-menu"[\s\S]*data-settings-context-action="footer"/);
	assert.doesNotMatch(html, /id="settings-dialog-context-menu"/);
	assert.match(read('js/ui/StatusBar.js'), /if \(zoomSliderEl\) zoomSliderEl\.hidden = !zoomSliderVisible/);
	const statusBar = read('js/ui/StatusBar.js');
	assert.match(statusBar, /eventTarget\?\.addEventListener\?\.\('paint:locale-change', refresh\)/);
	assert.match(statusBar, /eventTarget\?\.removeEventListener\?\.\('paint:locale-change', refresh\)/);
	assert.match(statusBar, /const clearFlash = \(expectedMessage\) =>/);
	assert.match(statusBar, /const destroy = \(\) =>/);
	assert.match(main, /statusBar\.destroy\(\)/);
});

test('dialog-opening actions use semantic data-tags and the shared indicator', () => {
  const indicator = read('js/ui/DialogIndicator.js');
  const styles = read('css/styles.css');
  const actionMenus = read('js/ui/ActionMenuController.js');
  [
    'btn-canvas-size', 'btn-manage-workspace', 'btn-remove-bg',
    'btn-adjustments', 'btn-rotate-free', 'brush-open-studio',
    'history-clear-btn', 'settings-history-clear', 'settings-reset',
    'settings-clear-data', 'history-settings-link', 'ai-connect-button',
  ].forEach((tag) => {
    assert.match(indicator, new RegExp(`'${tag}'`));
    assert.match(html, new RegExp(`data-tag="${tag}"`));
  });
  assert.match(html, /id="btn-resize-quick"[^>]*data-tag="btn-resize-quick"/);
  assert.match(html, /id="btn-resize-quick"[^>]*data-dialog-opener/);
  assert.match(html, /id="btn-resize-quick"[^>]*data-dialog-indicator="corner"/);
  assert.match(html, /id="btn-new"[^>]*data-dialog-indicator="corner"/);
  assert.match(html, /id="btn-settings"[^>]*data-dialog-indicator="corner"/);
  assert.match(html, /id="custom-actions-manage"[^>]*data-dialog-indicator="corner"/);
  assert.doesNotMatch(indicator, /'btn-resize-quick'/);
  assert.doesNotMatch(html, /data-dialog-action/);
  assert.doesNotMatch(indicator, /btn-new|btn-settings/);
  // The glyph itself lives in the shared icon registry, sized for menus.
  assert.match(read('js/ui/icons/dialogArrow.js'), /viewBox="0 0 24 24"/);
  assert.match(read('js/ui/icons/dialogArrow.js'), /width="14" height="14"/);
  assert.match(indicator, /getIconHtml\('dialogArrow'(?:,\s*\w+)?\)/);
  assert.match(styles, /\.dialog-arrow-icon\s*\{[\s\S]*flex-shrink: 0/);
  assert.doesNotMatch(styles.match(/\.dialog-arrow-icon\s*\{[^}]*\}/)?.[0] || '', /margin/);
  assert.match(styles, /html\[dir="rtl"\] \.dialog-arrow-icon[\s\S]*transform: scaleX\(-1\)/);
  assert.match(actionMenus, /\.action-menu-items\.brush-tool-menu-items input\[type="range"\]/);
  assert.doesNotMatch(html, /data-tag="[^"]*\d[^"]*"/);
  assert.match(read('js/ui/BrushStudioPanel.js'), /finishPresetRename/);
  assert.match(read('js/ui/RibbonMirror.js'), /paint:mirror-tabs/);
  assert.doesNotMatch(read('js/ui/mirrors/toolsMirror.js'), /target: 'btn-settings'/);
  assert.match(html, /data-tag="brush-open-studio"[^>]*data-brush-open-studio/);
});
test('Save is owned by File More actions', () => {
	const save = html.match(/<button[^>]*id="btn-save"[\s\S]*?<\/button>/)?.[0] || '';
	assert.match(save, /role="menuitem"/);
	assert.match(save, /<svg class="icon"/);
	assert.doesNotMatch(html.slice(html.indexOf('class="rbtn-stack"'), html.indexOf('id="btn-file-more"')), /id="btn-save"/);
});
test('Background removal is a cancellable preview workflow', () => {
  const controller = read('js/background/BackgroundRemovalController.js');
  const fileActions = read('js/app/fileActions.js');
  const transforms = read('js/app/canvasTransforms.js');
  assert.match(html, /id="background-removal-dialog"/);
  assert.match(html, /id="background-removal-preview"/);
	assert.match(html, /id="background-removal-progress"/);
	assert.match(html, /id="background-removal-mode"/);
	assert.match(html, /value="soft-edge"/);
	assert.match(html, /id="background-removal-tolerance"/);
	assert.match(html, /id="background-removal-softness"/);
	assert.match(html, /id="background-removal-color"/);
	assert.match(html, /id="background-removal-sample"/);
	assert.match(html, /id="background-removal-preview-button"/);
	assert.match(html, /background-removal-progress-row/);
	assert.match(html, /id="background-removal-keep"/);
	assert.match(html, /id="background-removal-remove"/);
	assert.match(html, /id="background-removal-expand"/);
	assert.match(read('js/background/BackgroundMaskEditor.js'), /setPointerCapture/);
	assert.match(read('js/background/BackgroundMaskEditor.js'), /stopPropagation/);
	assert.match(main, /createBackgroundRemovalService/);
  assert.match(transforms, /backgroundRemovalController\.open/);
  assert.match(main, /historyManager\.snapshot\(\{ force: true \}\)/);
  assert.match(controller, /controller\?\.signal\.aborted/);
	assert.match(controller, /urlApi\?\.revokeObjectURL/);
	assert.match(fileActions, /target === 'floating'/);
});
test('Open menu owns Open and Import options', () => {
  const openMenuStart = html.indexOf('id="btn-open-menu"');
  const openMenuEnd = html.indexOf('</div>', html.indexOf('aria-label="Open options"'));
  const openMenu = html.slice(openMenuStart, openMenuEnd);

  assert.ok(openMenu.includes('id="btn-open"'));
  assert.ok(openMenu.includes('id="btn-import"'));
  assert.equal((html.match(/id="btn-import"/g) || []).length, 1);
  assert.ok(!/<button[^>]*class="[^\"]*rbtn[^\\\"]*"[^>]*id="btn-import"/.test(html));
  assert.match(openMenu, /<svg class="icon"/);
});

test('file picker is single, hidden, and not rendered as a native control', () => {
  assert.equal((html.match(/id="file-input"/g) || []).length, 1);
  assert.match(html, /<input[^>]*id="file-input"[^>]*\shidden(?:\s|>)/);
  assert.match(read('css/progressive.css'), /#file-input\s*\{[^}]*display:\s*none\s*!important/s);
});

test('History controls expose save and clear actions', () => {
  const controls = html.match(/<div class="history-controls">([\s\S]*?)<\/div>\s*<div class="history-grid"/);
  assert.ok(controls, 'History controls markup is missing');
  assert.match(controls[1], /id="history-save-current-btn"/);
  assert.match(controls[1], /id="history-clear-btn"/);
  assert.match(sidebar, /this\.saveToHistoryBtn\.addEventListener\('click'/);
});

test('Ribbon settings cannot expose menu actions as standalone controls', () => {
  assert.match(sidebar, /filter\(\(btn\) => btn\.id !== 'btn-remove-bg' && !btn\.closest\('\.action-menu-items'\)\)/);
});

test('telemetry does not log every dropped frame', () => {
  assert.doesNotMatch(app, /console\.warn\(.*frame-drop/);
  assert.match(read('js/telemetry.js'), /frame-drop-summary/);
});

test('Text font size is driven by the shared Shapes size-select (no separate dropdown)', () => {
  // The dedicated font dropdown was removed - the Shapes size-select is the
  // single size control for both brush/line width and the text tool.
  assert.equal((html.match(/id="font-size"/g) || []).length, 0);
  assert.equal((html.match(/id="custom-font-size"/g) || []).length, 0);
  assert.equal((html.match(/id="line-size"/g) || []).length, 1);
  assert.equal((html.match(/id="custom-line-size"/g) || []).length, 1);
  // The shared control feeds BOTH the line width and the font size.
  assert.match(read('js/ui/Toolbar.js'), /_bindLineSize\(setLineWidth, setFontSize\)/);
  assert.match(read('js/ui/Toolbar.js'), /setLineWidth\(size\);\s*setFontSize\(size\)/s);
  assert.match(main, /getFontSize:\s*\(\)\s*=>\s*currentFontSize/);
});

test('Text editing keeps recent textarea history separate from deferred object editing', () => {
	const textTool = read('js/tools/TextTool.js');
	const historyStore = read('js/document/TextHistoryStore.js');
	assert.match(historyStore, /export const createTextHistoryStore/);
	assert.match(historyStore, /maxTextHistoryEntries/);
	assert.match(textTool, /className = 'text-editor-shell'/);
	assert.match(textTool, /createRecentTextDropdown/);
	assert.match(read('js/ui/RecentTextDropdown.js'), /wrapperId: 'text-history-select'/);
	assert.match(read('js/ui/RecentTextDropdown.js'), /triggerId: 'text-history-select-trigger'/);
	assert.match(read('js/ui/RecentTextDropdown.js'), /name = 'textHistorySelect'/);
	assert.match(read('js/ui/RecentTextDropdown.js'), /option\.title = entry\.text/);
	assert.match(textTool, /textHistoryStore\?\.record/);
	assert.match(textTool, /textHistoryStore\?\.clear/);
	assert.match(main, /textHistoryStore/);
});

test('Settings and text controls expose the refined layout and accessible fields', () => {
	const css = read('css/styles.css');
	const textTool = read('js/tools/TextTool.js');
	assert.match(html, /class="settings-footer settings-footer-nav"/);
	assert.match(html, /class="settings-general-options"/);
	assert.match(html, /class="settings-field ribbon-position-row"/);
	assert.match(css, /dialog h3\s*\{[^}]*margin:\s*0 0 6px/s);
	assert.match(css, /\.settings-footer-nav\s*\{[^}]*grid-column:\s*1/);
	assert.match(css, /\.settings-footer-nav\s*\{[^}]*border-top:\s*1px solid var\(--w10-border\)/s);
	assert.match(css, /\.settings-general-options\s*\{[^}]*grid-template-columns:\s*repeat\(2/s);
	assert.match(css, /\.ribbon-setting-row\s*\{[^}]*display:\s*grid/s);
	assert.match(css, /\.ribbon-settings-list\s*\{[^}]*display:\s*grid/s);
	assert.match(html, /id="btn-text-menu"/);
	assert.match(html, /id="text-select-after-draw"/);
	assert.doesNotMatch(html, /id="text-select-after-draw"[^>]*disabled/);
	assert.match(html, /id="primary-alpha"/);
	assert.match(html, /id="secondary-alpha"/);
	assert.match(read('js/ui/ColorPalette.js'), /color-palette-context-menu|Palette color actions/);
	assert.match(read('js/tools/FreehandTools.js'), /globalAlpha/);
	assert.match(read('js/tools/FillTool.js'), /secondaryAlpha|primaryAlpha/);
	assert.match(read('js/tools/ShapeTool.js'), /outlineAlpha|fillAlpha/);
	assert.match(read('js/tools/TextTool.js'), /primaryAlpha/);
	assert.match(textTool, /nextEditor\.id = 'text-editor-input'/);
	assert.match(textTool, /nextEditor\.name = 'text'/);
	assert.match(textTool, /shell\.append\(nextEditor, toolbar\)/);
	assert.match(textTool, /toolbar\.addEventListener\('pointerdown'/);
	assert.match(read('js/ui/Toolbar.js'), /paint:text-history-toolbar-change/);
	assert.match(read('js/ui/Toolbar.js'), /_applyRememberedStyle\(\{ restoreColor: true \}\)/);
	assert.match(read('js/ui/Toolbar.js'), /Foregound color\/alpha are global picker state|Foreground color\/alpha are global picker state/);
	assert.match(read('js/ui/TextSelectionOverlay.js'), /text-object-focus-layer/);
	assert.match(textTool, /getTextSelectAfterDraw/);
	assert.match(textTool, /if \(text\.trim\(\)\.length === 0\) return false/);
	assert.match(textTool, /const committed = commit\(\);[\s\S]*if \(committed && ctx\.getTextSelectAfterDraw/);
	assert.match(main, /selectTextObject/);
});

test('Standalone named functions use arrow constants', () => {
	const files = [];
	const collect = (dir) => {
		for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
			const relative = path.join(dir, entry.name);
			if (entry.isDirectory()) collect(relative);
			else if (entry.name.endsWith('.js')) files.push(relative);
		}
	};
	['js', 'tests', 'scripts'].forEach(collect);
	files.forEach((file) => {
		assert.doesNotMatch(read(file), /^\s*(?:export\s+)?(?:async\s+)?function\s+[A-Za-z_$]/m, file);
	});
});

test('Keyboard paste defers to the native paste event for macOS support', () => {
  // The clipboard service now owns the native listener, so copy/cut/paste behave
  // the same from the keyboard and from the ribbon buttons.
  const service = read('js/services/clipboard/clipboardService.js');
  assert.match(service, /documentRef\?\.addEventListener\('paste', handlePaste\)/);
  assert.match(service, /documentRef\?\.addEventListener\('copy', handleCopy\)/);
  assert.match(service, /documentRef\?\.addEventListener\('cut', handleCut\)/);
  assert.match(main, /clipboardService\.attach\(\);/);
  assert.doesNotMatch(main, /document\.addEventListener\("paste"/,
    'the native paste listener must have one owner');
  const shortcutBlock = main.match(/window\.addEventListener\('keydown'[\s\S]*?\n\}\);\n/)?.[0] || '';
  assert.ok(!/case 'v':[\s\S]*clipboardManager\.paste\(\)/.test(shortcutBlock),
    'Cmd+V must not route through navigator.clipboard.read()');
  assert.match(read('js/clipboard/ClipboardManager.js'), /_pngBlobFromCanvas/,
    'Copy must encode the PNG synchronously to keep the Safari user gesture alive');
});

test('Sidebar groups mirror the File, Clipboard, and Image ribbon sections', () => {
  const fileMirror = read('js/ui/mirrors/fileMirror.js');
  const clipboardMirror = read('js/ui/mirrors/clipboardMirror.js');
  const imageMirror = read('js/ui/mirrors/imageMirror.js');
  const ribbonMirror = read('js/ui/RibbonMirror.js');
  assert.match(sidebar, /fileMirrorDescriptor/);
  assert.match(sidebar, /clipboardMirrorDescriptor/);
  assert.match(sidebar, /imageMirrorDescriptor/);
  // Mirror actions click the ribbon control itself - no duplicated handlers.
  assert.match(fileMirror, /target: 'btn-new'/);
  assert.match(clipboardMirror, /target: 'btn-paste'/);
  assert.match(imageMirror, /target: 'btn-image-more'/);
  assert.match(ribbonMirror, /dataset\.sourceTag = sourceTag/);
  assert.match(ribbonMirror, /findSource\(item\)\?\.click\(\)/);
  assert.match(ribbonMirror, /sidebar-mirror/);
});

test('History tab exposes undo/redo, one concise preferences row, and event-driven state', () => {
  const historyManager = read('js/history/HistoryManager.js');
  const historyPanel = read('js/ui/HistoryPanel.js');
  // The undo/redo row lives inside .history-controls next to the preferences.
  assert.match(html, /class="history-undo-row"[\s\S]*?id="history-undo-btn"[\s\S]*?id="history-redo-btn"/);
  assert.match(html, /id="history-undo-btn"[^>]*data-i18n="common\.actions\.undo"[^>]*disabled/);
  assert.match(html, /id="history-redo-btn"[^>]*data-i18n="common\.actions\.redo"[^>]*disabled/);
  // One row: Auto-save <state> · Save limit <n> · Open (shortened labels).
  const preferences = html.match(/<div class="history-preferences"[\s\S]*?<\/div>/);
  assert.ok(preferences, 'history-preferences row is missing');
  const preferencesInner = preferences[0].replace(/^<div[^>]*>/, '');
  assert.equal((preferencesInner.match(/<div/g) || []).length, 0, 'preferences must be a single row, not stacked divs');
  assert.match(preferences[0], /data-i18n="ui\.autoSaveLabel"/);
  assert.match(preferences[0], /data-i18n="ui\.saveLimitLabel"/);
  assert.match(preferences[0], /data-i18n="ui\.openHistorySettings"/);
  assert.doesNotMatch(preferences[0], />Open History Settings</, 'the long Open label is replaced, not duplicated');
  assert.match(read('css/styles.css'), /\.history-preferences\s*\{\s*display: flex;/);
  assert.match(read('css/styles.css'), /\.history-undo-row\s*\{/);
  // One undo/redo path: ribbon handlers, the History tab, and the keyboard.
  assert.match(main, /const runUndo = \(\) => \{\s*return historyManager\.undo\(\);/);
  assert.match(main, /const runRedo = \(\) => \{\s*return historyManager\.redo\(\);/);
  assert.match(main, /\[SHORTCUT_ACTIONS\.undo\]: runUndo/);
  assert.match(html, /id="history-undo-btn"[^>]*data-action="undo"/);
  assert.match(html, /id="history-redo-btn"[^>]*data-action="redo"/);
  assert.match(main, /createActionDispatcher\(\{\s*commandRegistry,\s*root: document\.body,?\s*\}\)/);
  // State flows through one event, so no surface polls.
  assert.match(historyManager, /EVENTS\.historyChanged/);
  assert.match(main, /window\.addEventListener\(EVENTS\.historyChanged/);
  assert.match(main, /sidebar\.syncHistoryControls\(canUndo, canRedo\)/);
  assert.match(sidebar, /syncHistoryControls\(canUndo, canRedo\)/);
  // Deep links: Extras -> History / Session / Preferences with focus return.
  assert.match(sidebar, /openHistoryView\(view, \{ trigger = null \}/);
  assert.match(sidebar, /historyPanel\?\.focusActiveView\?\.\(\)/);
  assert.match(sidebar, /const trigger = this\._returnFocusTo;[\s\S]*?target\?\.focus\?\.\(\)/);
  assert.match(sidebar, /: document\.getElementById\('btn-history-panel'\);/);
  assert.match(historyPanel, /focusActiveView/);
  assert.match(read('js/ui/mirrors/extrasMirror.js'), /openHistoryPreferences\?\.\(button\)/);
  assert.doesNotMatch(read('js/i18n/messages.js'), /mirrorHistoryEntriesNote/, 'the step-03 disabled-note key is removed');
});

test('Sidebar groups mirror the Tools, Shapes, Colors, Extras, and History ribbon sections', () => {
  const toolsMirror = read('js/ui/mirrors/toolsMirror.js');
  const shapesMirror = read('js/ui/mirrors/shapesMirror.js');
  const colorsMirror = read('js/ui/mirrors/colorsMirror.js');
  const extrasMirror = read('js/ui/mirrors/extrasMirror.js');
  const historyMirror = read('js/ui/mirrors/historyMirror.js');
  const ribbonMirror = read('js/ui/RibbonMirror.js');
  const constants = read('js/core/constants.js');
  // One descriptor table covers every ribbon group; the legacy title-string
  // group builder was removed in step-03 (consumers migrate with it).
  ['tools', 'shapes', 'colors', 'extras', 'history'].forEach((key) => {
    assert.match(sidebar, new RegExp(`${key}MirrorDescriptor`, 'i'));
  });
  assert.match(sidebar, /MIRROR_DESCRIPTORS/);
  assert.match(sidebar, /openGroupSettings\(groupSection, \{ remember = true \} = \{\}\)/);
  assert.doesNotMatch(sidebar, /showGroupSettings/, 'step-03 removes the legacy group builder');
  assert.match(main, /sidebar\.openGroupSettings\(groupSection\)/);
  assert.doesNotMatch(main, /showGroupSettings/);
  // Mirror actions still click the ribbon control; data-tag targets cover
  // controls without ids (tools, fill modes).
  assert.match(toolsMirror, /'tool-pencil', 'tool-brush'/);
  assert.match(toolsMirror, /'fillmode-outline', 'fillmode-outline-fill', 'fillmode-fill'/);
  assert.match(toolsMirror, /kind: 'action', targetTag/);
  assert.match(ribbonMirror, /item\.targetTag/);
  // Tools mirror is tabbed (Drawing / state-backed Brush controls).
  assert.match(toolsMirror, /layout: 'tabs'/);
  assert.match(ribbonMirror, /'role', 'tablist'/);
  assert.match(ribbonMirror, /aria-selected/);
  assert.match(toolsMirror, /ui\.mirrorAdvanced/);
  assert.match(toolsMirror, /createBrushStudioPanel/);
  // Shapes: search over translated names + favorites persisted in SettingsStore.
  assert.match(shapesMirror, /matchShapeQuery/);
  assert.match(shapesMirror, /favoriteShapes/);
  assert.match(shapesMirror, /initRibbonShapeFavorites/);
  assert.match(constants, /favoriteShapes: \[\]/);
  assert.match(read('js/app/settingsStore.js'), /favoriteShapes: \(value\)/);
  assert.match(main, /configureShapesFavorites\(settingsStore\)/);
  assert.match(main, /initRibbonShapeFavorites\(\)/);
  // Colors: alpha writes the ribbon input (one source) and the inspector
  // follows the shared foreground event.
  assert.match(colorsMirror, /primary-alpha/);
  assert.match(colorsMirror, /dispatchEvent\(new Event\('input'/);
  assert.match(main, /paint:primary-color-change[\s\S]{0,400}colorInspector\.show/);
  // Extras: History entries are real deep links (step-04), not disabled stubs.
  assert.doesNotMatch(extrasMirror, /button\.disabled = true/);
  assert.match(extrasMirror, /sidebar-mirror-history-preferences/);
  // History mirror mirrors disabled undo/redo through sync().
  assert.match(historyMirror, /target: 'btn-undo'/);
  assert.match(sidebar, /syncRibbonMirror\(\)/);
  assert.match(main, /sidebar\.syncRibbonMirror\(\)/);
});

test('Text-only clipboard paste activates the text tool with the pasted text', () => {
  const clipboard = read('js/clipboard/ClipboardManager.js');
  const textTool = read('js/tools/TextTool.js');
  // Native Cmd/Ctrl+V stays on clipboardData and routes text into the text tool.
  // That path moved into the clipboard service; main.js only wires it up.
  const clipboardService = read('js/services/clipboard/clipboardService.js');
  assert.match(clipboardService, /getData\('text\/plain'\)/);
  assert.match(main, /routeTextToTextTool/);
  assert.match(main, /routeText: routeTextToTextTool/);
  // Button/custom-shortcut fallback routes text-only clipboard content too.
  assert.match(clipboard, /routeText/);
  assert.match(textTool, /insertTextAt\(text, point, ctx\)/);
  // Image contract unchanged: the image pass runs before any text routing.
  assert.match(clipboardService, /insertImageBlob\(file, \{ sourceLabel: 'Pasted' \}\)/);
  assert.ok(/startsWith\('image\/'\)[\s\S]*?getData\('text\/plain'/.test(clipboardService),
    'native paste must keep the image pass ahead of text routing');
});

test('History preferences row re-translates on locale and settings changes', () => {
  const historyControls = read('js/app/historyControls.js');
  // Values JS renders must be tagged for LocaleController (data-i18n-runtime),
  // otherwise they freeze in the language that was active at render time.
  assert.match(main, /const setLocalizedText = \(node, key\)/);
  assert.match(main, /setAttribute\("data-i18n-runtime", key\)/);
  assert.match(main, /removeAttribute\("data-i18n-runtime"\)/);
  // Auto-save state keeps message keys (not pre-translated strings).
  assert.match(historyControls, /t\('ui\.sessionAutoSaveActionsCount', \{\s*count: readActionThreshold/);
  assert.match(historyControls, /option\.textContent = t\('ui\.sessionAutoSaveActionsCount'/);
  assert.match(historyControls, /setLocalizedText\(status, prefs\.autoSave \? \(modeKeys\[prefs\.mode\] \?\? null\) : 'ui\.off'\)/);
  assert.match(historyControls, /data-history-autosave-actions-presets/);
  assert.match(historyControls, /data-session-autosave-actions-presets/);
  assert.match(historyControls, /data-history-autosave-interval-presets/);
  assert.match(historyControls, /data-session-autosave-interval-presets/);
  // "Off" is keyed; a plain number clears the tag so it is never overwritten.
  assert.match(historyControls, /setLocalizedText\(limitStatus, 'ui\.off'\)/);
  assert.match(historyControls, /limitStatus\.removeAttribute\('data-i18n-runtime'\)/);
  // The locale listener re-runs both syncs so numbers/segmented controls agree.
  assert.match(read('js/app/settingsHydration.js'), /syncHistoryControls\(\);\s*\n\s*syncHistoryLimitSelect\(Number\(readSettings\(\)\.historyLimit/);
  // Settings changes keep flowing through the same owner.
  assert.match(historyControls, /const onAutoSaveChange = \(event\) => \{[\s\S]*?applyHistoryState\(\);/);
});

test('Action menus only consume Escape when a menu was open', () => {
  const controller = read('js/ui/ActionMenuController.js');
  const escapeBranch = controller.slice(controller.indexOf("event.key === 'Escape'"));
  // The controller is bound at document level: swallowing every Escape would also
  // cancel the browser's native <dialog> dismiss (deep-linked dialogs).
  assert.match(controller, /if \(openMenus\.length > 0\) \{\s*event\.preventDefault\(\);\s*event\.stopPropagation\(\);/);
  // Deep-linked dialogs still open and Escape keeps the URL in sync.
  assert.match(main, /const restoreDialogFromUrl = \(\) => \{/);
  assert.match(main, /newFileDialog\.addEventListener\("close", \(\) => \{\s*if \(router\.param\("dialog"\) === "new"\) setDialogUrl\(null\);/);
  assert.doesNotMatch(escapeBranch.slice(0, 200), /event\.preventDefault\(\);\s*event\.stopPropagation\(\);\s*const openMenus/);
});

test('main.js stays a composition root as feature sections move into js/app/', () => {
  const fileActions = read('js/app/fileActions.js');
  const resizeDialog = read('js/app/resizeDialog.js');
  // Sections live in modules; main only wires them and consumes their API.
  assert.match(main, /import \{ initFileActions \} from "\.\/app\/fileActions\.js"/);
  assert.match(main, /import \{ initResizeDialog \} from "\.\/app\/resizeDialog\.js"/);
  assert.match(main, /const fileActions = initFileActions\(\{/);
  assert.match(main, /import \{\s*initCanvasTransforms,\s*pruneRotationState,\s*resetRotationState,?\s*\} from "\.\/app\/canvasTransforms\.js";/);
  assert.match(main, /import \{ initHistoryControls \} from "\.\/app\/historyControls\.js";/);
  assert.match(main, /const historyControls = initHistoryControls\(\{/);
  // Settings definitions live in js/app/*; main.js only wires them.
  const settingsRegistry = read('js/app/settingsRegistry.js');
  const aboutPanel = read('js/app/aboutPanel.js');
  const shortcutSettings = read('js/app/shortcutSettings.js');
  assert.match(main, /const settingsRegistry = createPaintSettingsRegistry\(\{ colorPalette, sidebar \}\);/);
  assert.match(main, /const \{ shortcutManager, renderShortcutSettings \} = initShortcutSettings\(\{\s*settingsStore,?\s*\}\);/);
  // main.js holds the panel handle so it can call `aboutPanel.destroy()` on
  // teardown; the locale listeners are registered and owned inside the panel.
  assert.match(main, /const aboutPanel = initAboutPanel\(\);/);
  assert.match(main, /const \{ updateAboutStats \} = aboutPanel;/);
  assert.match(main, /aboutPanel\.destroy\(\);/);
  assert.match(aboutPanel, /const destroy = \(\) => \{/);
  assert.match(aboutPanel, /return Object\.freeze\(\{ updateAboutStats, renderReleaseNotes, destroy \}\);/);
  const ribbonSettings = read('js/app/ribbonSettings.js');
  assert.match(main, /const ribbonSettingsController = initRibbonSettings\(\{\s*sidebar,\s*saveSettings,\s*ribbonGroupVisibility,?\s*\}\);/);
  assert.match(main, /ribbonGroupOrder: readRibbonGroupOrder\(\)/);
  assert.match(ribbonSettings, /import \{ t \} from '\.\.\/i18n\/messages\.js';/);
  assert.match(ribbonSettings, /readRibbonGroupOrder\(\)/);
  assert.match(ribbonSettings, /data-ribbon-order-control/);
  assert.doesNotMatch(main, /const RIBBON_GROUP_ORDER/);
  assert.match(settingsRegistry, /registry\.registerResetHandler\(\(\) => colorPalette\.resetToDefaults\(\)\);/);
  assert.match(settingsRegistry, /registry\.registerStorageKey\(STORAGE_KEYS\.settingsTab\);/);
  assert.doesNotMatch(main, /settingsRegistry\.registerResetHandler\(/);
  assert.match(aboutPanel, /const estimate = await getStorageEstimate\(\);/);
  assert.match(shortcutSettings, /const shortcutManager = createShortcutManager\(\{ bindings: settingsStore\.get\(\)\.shortcuts \}\);/);
  // Shortcut feedback is translated rather than hardcoded English.
  assert.match(shortcutSettings, /t\('ui\.shortcutAlreadyAssigned'\)/);
  assert.doesNotMatch(shortcutSettings, /'That shortcut is already assigned\.'/);
  // JS-built rows must re-render on a language switch.
  assert.match(shortcutSettings, /addEventListener\('paint:locale-change', renderShortcutSettings\)/);

  assert.match(main, /const \{[\s\S]*?applyHistoryState,\s*\} = historyControls;/);
  const historyControls = read('js/app/historyControls.js');
  assert.doesNotMatch(historyControls, /\bwindow\.location\b/);
  // Export feedback is translated, never hardcoded English.
  assert.match(historyControls, /t\('status\.noHistoryToExport'\)/);
  assert.match(historyControls, /t\('status\.exportedImages', \{ count: sessions\.length \}\)/);
  assert.match(historyControls, /import \{[\s\S]*DEFAULT_SETTINGS,[\s\S]*isValidAutoSaveActionsPerSave,[\s\S]*\} from '\.\.\/core\/constants\.js';/);
  assert.match(main, /const transforms = initCanvasTransforms\(\{/);
  assert.match(main, /const \{ applyTransformation, destroyRotateSelectionHandleBinding \} = transforms;/);
  const transforms = read('js/app/canvasTransforms.js');
  assert.doesNotMatch(transforms, /\bwindow\.location\b/);
  assert.match(transforms, /^import \{ rotateCanvas, rotateCanvasByAngle, flipCanvas, scaleCanvas \} from '\.\.\/utils\/transform\.js';/m);
  // The rotation snapshot has exactly one owner: the module exports the two
  // state helpers main.js needs instead of keeping a second copy.
  assert.match(transforms, /export const pruneRotationState = \(region\) => \{/);
  assert.match(transforms, /export const resetRotationState = \(\) => \{/);
  assert.doesNotMatch(main, /let selectionRotation = null;/);
  const settingsStore = read('js/app/settingsStore.js');
  assert.match(main, /import \{ createPaintSettingsStore \} from "\.\/app\/settingsStore\.js";/);
  assert.match(settingsStore, /export const createPaintSettingsStore = \(\{ storage = globalThis\.localStorage, key = STORAGE_KEYS\.settings \} = \{\}\) => createSettingsStore\(\{/);
  assert.match(settingsStore, /import \{ createSettingsStore \} from '\.\.\/settings\/SettingsStore\.js';/);
  // One schema owner: no validators left inline in the composition root.
  assert.doesNotMatch(main, /canvasBackground: \(value\) =>/);
  assert.doesNotMatch(main, /favoriteShapes: \(value\) =>/);
  assert.match(main, /const \{ openResizeDialog \} = initResizeDialog\(\{/);
  assert.match(main, /const \{[\s\S]*?showToast,[\s\S]*?crop,[\s\S]*?resetFileHandle,\s*\} = fileActions;/);
  // No module reaches for a global: collaborators are injected or imported.
  assert.doesNotMatch(fileActions, /\bwindow\.location\b/);
  assert.doesNotMatch(resizeDialog, /\bwindow\.location\b/);
  assert.match(fileActions, /^import \{ t \} from '\.\.\/i18n\/messages\.js';/m);
  assert.match(fileActions, /return Object\.freeze\(\{[\s\S]*?crop,/);
  // The settings store and its tiny readers are created before feature sections.
  const storeIndex = main.indexOf('const settingsStore = createPaintSettingsStore();');
  const fileOpsIndex = main.indexOf('const fileActions = initFileActions({');
  assert.ok(storeIndex > 0 && fileOpsIndex > storeIndex, 'store must be created before features read it');
});

test('History save limit follows Settings instead of the IndexedDB copy', () => {
  const constants = read('js/core/constants.js');
  const historyControls = read('js/app/historyControls.js');
  assert.match(constants, /export const HISTORY_LIMIT_OPTIONS = Object\.freeze\(\[0, 10, 20, 50, 100\]\)/);
  assert.match(constants, /historyLimit: 50,/);
  assert.match(read('js/app/settingsStore.js'), /historyLimit: \(value\) => HISTORY_LIMIT_OPTIONS\.includes\(Number\(value\)\)/);
  // saveSettings keeps the store value instead of scraping a control.
  assert.match(main, /historyLimit: Number\(\s*readSettings\(\)\.historyLimit/);
  // applyHistoryLimit writes the store first, then the views + enforcement copy.
  assert.match(historyControls, /settingsStore\.set\(\{ historyLimit: safe \}\);[\s\S]*?syncHistoryLimitSelect\(safe\);[\s\S]*?globalHistory\.saveSettings\(safe, safe > 0\)/);
  // The legacy IndexedDB migration runs only when History is first opened.
  assert.match(main, /sidebar\.setHistoryReadyHandler\(\(\) => restoreHistoryLimit\(\)\)/);
  assert.doesNotMatch(main, /await sidebar\.finishInit\(\);[\s\S]{0,100}?restoreHistoryLimit\(\);/);
  assert.match(historyControls, /const migrateFromIndexedDb = stored === DEFAULT_SETTINGS\.historyLimit/);
  assert.doesNotMatch(historyControls, /syncHistoryLimitSelect\(sidebar\.globalHistory\.maxHistory\)/,
    'startup must not treat the IndexedDB copy as the source of truth');
});

test('keyboard shortcuts are SSOT-backed, editable in Settings, and persisted', () => {
  assert.match(html, /data-settings-tab="shortcuts"\s*>\s*SHORTCUTS/);
  assert.match(html, /data-settings-panel="shortcuts"/);
  assert.match(html, /id="shortcut-settings-list"/);
  assert.match(read('js/core/constants.js'), /SHORTCUT_DEFINITIONS/);
  assert.match(read('js/settings/ShortcutManager.js'), /normalizeShortcut/);
  assert.match(read('js/app/shortcutSettings.js'), /createShortcutManager/);
  assert.match(read('js/app/shortcutSettings.js'), /settingsStore\.set\(\{ shortcuts: shortcutManager\.get\(\) \}\)/);
  assert.match(main, /createGlobalShortcutController/);
  assert.match(read('js/app/GlobalShortcutController.js'), /shortcutManager\.resolve\(shortcut\)/);
});

test('canvas undo/redo is not swallowed by focused ribbon or status controls', () => {
  const keyboard = read('js/app/GlobalShortcutController.js');
  assert.match(keyboard, /\['INPUT', 'TEXTAREA', 'SELECT'\]\.includes\(tagName\)/);
  assert.match(keyboard, /target\?\.isContentEditable/);
  assert.match(keyboard, /event\.preventDefault\(\);\s*event\.stopPropagation\(\);\s*commandRegistry\.execute/);
  assert.match(main, /const runUndo = \(\) => \{\s*return historyManager\.undo\(\);/);
  assert.match(main, /\[SHORTCUT_ACTIONS\.undo\]: runUndo/);
  assert.match(html, /id="btn-undo"[^>]*data-action="undo"/);
  assert.match(html, /id="btn-redo"[^>]*data-action="redo"/);
});

test('the first paint matches the default visual settings', () => {
  assert.match(html, /id="btn-ai-chat"[^>]*style="display: none;"/);
  assert.match(html, /id="primary-swatch"[^>]*background-color: #a349a4/);
  assert.match(html, /id="secondary-swatch"[^>]*background-color: #ffffff/);
	assert.match(html, /id="ci-hex"[^>]*>#a349a4</);
	assert.match(html, /id="ci-rgb"[^>]*>rgb\(163, 73, 164\)</);
	assert.equal((html.match(/data-bootstrap-palette/g) || []).length, 28);
	assert.match(read('js/app/settingsHydration.js'), /applyAiChatVisibility\(saved\.showAiChat === true\)/);
});

test('Zoom is persisted so a refresh keeps the last zoom level', () => {
  const vpm = read('js/canvas/ViewportManager.js');
  assert.match(vpm, /STORAGE_KEYS\.viewport/);
  assert.match(vpm, /this\.zoom\s*=\s*savedViewport\.zoom \?\? this\.initialZoom/);
  assert.match(vpm, /_persistZoom\(\)/);
  assert.match(vpm, /localStorage\.setItem\(STORAGE_KEYS\.viewport/);
  assert.match(vpm, /STORAGE_KEYS\.legacyZoom/);
  assert.match(vpm, /removeLegacyKeys: true/);
});

test('Settings dialog has a HISTORY tab with history controls', () => {
  assert.match(html, /data-settings-tab="history"\s*>\s*HISTORY/);
  assert.match(html, /data-settings-panel="history"/);
  assert.match(html, /id="setting-history-auto-save"/);
  assert.match(html, /id="setting-history-auto-save-mode"/);
  assert.match(html, /<option value="interval" data-i18n="ui\.sessionAutoSaveInterval">/);
  assert.match(html, /<option value="actions10" data-i18n-ignore>Every 10 actions<\/option>/);
  assert.match(html, /id="setting-history-auto-save-interval"/);
  assert.match(html, /id="setting-session-auto-save-interval" min="10" max="3600"/);
  assert.match(html, /data-history-autosave-actions-presets/);
  assert.match(html, /data-session-autosave-actions-presets/);
  assert.match(html, /data-history-autosave-interval-presets/);
  assert.match(html, /data-session-autosave-interval-presets/);
  assert.match(html, /id="setting-history-auto-save-actions" min="1" max="1000"/);
  assert.match(html, /id="setting-session-auto-save-actions" min="1" max="1000"/);
  assert.match(html, /id="setting-history-save-limit"/);
  assert.match(html, /id="settings-history-export-all"/);
  assert.match(html, /id="settings-history-clear"/);
});

test('Spacing tokens name each 25-percent multiplier of the base unit', () => {
  const styles = read('css/styles.css');
  const tokenNames = [...styles.matchAll(/--space-(\d{3}):/g)].map((match) => match[1]);
  assert.deepEqual(tokenNames, [
    '025', '050', '075', '100', '125', '150',
    '175', '200', '225', '250', '275', '300',
  ]);
  assert.match(styles, /--spacing-unit:\s*8px/);
  assert.match(styles, /--space-100:\s*var\(--spacing-unit\)/);
  assert.doesNotMatch(styles, /--space-(?:[1-9]|1[0-2])\s*:/);
});

test('spacing scale and interface density use button choices with visible ribbon effects', () => {
  const styles = read('css/styles.css');
  assert.match(html, /id="setting-interface-density-choice"[^>]*data-select-id="setting-interface-density"/);
  assert.match(html, /id="setting-interface-spacing-scale-choice"[^>]*data-select-id="setting-interface-spacing-scale"/);
  assert.match(html, /data-i18n="ui.interfaceDensityHelp"/);
  assert.match(styles, /html\[data-interface-density="compact"\][\s\S]*--ribbon-control-band:\s*44px/);
  assert.match(styles, /html\[data-interface-density="wide"\][\s\S]*--ribbon-control-band:\s*56px/);
  assert.match(styles, /\.ribbon-group\s*\{[\s\S]*gap:\s*var\(--ribbon-item-gap\)/);
});

test('zoom slider has 5% minimum step and zoom input accepts wide manual range', () => {
  assert.match(html, /id="zoom-slider"[^>]*step="5"/);
  assert.match(html, /id="zoom-input"[^>]*min="5"[^>]*max="2500"/);
  const vpm = read('js/canvas/ViewportManager.js');
  assert.match(vpm, /const MIN_ZOOM = 5;/);
  assert.match(vpm, /const MAX_ZOOM = 2500;/);
  // The slider keeps its own 5–2500 mapping independent of typed values.
  assert.match(vpm, /const SLIDER_ZOOM_MIN = 5;/);
  assert.match(vpm, /const SLIDER_ZOOM_MAX = 2500;/);
  assert.match(vpm, /step = Number\(percent\) > 200 \? '10' : '5'/);
});

test('text object copy button is a real button with click handler', () => {
  const tso = read('js/ui/TextSelectionOverlay.js');
  assert.match(tso, /const copyBtn = document\.createElement\('button'\)/);
  assert.match(tso, /copyBtn\.type = 'button'/);
  assert.match(tso, /copyBtn\.addEventListener\('click',/);
  assert.match(tso, /event\.stopPropagation\(\)/);
  assert.match(tso, /export const copyTextToClipboard/);
  assert.match(tso, /typeof clipboard\?\.\w+ === 'function'/);
  assert.match(tso, /documentRef\.execCommand\('copy'\)/);
});

test('settings history export button has data-tag and dialog-button-secondary class', () => {
  assert.match(html, /id="settings-history-export-all"[^>]*data-tag="settings-history-export-all"/);
  assert.match(html, /id="settings-history-export-all"[^>]*class="dialog-button-secondary"/);
});

test('dark-mode CSS provides contrast for settings footer and danger buttons', () => {
  const css = read('css/styles.css');
  assert.match(css, /body\.dark-mode \.settings-footer button/);
  assert.match(css, /body\.dark-mode \.settings-panel button\.danger/);
  assert.match(css, /body\.dark-mode \.dialog-actions button\.danger/);
  assert.match(css, /body\.dark-mode .zoom-controls input\[type="range"\]::-webkit-slider-thumb/);
});

	test('startup image restore is opt-in and settings search is modular', () => {
	assert.match(html, /id="setting-restore-last-image"/);
	assert.match(html, /id="settings-search-input"/);
	assert.match(html, /id="settings-search-status"/);
	assert.match(main, /shouldRestoreLastImage/);
	const app = read('js/app.js');
	assert.match(app, /shouldRestoreLastImage/);
	assert.doesNotMatch(app, /canRestoreLastImage/, 'startup must not destructure into an undeclared alias');
	assert.match(app, /if \(canvasManager\?\.isCleanDocument\?\.\(\) !== true\) \{\s*eventBus\?\.emit/);
	const fileActions = read('js/app/fileActions.js');
	const openImage = fileActions.match(/const openImageFile = async \(file\) => \{[\s\S]*?\n\};/)?.[0] || '';
	assert.match(openImage, /canvasManager\.markDocumentDirty\(\)/);
	assert.match(openImage, /persistSession\(\);[\s\S]*?await flushWorkingCanvasAutosave\(\)/);
	assert.match(read('js/ui/DialogSearch.js'), /createDialogSearch/);
	assert.match(read('js/ui/DialogSearch.js'), /previousButton/);
	assert.doesNotMatch(read('js/ui/DialogSearch.js'), /press Enter to go/);
	assert.match(main, /createDialogSearch/);
	assert.match(sidebar, /saveCurrentSession/);
	assert.doesNotMatch(sidebar, /snapshot\?\.\(\{ force: true \}\)/);
	assert.match(sidebar, /waitForPendingSnapshots/);
	const makefile = read('Makefile');
	assert.match(makefile, /^setup:/m);
	assert.match(makefile, /^dev:/m);
});

test('localization registry, complete catalogs, and settings selector are wired', () => {
  assert.match(html, /id="setting-locale"/);
	assert.match(html, /id="settings-search-prev"/);
	assert.match(html, /id="settings-search-next"/);
	assert.match(html, /id="settings-search-prev"[^>]*hidden/);
  assert.match(main, /createLocaleController/);
  assert.match(read('js/i18n/localeRegistry.js'), /SUPPORTED_LOCALES/);
  assert.match(read('js/i18n/LocaleController.js'), /paint:locale-change/);
  assert.match(read('js/i18n/README.md'), /Adding a language|Add the normalized/);
  assert.match(read('js/i18n/catalogs/es.js'), /ES_MESSAGES/);
  assert.match(read('js/i18n/uiText.js'), /UI_TEXT_KEYS/);
  assert.match(read('package.json'), /check:i18n/);
  assert.match(read('sw.js'), /\.\/js\/i18n\/localeRegistry\.js/);
  assert.match(read('sw.js'), /\.\/js\/i18n\/catalogs\/es\.js/);
  assert.match(read('sw.js'), /\.\/js\/i18n\/LocaleController\.js/);
  assert.match(read('sw.js'), /\.\/js\/i18n\/uiText\.js/);
});

test('language setting keeps its label and selector on one compact row', () => {
  assert.match(html, /settings-field choice-field inline-choice-field/);
  assert.doesNotMatch(html, /setting-locale-help/);
  assert.match(read('css/styles.css'), /\.inline-choice-field\s*\{[\s\S]*flex-direction:\s*row/);
});

test('direction preference and RTL layout mirroring are available independently', () => {
  assert.match(html, /id="setting-direction"/);
  assert.match(read('js/main.js'), /interfaceDirection/);
  assert.match(read('js/i18n/LocaleController.js'), /setDirection/);
  assert.match(read('css/styles.css'), /html\[dir="rtl"\] \.handle-corner/);
  assert.match(read('css/styles.css'), /border-inline-end/);
});

test('history settings checkboxes have a clear vertical gap', () => {
  assert.match(read('css/styles.css'), /\.history-checkbox-row\s*\{[\s\S]*margin-bottom: 8px/);
});

test('checkbox rows keep empty whitespace inert and expose explicit hit targets', () => {
  assert.doesNotMatch(html, /<label class="checkbox-row"/);
  assert.doesNotMatch(html, /<label class="menu-checkbox/);
  assert.doesNotMatch(html, /<div class="checkbox-row(?:\s[^"]*)?"(?![^>]*data-tag)/);
  assert.match(html, /class="checkbox-row history-checkbox-row" data-tag="setting-history-auto-save-row"/);
  assert.match(read('css/styles.css'), /\.history-checkbox-row\s*\{[\s\S]*margin-bottom: 8px/);
  assert.doesNotMatch(read('css/styles.css'), /settings-panel\[data-settings-panel="history"\] > \.checkbox-row/);
  assert.match(read('css/styles.css'), /\.checkbox-row input:not\(:disabled\),[\s\S]*\.checkbox-row > label/);
  assert.match(read('css/styles.css'), /\.menu-checkbox input,[\s\S]*\.menu-checkbox > label/);
  assert.match(read('js/ui/Sidebar.js'), /htmlFor = cbGroup\.id/);
  assert.match(read('js/app/ribbonSettings.js'), /checkboxLabel\.htmlFor = checkbox\.id/);
  assert.match(read('js/ui/Sidebar.js'), /toggleGroup\.dataset\.tag/);
  assert.match(read('js/app/ribbonSettings.js'), /label\.dataset\.tag = `ribbon-group-visibility-row/);
  assert.match(main, /const stableDataTag =/);
  assert.doesNotMatch(main, /dom-\$\{base\}-\$\{count\}/);
});

test('settings search keeps text intact and reports only deepest areas', () => {
  const search = read('js/ui/DialogSearch.js');
  assert.match(search, /query\.length < 2/);
  assert.match(search, /addDeepestOwner/);
  assert.doesNotMatch(search, /createTreeWalker|markText|unwrapMarks/);
  assert.match(read('css/styles.css'), /\.dialog-search-tab-match::after/);
  assert.match(read('css/styles.css'), /padding-inline: 10px 6px/);
  assert.match(read('css/styles.css'), /\.settings-search\s*\{[\s\S]*margin-bottom: 0px/);
  assert.match(read('js/ui/SettingsDialog.js'), /focusTarget\?\.focus/);
  assert.match(read('css/styles.css'), /html\[dir="rtl"\] \.canvas-viewport,[\s\S]*direction: rtl/);
  assert.match(read('css/styles.css'), /html\[dir="rtl"\] \.canvas-scale\s*\{[\s\S]*transform-origin: top right/);
  assert.match(read('css/styles.css'), /html\[dir="rtl"\] \.handle-right\s*\{[\s\S]*right: auto[\s\S]*left: -4px/);
  assert.match(read('css/styles.css'), /html\[dir="rtl"\] \.handle-corner\s*\{[\s\S]*right: auto[\s\S]*left: -14px[\s\S]*transform-origin: top right/);
  assert.match(read('css/styles.css'), /html\[dir="rtl"\] \.resize-ghost\s*\{[\s\S]*right: 0[\s\S]*left: auto/);
  assert.match(main, /refreshCanvasDirectionGeometry/);
  assert.match(main, /viewportManager\.invalidateGeometry\(\);[\s\S]*canvasResizer\.reposition\(\)/);
  assert.match(read('js/canvas/ViewportManager.js'), /alignRtlResizeEdge/);
  assert.match(read('js/canvas/ViewportManager.js'), /scrollLeft = -maxScroll/);
  assert.match(main, /directionEventTarget\.addEventListener\(\s*"paint:locale-change",\s*refreshCanvasDirectionGeometry,?\s*\)/);
  assert.match(main, /directionEventTarget\.removeEventListener\(\s*"paint:locale-change",\s*refreshCanvasDirectionGeometry,?\s*\)/);
  assert.match(read('index.html'), /data-i18n="ribbon\.annotations\.more">More<\/span>/);
  assert.match(read('js/i18n/messages.js'), /more: 'More'/);
  assert.match(read('index.html'), /class="ribbon ribbon-loading"/);
  assert.match(read('js/app.js'), /RIBBON_STARTUP_MASK_ENABLED = true/);
  assert.match(read('js/app.js'), /addEventListener\(EVENTS\.headerReady,[\s\S]*releaseRibbonLoading/s);
  assert.match(read('index.html'), /class="ribbon-group ribbon-group-file" data-ribbon-key="file"/);
  assert.match(main, /getRibbonGroupKey/);
  assert.match(read('js/app/settingsHydration.js'), /ribbonVisibility\[stableKey\] \?\? ribbonVisibility\[legacyKey\]/);
  assert.doesNotMatch(main, /ribbonVisibility\[title\.textContent\.trim\(\)\]/);
  assert.match(read('css/styles.css'), /--w10-search-accent/);
  assert.match(read('css/styles.css'), /body\.dark-mode[\s\S]*--w10-search-accent/);
  assert.match(read('css/styles.css'), /\.settings-tab\.dialog-search-tab-active\s*\{[\s\S]*box-shadow: inset 0 0 0 2px var\(--w10-search-accent\)/);
  assert.match(search, /firstResultIndex = results\.findIndex/);
  assert.match(read('css/styles.css'), /right: 2px[\s\S]*bottom: 2px[\s\S]*min-width: 10px[\s\S]*padding: 0 1px[\s\S]*font-size: 10px[\s\S]*line-height: 12px/);
  assert.match(read('js/app/GlobalShortcutController.js'), /event\.preventDefault\(\);\s*event\.stopPropagation\(\);\s*commandRegistry\.execute/);
});

test('History auto-save toggle + export-all are wired and guarded', () => {
  const fileActions = read('js/app/fileActions.js');
  assert.match(html, /id="history-auto-save-toggle"/);
  assert.match(html, /id="history-export-all-btn"/);
  assert.match(main, /const shouldAutoSaveHistory = \(\) =>/);
  assert.match(main, /shouldAutoSaveHistory,/);
  assert.match(main, /shouldAutoSaveOnClose\(\)/);
  assert.match(fileActions, /if \(shouldAutoSaveHistory\(\)\) await sidebar\.saveCurrentToHistory/);
  assert.match(fileActions, /if \(shouldAutoSaveHistory\(\)\) sidebar\.saveCurrentToHistory/);
  assert.match(main, /if \(shouldAutoSaveOnClose\(\)\) sidebar\.saveCurrentToHistory/);
  assert.match(read('js/app/historyControls.js'), /exportAllHistory\(\)/);
});

test('Per-item history save button and export event are in place', () => {
  assert.match(sidebar, /history-save/);
  assert.match(sidebar, /paint:history-export-item/);
  assert.match(read('js/app/historyControls.js'), /paint:history-export-item/);
});

test('Plain wheel scrolls natively; only Ctrl/Cmd+wheel zooms', () => {
  const vpm = read('js/canvas/ViewportManager.js');
  const resizer = read('js/canvas/CanvasResizer.js');
  // Plain wheel must NOT zoom (it stays native so the user can scroll/pan
  // without moving the view percentage).
  assert.match(vpm, /if \(!event\.ctrlKey && !event\.metaKey\) return/);
  // Zoom still works both directions for Ctrl+wheel…
  assert.match(vpm, /this\.zoom \+ \(event\.deltaY < 0 \? this\._zoomStep\(\) : -this\._zoomStep\(\)\)/);
  // …with 5% steps at/below 200% and 10% above 200%…
  assert.match(vpm, /STEP_BELOW_200 = 5/);
  assert.match(vpm, /STEP_ABOVE_200 = 10/);
  assert.match(vpm, /this\._zoomStep = \(\) => \(this\.zoom > 200 \? STEP_ABOVE_200 : STEP_BELOW_200\)/);
  // …and stays disabled while a canvas resize drag owns the wheel.
  assert.match(vpm, /dataset\.resizing === 'true'/);
  assert.match(resizer, /wheelAdjust/);
  assert.match(resizer, /dataset\.resizing = 'true'/);
});

test('Stage uses inner pixel box + outer scaled box for scrollbars', () => {
  const vpm = read('js/canvas/ViewportManager.js');
  const resizer = read('js/canvas/CanvasResizer.js');
  const css = read('css/styles.css');
  // The outer stage is sized to the scaled canvas so scrollbars match the view.
  assert.match(vpm, /syncStageSize\(\)/);
  assert.match(vpm, /stage\.style\.width = \`\$\{w\}px\`/);
  // The inner box keeps image-pixel sizing and carries the transform.
  assert.match(resizer, /scaleEl\.style\.width/);
  assert.match(vpm, /scaleEl\.style\.transform/);
  assert.match(html, /id="canvas-scale"/);
  assert.match(css, /\.canvas-scale\s*\{[^}]*transform-origin:\s*top\s*left/s);
  // The viewport is actually locked while a resize drag is active.
  assert.match(css, /\.prevent-scroll\s*\{[^}]*overflow:\s*hidden/s);
});

test('Arrow shape is available in the ribbon and renders in ShapeTool', () => {
  const shapeTool = read('js/tools/ShapeTool.js');
  assert.match(html, /data-shape="arrow"/);
  assert.match(html, /data-tag="shape-arrow"/);
  assert.match(shapeTool, /kind === 'arrow'/);
  assert.match(shapeTool, /drawArrowPath\(g, ctx, start, end, outlineColor\)/);
  assert.match(shapeTool, /Math\.hypot\(dx, dy\)/);
});

test('Service Worker precache entries exist', () => {
  const shellBlock = serviceWorker.match(/const SHELL = \[(.*?)\];/s)?.[1] || '';
  const assets = [...shellBlock.matchAll(/['"](.*?)['"]/g)].map((match) => match[1]);
  for (const asset of assets.filter((asset) => asset !== './')) {
    assert.ok(fs.existsSync(path.join(root, asset)), `Missing precache asset: ${asset}`);
  }
  assert.match(serviceWorker, /GlobalHistory\.js/);
});

test('PWA settings expose install/update controls and versioned update flow', () => {
	const pwa = read('js/pwa/PwaInstallManager.js');
	const syncVersion = read('scripts/sync-version.mjs');
	const appBootstrap = read('js/app.js');
	assert.match(html, /data-settings-tab="app"/);
	assert.match(html, /id="pwa-install-button"/);
	assert.match(html, /id="pwa-update-button"/);
	assert.match(html, /id="pwa-offline-button"/);
	assert.match(html, /id="pwa-install-status"[^>]*hidden/);
	assert.match(html, /id="pwa-offline-status"[^>]*hidden/);
	assert.match(pwa, /beforeinstallprompt/);
	assert.match(pwa, /controllerchange/);
	assert.match(pwa, /registration\.update/);
	assert.match(pwa, /canReload/);
	assert.match(pwa, /Finish the current edit/);
	assert.match(pwa, /prepareOffline/);
	assert.match(pwa, /MessageChannel/);
	assert.match(pwa, /translate\('ui\.offlineUse', 'Offline use'\)/);
	assert.match(pwa, /statusEl\.hidden = false/);
	assert.match(serviceWorker, /CACHE_ALL/);
	assert.match(serviceWorker, /cache\.match\(asset\)/);
	assert.match(syncVersion, /CACHE_NAME/);
	assert.match(serviceWorker, /SKIP_WAITING/);
	assert.match(appBootstrap, /sw\.js\?version=/);
});

test('Hand/Pan is available as a shared tool and shortcut', () => {
	const pan = read('js/tools/PanTool.js');
	assert.match(read('js/ui/Toolbar.js'), /tool: 'pan', labelKey: 'ui\.handPan'/);
	assert.match(main, /createPanTool/);
	assert.match(main, /\[SHORTCUT_ACTIONS\.panTool\]: \(\) => toolManager\.setActive\("pan"\)/);
	assert.match(pan, /scrollLeft/);
	assert.match(pan, /scrollTop/);
	assert.match(read('css/styles.css'), /#canvas-viewport\.pan-mode/);
});

test('Mobile status bar stays on one line and hides app branding', () => {
  assert.match(responsiveStyle, /\.status-bar\s*\{[^}]*white-space:\s*nowrap/s);
  assert.match(responsiveStyle, /\.status-item\.app-name\s*\{\s*display:\s*none/s);
  assert.match(responsiveStyle, /\.status-bar\s*\{[^}]*overflow-x:\s*auto/s);
});

test('Action menus choose their direction from available viewport space', () => {
  const actionMenus = read('js/ui/ActionMenuController.js');
  const popupPositioner = read('js/ui/PopupPositioner.js');
  const css = read('css/styles.css');
  assert.match(actionMenus, /const measureMenu = \(menuItems\)/);
  assert.match(popupPositioner, /const clamp = \(value, min, max\)/);
  assert.match(popupPositioner, /placement === 'submenu'/);
  assert.match(popupPositioner, /popup\.style\.right/);
  assert.match(actionMenus, /positionPopup\(/);
  assert.match(actionMenus, /const isRtl = \(\) =>/);
  assert.match(actionMenus, /const openSubmenuKey = isRtl\(\) \? KEYBOARD_KEYS\.arrowLeft/);
  assert.match(actionMenus, /const closeSubmenuKey = isRtl\(\) \? KEYBOARD_KEYS\.arrowRight/);
  assert.match(actionMenus, /menuItems\.dataset\.direction = direction/);
  assert.match(css, /\.action-menu-items\s*\{[^}]*inset-inline-start:\s*0/s);
  assert.match(css, /\.action-menu-items button\s*\{[^}]*text-align:\s*start/s);
  assert.match(css, /html\[dir="rtl"\] \.submenu-arrow/);
  assert.match(main, /createActionMenuController/);
});

test('Size menu provides a responsive quick-button matrix', () => {
  const sizeOptions = [...html.matchAll(/data-size-option="(\d+)"/g)].map((match) => Number(match[1]));
  assert.ok(sizeOptions.length >= 20);
  assert.ok(sizeOptions.includes(128));
  assert.ok(sizeOptions.includes(300));
  assert.match(read('css/styles.css'), /\.size-menu-items\s*\{[^}]*grid-template-columns:\s*repeat\(5/s);
});

test('Floating ribbon and side layouts remain scrollable and resizable', () => {
  const layout = read('js/ui/PanelLayoutManager.js');
  const css = read('css/styles.css');
  assert.match(layout, /floatWidth/);
  assert.match(layout, /ResizeObserver/);
  assert.match(css, /#app\.ribbon-float \.ribbon\s*\{[^}]*resize:\s*horizontal/s);
  assert.doesNotMatch(css, /#app\.ribbon-float \.ribbon\s*\{[^}]*min-height/s);
  assert.match(css, /#app\.ribbon-float \.ribbon\s*\{[^}]*overflow-x:\s*auto/s);
  assert.match(css, /\.main-area\s*\{[^}]*min-width:\s*0/s);
  // The sidebar keeps room for the phase-2 mirror sections: its max-width is
  // min(50vw, 820px) (owner-confirmed widening from min(42vw, 420px)).
  assert.match(css, /\.right-sidebar\s*\{[^}]*max-width:\s*min\(50vw/s);
});

test('AI chat exposes safe deterministic actions through one command service', () => {
  const ai = read('js/ai/DeterministicCommandService.js');
  assert.match(html, /id="ai-chat-actions"/);
	assert.match(ai, /export const createDeterministicCommandService/);
  assert.match(ai, /theme-dark/);
  assert.match(ai, /background-checkerboard/);
  assert.match(ai, /flip-horizontal/);
  assert.match(main, /createDeterministicCommandService/);
  assert.match(sidebar, /setAiCommandService/);
});

test('AI provider launcher never collects API keys', () => {
  assert.match(html, /id="ai-provider-select"/);
  assert.match(html, /id="ai-connect-button"/);
  assert.match(html, /id="ai-connection-dialog"/);
  assert.match(html, /id="ai-provider-link"/);
  assert.doesNotMatch(html, /id="ai-api-key"/);
  assert.match(read('js/ai/AiConnectionStore.js'), /createAiConnectionStore/);
  assert.match(sidebar, /_openAiConnectionDialog/);
  assert.match(sidebar, /_copyCurrentImageForAi/);
  assert.doesNotMatch(read('js/ai/AiConnectionStore.js'), /setApiKey|clearApiKey/);
  assert.match(read('js/settings/SettingsRegistry.js'), /paint:ai-connection/);
});

test('Mirrored preference checkboxes use the event source and persist together', () => {
  assert.match(read('js/app/historyControls.js'), /const onAutoSaveChange = \(event\)/);
  assert.match(read('js/app/historyControls.js'), /const enabled = event\?\.target\?\.checked/);
  assert.match(main, /paint:ai-chat-visibility-change/);
  assert.match(read('js/app/settingsHydration.js'), /applyAiChatVisibility\(saved\.showAiChat === true\)/);
});

test('Versioning has one source of truth and a release sync command', () => {
  const packageJson = JSON.parse(read('package.json'));
  assert.match(packageJson.version, /^\d+\.\d+\.\d+$/);
  assert.match(read('package.json'), /version:sync/);
  assert.match(read('scripts/sync-version.mjs'), /PAINT_VERSION/);
  assert.match(read('js/version.js'), new RegExp(`APP_VERSION = '${packageJson.version}'`));
});

test('Application confirmations use the themed dialog service', () => {
  assert.match(main, /createDialogService/);
  assert.match(read('js/ui/DialogService.js'), /showModal/);
  assert.doesNotMatch(main, /window\.(?:alert|confirm|prompt)\s*\(/);
  assert.doesNotMatch(sidebar, /window\.(?:alert|confirm|prompt)\s*\(/);
  assert.match(html, /id="app-dialog"/);
});

test('Settings includes a feedback path to GitHub issues', () => {
  assert.match(html, /data-settings-tab="feedback"/);
  assert.match(html, /data-settings-panel="feedback"/);
  assert.match(html, /github\.com\/omergal99\/paint\/issues\/new/);
});

test('New defaults are safe and configurable', () => {
  assert.match(read('js/history/GlobalHistory.js'), /DEFAULT_HISTORY_LIMIT = 50/);
  assert.match(html, /id="setting-show-ai-chat"[^>]*\/>/);
  assert.match(read('js/app/settingsHydration.js'), /saved\.showAiChat === true/);
  assert.match(html, /id="rotate-selection-toggle" checked/);
  assert.match(main, /s\.historyAutoSaveMode === AUTOSAVE_MODES\.legacyClose\s*\?\s*AUTOSAVE_MODES\.lifecycle/);
  assert.match(html, /id="setting-default-canvas-size"/);
  assert.match(html, /id="setting-default-zoom"/);
  assert.match(html, /id="setting-show-zoom-reset"/);
  assert.match(html, /id="selection-keep-aspect-toggle" checked/);
  assert.match(read('js/core/constants.js'), /showZoomReset: false,[\s\S]*selectionResizeKeepAspect: true/);
});

test('Ribbon layout and reusable segmented choices are wired', () => {
  assert.match(main, /new PanelLayoutManager/);
  // One registry owns the segmented choices, so every surface (startup
  // hydration, history controls, locale changes) renders the same controls.
  assert.match(read('js/ui/segmentedChoices.js'), /createSegmentedChoice/);
  assert.match(read('js/ui/segmentedChoices.js'), /export const renderSegmentedChoices/);
  assert.match(main, /renderSegmentedChoices/);
  assert.match(read('js/ui/PanelLayoutManager.js'), /ribbon-(top|left|right|bottom|float)/);
  assert.match(html, /id="ribbon-restore-toggle"/);
  assert.match(main, /paint:pending-history-save/);
  assert.match(read('js/ui/Sidebar.js'), /pointerdown/);
});

test('Text editor alignment scales from one layout object', () => {
  const textTool = read('js/tools/TextTool.js');
  assert.match(textTool, /TEXT_EDITOR_LAYOUT/);
  assert.match(textTool, /topOffsetPercent/);
  assert.match(textTool, /canvasTextOffsetPercent/);
  assert.match(textTool, /lineHeightPercent/);
  assert.match(textTool, /fontSize \* TEXT_EDITOR_LAYOUT\.topOffsetPercent/);
	assert.match(textTool, /export const createTextTool/);
  assert.doesNotMatch(textTool, /class\s+TextTool/);
});

test('Dialogs and palette settings have persistent UX hooks', () => {
  assert.match(main, /setDialogUrl\("settings"/);
	assert.match(main, /restoreDialogFromUrl/);
	// URL shape lives in the router now: closing a dialog drops `dialog`+`tab`.
	assert.match(read('js/app/router.js'), /params\.delete\('dialog'\)|params\.delete\(key\)/);
	assert.match(read('js/app/router.js'), /setDialog/);
	assert.doesNotMatch(main, /new URLSearchParams\(window\.location\.search\)/, 'main must not own URL state');
	assert.match(main, /localStorage\.setItem\(STORAGE_KEYS\.settingsTab/);
	assert.match(main, /getLastSettingsTab/);
	assert.match(constants, /settingsTab:/);
  assert.match(main, /history-settings-link/);
  assert.match(sidebar, /palette-settings-editor/);
  assert.match(read('js/ui/ColorPalette.js'), /defaultPrimary/);
});

test('Dialog headers share in-flow content and close groups with uniform shell padding', () => {
	const dialogFrame = read('js/ui/DialogFrame.js');
	const css = read('css/styles.css');
	assert.match(dialogFrame, /groupDialogHeader/);
	assert.match(dialogFrame, /dialog-header-content/);
	assert.match(dialogFrame, /dialog-header-close/);
	assert.match(css, /\.dialog-header,\s*\.settings-header\s*\{[\s\S]*?justify-content:\s*space-between;[\s\S]*?gap:\s*8px;/);
	assert.doesNotMatch(css, /\.settings-close\s*\{[^}]*position:\s*absolute/s);
	assert.doesNotMatch(css, /\.dialog-header\s+\.settings-close\s*\{/);
	assert.match(css, /dialog\s*\{[^}]*padding:\s*10px;/);
	assert.doesNotMatch(css, /#settings-dialog\s*\{[^}]*padding:/s);
	assert.match(html, /id="resize-summary"[^>]*role="status"/);
	assert.match(html, /id="resize-ok"[^>]*data-i18n="ribbon\.image\.resize">Resize/);
});

test('app state store and router are the single owners of view state and URLs', () => {
  const appStateModule = read('js/app/appState.js');
  const routerModule = read('js/app/router.js');
  // Store: reducer-driven, selector subscribable, batched notifications.
  assert.match(appStateModule, /defineReducer\('tool\/changed'/);
  assert.match(appStateModule, /defineReducer\('selection\/changed'/);
  assert.match(appStateModule, /defineReducer\('history\/changed'/);
  assert.match(appStateModule, /queueMicrotask\(notify\)/);
  assert.match(appStateModule, /subscribe = \(listener, selector = null\)/);
  // Writers dispatch; nothing writes the snapshot directly.
  assert.match(main, /appState\.dispatch\(\{ type: "tool\/changed"/);
  assert.match(main, /appState\.dispatch\(\{ type: "selection\/changed"/);
  assert.match(main, /appState\.dispatch\(\{ type: "history\/changed"/);
  // Router: one URL owner, deep links resolved without acting on them.
  assert.match(routerModule, /export const createRouter/);
  assert.match(routerModule, /resolveDeepLink/);
  assert.match(routerModule, /onChange/);
  assert.match(main, /from "\.\/app\/router\.js"/);
  assert.match(main, /from "\.\/app\/appState\.js"/);
  assert.equal((main.match(/window\.location\.search/g) || []).length, 0, 'no module may read location.search directly');
});

test('Settings reset is centralized and lives with destructive About actions', () => {
  const registry = read('js/settings/SettingsRegistry.js');
  assert.match(html, /data-settings-panel="about"[\s\S]*id="settings-reset"[\s\S]*id="settings-clear-data"/);
  assert.doesNotMatch(html.match(/data-settings-panel="general"[\s\S]*?<\/form>/)?.[0] || '', /id="settings-reset"/);
  assert.match(main, /createSettingsRegistry/);
  assert.match(read('js/app/settingsRegistry.js'), /settingsRegistry\.registerResetHandler|registry\.registerResetHandler/);
  assert.match(main, /Reset all settings to their defaults/);
  assert.match(registry, /paint:colors/);
  assert.match(registry, /paint:panel-layout/);
  assert.match(registry, /registerStorageKey/);
  assert.match(registry, /registerResetHandler/);
  assert.match(read('js/ui/ColorPalette.js'), /resetToDefaults/);
  assert.match(read('js/history/GlobalHistory.js'), /resetSettings/);
});

test('Community standards files and contributor templates are discoverable', () => {
  for (const file of [
    'CONTRIBUTING.md',
    '.github/CODE_OF_CONDUCT.md',
    'SECURITY.md',
    '.github/pull_request_template.md',
    '.github/ISSUE_TEMPLATE/bug_report.md',
    '.github/ISSUE_TEMPLATE/feature_request.md',
    'docs/community/standards.md',
    '.agents/skills/community-standards-audit/SKILL.md',
  ]) {
    assert.ok(fs.existsSync(path.join(root, file)), `Missing community file: ${file}`);
  }
  assert.match(read('README.md'), /CONTRIBUTING\.md/);
  assert.match(read('README.md'), /SECURITY\.md/);
  assert.match(read('docs/community/standards.md'), /Needs owner decision/);
});

test('P0 quick wins: hover affordance, slider, release notes, fresh paste, undo keys', () => {
  const css = read('css/styles.css');
  const toolbar = read('js/ui/Toolbar.js');
  // #5 hover affordance for inactive tool-status button
  assert.match(css, /\.tool-status-btn\.inactive-status:hover/);
  assert.match(css, /cursor:\s*pointer/);
  // #3 reusable slider component mounted above size boxes
  assert.ok(fs.existsSync(path.join(root, 'js/ui/SliderControl.js')), 'SliderControl.js missing');
  assert.match(html, /id="size-slider-row"/);
  assert.match(toolbar, /createSliderControl/);
  assert.match(toolbar, /Font size slider/);
  // SW precaches new modules so offline stays intact
  assert.match(read('sw.js'), /SliderControl\.js/);
  assert.match(read('sw.js'), /releaseNotes\.js/);
  assert.match(read('sw.js'), /EmojiStore\.js/);
  // Phase 2: the sidebar mirrors must ship in the offline shell too, or the
  // group views break offline while the ribbon still renders.
  assert.match(read('sw.js'), /ui\/RibbonMirror\.js/);
  assert.match(read('sw.js'), /ui\/mirrors\/shapesMirror\.js/);
  assert.match(read('sw.js'), /ui\/mirrors\/extrasMirror\.js/);
  // #4 release notes tab + deep link support
  assert.match(html, /data-settings-tab="release"/);
  assert.match(html, /data-settings-panel="release"/);
  assert.match(html, /id="release-notes-list"/);
  assert.ok(fs.existsSync(path.join(root, 'js/releaseNotes.js')), 'releaseNotes.js missing');
  assert.match(read('js/app/aboutPanel.js'), /renderReleaseNotes/);
  // #2 clean-doc first paste at 0,0
  assert.match(read('js/clipboard/ClipboardManager.js'), /isCleanDocument/);
  assert.match(read('js/canvas/CanvasManager.js'), /isCleanDocument\(\)/);
  // #1 select-after-draw toggle (default OFF) + V anchored to drag box
  assert.match(html, /id="shape-select-after-draw"/);
  assert.match(toolbar, /paint:shape-select-after-draw/);
  assert.match(read('js/tools/ShapeTool.js'), /getSelectAfterDraw/);
  // #6/#8 history tabs + thumbs + quota + undo shortcuts
  assert.match(html, /data-history-view="session"/);
  assert.match(css, /\.history-view-tab/);
  assert.match(css, /#history-save-current-btn/);
  assert.match(read('js/history/GlobalHistory.js'), /makeThumbnail/);
  assert.match(html, /id="about-storage-quota"/);
	assert.match(read('js/core/constants.js'), /mod\+shift\+z/);
});

test('Round-2 fixes: V glyph, session persistence, view-aware actions, storage math', () => {
  const css = read('css/styles.css');
  const history = read('js/history/HistoryManager.js');
  const sidebar = read('js/ui/Sidebar.js');
  // 1. V icon + glyph: user check-mark path, re-authored centred on the
  //    20-grid, and drawn with ONE scale factor so the arms keep their angle
  const shapeToolSrc = read('js/tools/ShapeTool.js');
  assert.match(html, /data-shape="v"[\s\S]*?viewBox="0 0 20 20"[\s\S]*?d="M 3 10\.5 L 8 15\.5 L 17 4\.5"/);
  assert.match(shapeToolSrc, /Check-mark "V"/);
  assert.match(shapeToolSrc, /const V_MARK = \{/);
  // glyph bbox centre == viewBox centre (10,10) so the tile is dead-centre
  assert.match(shapeToolSrc, /minX: 3,[\s\S]*?maxX: 17,[\s\S]*?minY: 4\.5,[\s\S]*?maxY: 15\.5/);
  // uniform scale => constant arm angles regardless of drag aspect
  assert.match(shapeToolSrc, /const k = box\.size \/ Math\.max\(spanX, spanY\)/);
  assert.ok(!/w \* 0\.12/.test(shapeToolSrc), 'V glyph must not stretch x/y independently');
  // Emoji shape: gallery tile + picker + canvas render + shift-ratio resize
  assert.match(html, /data-shape="emoji"/);
  assert.match(html, /id="shape-emoji-grid"/);
  assert.match(read('js/tools/EmojiStore.js'), /EMOJI_CATALOG/);
  assert.match(read('js/tools/ShapeTool.js'), /case 'emoji'/);
  assert.match(read('js/ui/Toolbar.js'), /getSelectedEmoji/);
  assert.match(read('js/app/selectionOverlayController.js'), /moveEvent\.shiftKey \|\| \(keepAspectRatio && direction\.length === 2\)/);
  assert.match(read('css/styles.css'), /\.shape-emoji-grid/);
  // Emoji tiles live inside `.action-menu-items`, so their rules must be scoped
  // under `.shape-gallery` (0,2,0 > 0,1,1) to out-specify `.action-menu-items
  // button` without leaking size/alignment into other menu items.
  assert.match(css, /\.shape-gallery \.shape-emoji-btn\s*\{[^}]*font-size:\s*18px/s);
  assert.match(css, /\.shape-gallery \.shape-emoji-btn\s*\{[^}]*justify-content:\s*center/s);
  assert.match(css, /\.shape-gallery \.shape-emoji-btn:hover\s*\{/);
  assert.match(css, /\.shape-gallery \.shape-emoji-btn\.active\s*\{/);
  assert.doesNotMatch(css, /^\s*\.shape-emoji-btn\s*\{/m);
  // 2. Session survives refresh, dies with browser tab (sessionStorage)
  assert.match(history, /SESSION_BACKUP_KEY/);
  assert.match(history, /sessionStorage/);
  assert.match(history, /clearSession/);
    // 2.1 action label mirrors the active tab + view-aware button wording
  assert.match(html, /id=\"history-actions-label\"/);
  assert.match(html, /Save Current/);
  assert.match(html, /Export All/);
  assert.match(html, /Clear All/);
  assert.match(sidebar, /_syncHistoryActionLabels/);
  assert.match(historyPanel, /history-actions-label/);
  assert.match(read('js/app/historyControls.js'), /exportSessionEntry/);
	assert.match(read('js/app/historyControls.js'), /sidebar\.historyView === HISTORY_VIEWS\.session/);
  // 3. taller settings dialog + compact ribbon rows
  assert.match(css, /height:\s*min\(520px,\s*88vh\)/);
  assert.match(css, /\.ribbon-setting-row:hover/);
  // 3.2 storage reporting: validated raw bytes, fresh browser estimate, the
  //     browser quota is shown separately, and the percentage bar is bounded.
	assert.doesNotMatch(main, /STORAGE_ESTIMATE_CACHE_TTL_MS/);
	assert.match(read('js/app/aboutPanel.js'), /normalizeStorageEstimate/);
	assert.match(read('js/app/aboutPanel.js'), /getStorageEstimate/);
	assert.match(read('js/app/aboutPanel.js'), /minimumFractionDigits: 2/);
	assert.match(read('js/app/aboutPanel.js'), /GiB/);
  assert.match(html, /data-i18n="ui.storageQuota"/);
  assert.doesNotMatch(main, /quotaBytes - usageBytes/);
	assert.match(read('js/app/aboutPanel.js'), /browser estimate/);
	assert.match(read('js/app/aboutPanel.js'), /Math\.min\(100, Math\.max\(1, Math\.ceil/);
});

test('Round-2 stabilization: alpha, text commit, and nested image actions', () => {
	const css = read('css/styles.css');
	const textTool = read('js/tools/TextTool.js');
	const canvas = read('js/canvas/CanvasManager.js');
	const actionMenu = read('js/ui/ActionMenuController.js');
	const controller = read('js/ui/ActionMenuController.js');
	assert.match(css, /\.swatch-stack\s*\{[^}]*width:\s*32px[^}]*height:\s*32px/s);
	assert.match(css, /\.swatch-alpha-trigger\s*\{[^}]*flex-direction:\s*row/s);
	assert.match(css, /\.swatch-alpha-trigger\s*\{[^}]*width:\s*30px[^}]*height:\s*16px/s);
	assert.doesNotMatch(html, /swatch-alpha-transparent/);
	assert.doesNotMatch(css, /swatch-alpha-transparent/);
	assert.match(html, /id="btn-image-more"/);
	assert.match(html, /class="action-menu-trigger action-submenu-trigger"[^>]*id="btn-crop-menu"/);
	assert.match(html, /class="action-menu-trigger action-submenu-trigger"[^>]*id="btn-rotate"/);
	assert.match(html, /class="action-menu-trigger action-submenu-trigger"[^>]*id="btn-flip"/);
	assert.match(actionMenu, /root\.addEventListener\('click', handleRootClick\)/);
	assert.match(actionMenu, /root\.removeEventListener\('click', handleRootClick\)/);
	assert.match(main, /const commitFloatingPixels = \(region\) =>/);
	assert.match(canvas, /export const commitLayerWithSourceOver = \(context, layer, region\) =>/);
	assert.match(canvas, /globalAlpha = 1;[\s\S]*globalCompositeOperation = 'source-over'/);
	assert.match(main, /commitLayerWithSourceOver\(\s*canvasManager\.ctx/);
	assert.match(textTool, /commit\(\);[\s\S]*getTextSelectAfterDraw\?\.\(\) === true/);
	assert.match(css, /\.text-editor-toolbar\.is-empty\s*\{/);
	assert.match(textTool, /toolbar\.hidden = false/);
	assert.match(textTool, /toolbar\.removeAttribute\('aria-hidden'\)/);
	assert.match(read('js/ui/FontFamilyPicker.js'), /preview\.textContent = 'Aa'/);
	assert.match(read('js/ui/FontFamilyPicker.js'), /preview\.style\.fontFamily = family\.value/);
	assert.match(textTool, /EVENTS\.textFontFamilyChanged/);
	assert.match(textTool, /historyControls\.hidden = !historyVisible/);
	assert.match(controller, /const ancestorsOf = \(menu\) =>/);
	assert.match(controller, /const handleKeyboard = \(event\) =>/);
	assert.match(controller, /event\.key === KEYBOARD_KEYS\.arrowLeft/);
	assert.match(controller, /submenuTrigger\?\.focus\(\)/);
	assert.match(controller, /paint:action-menu-open-at/);
	assert.match(read('js/ui/ColorPalette.js'), /paint:action-menu-open-at/);
	assert.match(main, /const nudgeSelection = \(dx, dy\) =>/);
	assert.match(read('js/app/GlobalShortcutController.js'), /event\.defaultPrevented/);
	assert.match(historyPanel, /export const createHistoryPanel/);
	assert.match(sidebar, /createHistoryPanel/);
	assert.match(settingsDialog, /export const createSettingsDialog/);
	assert.match(main, /createSettingsDialog/);
});

test('Phase 2 Steps 02–04 contracts and UX hooks are wired', () => {
  const history = read('js/history/HistoryManager.js');
  const canvas = read('js/canvas/CanvasManager.js');
  assert.ok(fs.existsSync(path.join(root, 'js/core/constants.js')));
  assert.ok(fs.existsSync(path.join(root, 'js/core/EventBus.js')));
  assert.ok(fs.existsSync(path.join(root, 'js/settings/SettingsStore.js')));
  assert.match(main, /createPaintSettingsStore/);
  assert.match(history, /getSessionEntries()/);
  assert.match(history, /removeSessionEntry\(id\)/);
  assert.match(sidebar, /historyManager\.restore\(entry\)/);
  assert.match(sidebar, /historyManager\.removeSessionEntry\(entry\.id\)/);
  assert.match(html, /id="resize-percent"/);
  assert.match(html, /id="resize-keep-aspect"[^>]*checked/);
  // The resize dialog now lives in js/app/resizeDialog.js (Phase 3 modular
  // split); main.js only wires its collaborators.
  assert.match(read('js/app/resizeDialog.js'), /activeResizeTarget\(\)/);
  assert.match(read('js/app/resizeDialog.js'), /scaleCanvas\(source, w, h\)/);
  assert.match(main, /initResizeDialog\(\{/);
  assert.match(main, /openResizeDialog/);
  assert.match(canvas, /backgroundMode/);
  assert.match(canvas, /clearRect\(x, y, width, height\)/);
  assert.match(html, /option value="transparent"/);
  assert.doesNotMatch(html, /id="settings-cancel"/);
  assert.doesNotMatch(html, /id="settings-about-close"/);
});

test('select after draw: a lifted shape is a layer, and unload bakes it', () => {
  const main = read('js/main.js');
  const shapeTool = read('js/tools/ShapeTool.js');
  const canvas = read('js/canvas/CanvasManager.js');
  // The shape is measured on a transparent scratch canvas so the layer carries
  // the ink only - never a copy of the background or of the artwork underneath.
  assert.match(canvas, /renderShapeLayer\(bounds, drawFn, pad = 0\)/);
  assert.match(canvas, /_alphaBounds\(/);
  assert.match(canvas, /const scratch = document\.createElement\('canvas'\)/);
  // Ink bounds (not the drag box) set the selection, with a re-measure when the
  // measured ink touches the scratch edge and was therefore cut off.
  assert.match(canvas, /if \(!out\.clipped \|\| out\.area > MAX_MEASURE_PIXELS\) return out\.result/);
  assert.match(canvas, /const MAX_MEASURE_PIXELS = 16 \* 1024 \* 1024/);
  assert.match(shapeTool, /cm\.floatingCanvas = lifted\.layer/);
  assert.match(shapeTool, /ctx\.setSelection\(\{ x: lifted\.x, y: lifted\.y, w: lifted\.w, h: lifted\.h \}\)/);
  // The canvas is untouched until the selection is left, so force the undo entry.
  assert.match(shapeTool, /snapshot\?\.\(\{ force: true \}\)/);
  // Closing or refreshing counts as leaving the selection: bake before saving,
  // otherwise the just-drawn shape would be silently discarded.
  assert.match(main, /beforeunload"[\s\S]{0,400}?commitFloatingSelection\(\)/);
  assert.match(main, /pagehide"[\s\S]{0,200}?commitFloatingSelection\(\)/);
  // Moving a lifted layer must not lift + erase again (that erased artwork under
  // the shape). SelectTool only lifts when nothing is floating yet.
  assert.match(read('js/tools/SelectTool.js'), /if \(!ctx\.canvasManager\.floatingCanvas\) \{[\s\S]*?fillRegion\(selection, ctx\.canvasManager\.backgroundColor\)/);
  // The click that places the shape is mid-gesture: the tool restore must be
  // deferred to that gesture's pointerup (ToolManager), never applied during
  // onDown - an immediate switch leaves SelectTool a stale drag start + 0x0
  // marquee, so the next mouse move ghost-draws a phantom selection.
  const toolManager = read('js/tools/ToolManager.js');
  assert.match(main, /if \(toolManager\._dragging\) toolContext\._pendingToolRestore = target/);
  assert.match(main, /else toolManager\.setActive\(target\)/);
  assert.match(toolManager, /const pending = this\.toolContext\?\._pendingToolRestore/);
  assert.match(toolManager, /this\._flushQueuedMove\(event\.pointerId\)/);
  assert.match(toolManager, /if \(cancelled\) this\.active\?\.onCancel\?\./);
  // Both tools drop stale gesture state when activated, so a mid-gesture
  // switch can never leak a phantom drag into the new tool.
	assert.match(read('js/tools/SelectTool.js'), /const onActivate = \(ctx\) => \{[\s\S]*?state\.start = null;/);
	assert.match(shapeTool, /const onActivate = \(\) => \{[\s\S]*?state\.start = null;/);
});

test('selection-handle drags are explicitly released with the editor', () => {
	const destroyEditorBlock = main.match(/const destroyEditor = \(\) => \{[\s\S]*?\n\};/)?.[0] || '';
	const selectionOverlay = read('js/app/selectionOverlayController.js');
	assert.match(selectionOverlay, /const bindSelectionHandles = \(\) => \{[\s\S]*?handle\.removeEventListener\('pointerdown', onPointerDown\)[\s\S]*?stopDrag\(\)/);
	assert.match(main, /const destroySelectionHandleBindings =\s*selectionOverlayController\.bindSelectionHandles\(\);/);
	const transforms = read('js/app/canvasTransforms.js');
	assert.match(transforms, /const bindRotateSelectionHandle = \(\) => \{[\s\S]*?stopSelectionRotationDrag\(\)[\s\S]*?rotateSelectionHandle\.removeEventListener\('pointerdown', onPointerDown\)/);
	assert.match(transforms, /window\.addEventListener\('pointercancel', onCancel, \{ once: true \}\);/);
	assert.match(destroyEditorBlock, /destroySelectionHandleBindings\(\);/);
	assert.match(destroyEditorBlock, /destroyRotateSelectionHandleBinding\(\);/);
});

test('global action and shortcut listeners are released with the editor', () => {
	const destroyEditorBlock = main.match(/const destroyEditor = \(\) => \{[\s\S]*?\n\};/)?.[0] || '';
	assert.match(destroyEditorBlock, /actionDispatcher\.destroy\(\);/);
	assert.match(destroyEditorBlock, /globalShortcutController\.destroy\(\);/);
});

test('text focus owns a separate layer instead of the pixel-selection path', () => {
  const textTool = read('js/tools/TextTool.js');
  const layerService = read('js/document/TextLayerService.js');
  const overlay = read('js/ui/TextSelectionOverlay.js');
  const canvas = read('js/canvas/CanvasManager.js');
  assert.ok(fs.existsSync(path.join(root, 'js/document/TextLayerRenderer.js')));
  assert.match(main, /createTextLayerService/);
  assert.match(main, /setLayerComposer/);
  assert.match(html, /id="text-layer-canvas"/);
  assert.match(layerService, /createTextLayerService/);
  assert.match(layerService, /store\.update\(id/);
  assert.match(overlay, /onMoveStart/);
  assert.match(overlay, /ArrowLeft/);
  assert.match(textTool, /textLayerService/);
  assert.doesNotMatch(textTool, /canvasContext\.fillText/);
  assert.match(canvas, /flattenLayers()/);
  assert.match(canvas, /toDataURL\(type = 'image\/png'/);
});

test('Submenus pin on click, preview on hover, and show an open indicator', () => {
  const actionMenu = read('js/ui/ActionMenuController.js');
  const css = read('css/styles.css');
  // A second click on a submenu trigger closes only that submenu: the pin
  // state, not the open class of the whole tree, decides what closes.
  assert.match(actionMenu, /let pinnedSubmenu = null/);
  assert.match(actionMenu, /pinnedSubmenu === menu/);
  assert.match(actionMenu, /hoverSuppressedTrigger = trigger/);
  // One delegated hover handler previews submenus for every menu in the app
  // and is released with the rest of the controller.
  assert.match(actionMenu, /root\.addEventListener\('pointerover', handlePointerOver\)/);
  assert.match(actionMenu, /root\.removeEventListener\('pointerover', handlePointerOver\)/);
  assert.match(actionMenu, /const syncSubmenus = \(\) =>/);
  assert.match(actionMenu, /scheduleHoverClear\(\)/);
  // The click state is a dedicated marker so it survives a hover preview of a
  // different submenu; the pinned row and the hovered row are separate cues.
  assert.match(actionMenu, /const syncPinnedIndicator = \(\) =>/);
  assert.match(actionMenu, /data-submenu-pinned/);
  // The parent row whose submenu is open keeps a visible active indicator.
  assert.match(css, /\.action-menu\.action-submenu\.open > \.action-menu-trigger\s*\{[^}]*--w10-active/s);
  // The pinned (clicked) row keeps its own accent marker and can show the
  // hover cue at the same time.
  assert.match(css, /\.action-menu\.action-submenu\[data-submenu-pinned="true"\] > \.action-menu-trigger\s*\{[^}]*--w10-accent/s);
  assert.match(css, /\[data-submenu-pinned="true"\] > \.action-menu-trigger:hover/);
});

test('Canvas background choices stay in sync with pixels and the settings label', () => {
  const segmented = read('js/ui/SegmentedChoice.js');
  const fileActions = read('js/app/fileActions.js');
  // Checkerboard behaves like Transparent: New clears instead of filling.
  assert.match(read('js/app/settingsHydration.js'), /value === 'transparent' \|\| value === 'checkerboard'/);
  assert.match(read('js/app/settingsHydration.js'), /const transparent = value === 'transparent'/);
  // Whole-page background removal switches the saved setting to Transparent.
  assert.match(fileActions, /const syncCanvasBackgroundAfterRemoval = \(region\) =>/);
  assert.match(fileActions, /syncCanvasBackgroundAfterRemoval\(null\)/);
  assert.match(fileActions, /syncCanvasBackgroundAfterRemoval\(result\.region\)/);
  assert.match(fileActions, /syncCanvasBackgroundAfterRemoval\(region\)/);
  // The "Selected:" label mirrors option text, so it must opt out of the i18n
  // runtime-key observer that would otherwise revert every later render.
  assert.match(segmented, /data-i18n-ignore/);
});

test('Color-inspector toggle keeps the shared arrow and zoom buttons use SVG icons', () => {
  const css = read('css/styles.css');
  // The toggle renders the shared `.menu-arrow` glyph. Direction is owned by
  // CSS from `aria-expanded` plus the document direction, so the runtime must
  // not swap in its own inline SVG (which ignored RTL and the accent color).
  const toggle = html.slice(html.indexOf('id="ci-toggle"'), html.indexOf('</button>', html.indexOf('id="ci-toggle"')));
  assert.match(toggle, /class="menu-arrow"/);
  assert.doesNotMatch(toggle, /<svg/);
  const setter = main.slice(main.indexOf('const setColorInspectorCollapsed'), main.indexOf('let colorInspectorCollapsed'));
  assert.doesNotMatch(setter, /innerHTML/);
  assert.match(setter, /setAttribute\("aria-expanded"/);
  assert.match(css, /\.ci-toggle \{[^}]*width: 16px/s);
  assert.match(css, /\.ci-toggle \.menu-arrow\s*\{[^}]*rotate\(-90deg\)/s);
  assert.match(css, /\.ci-toggle\[aria-expanded="false"\] \.menu-arrow\s*\{[^}]*rotate\(90deg\)/s);
  assert.match(css, /\.ci-toggle\[aria-expanded="true"\] \.menu-arrow\s*\{[^}]*rotate\(-90deg\)/s);
  assert.match(css, /html\[dir="rtl"\] \.ci-toggle \.menu-arrow\s*\{[^}]*rotate\(90deg\)/s);
  assert.match(css, /html\[dir="rtl"\] \.ci-toggle\[aria-expanded="false"\] \.menu-arrow\s*\{[^}]*rotate\(-90deg\)/s);
  assert.match(css, /html\[dir="rtl"\] \.ci-toggle\[aria-expanded="true"\] \.menu-arrow\s*\{[^}]*rotate\(90deg\)/s);
  assert.match(css, /\.ci-toggle\[aria-expanded="true"\]\s*\{[^}]*background:\s*transparent;[^}]*box-shadow:\s*none/s);
  // Both zoom buttons carry currentColor SVG icons and keep their selector
  // contracts; the plain text glyphs are gone.
  const zoomOut = html.slice(html.indexOf('id="zoom-out"'), html.indexOf('</button>', html.indexOf('id="zoom-out"')));
  const zoomIn = html.slice(html.indexOf('id="zoom-in"'), html.indexOf('</button>', html.indexOf('id="zoom-in"')));
  assert.match(zoomOut, /data-tag="zoom-out"/);
  assert.match(zoomOut, /<svg[^>]*aria-hidden[^>]*>[\s\S]*currentColor/);
  assert.doesNotMatch(zoomOut, />\s*−\s*</);
  assert.match(zoomIn, /data-tag="zoom-in"/);
  assert.match(zoomIn, /<svg[^>]*aria-hidden[^>]*>[\s\S]*currentColor/);
  assert.doesNotMatch(zoomIn, />\s*\+\s*</);
  assert.match(css, /\.zoom-controls button \.icon\s*\{[^}]*width: 20px/s);
});

test('Rotate Selection glyph is centered in its fixed-size handle', () => {
  const css = read('css/styles.css');
  const rotateRule = css.slice(css.indexOf('.selection-rotate {'), css.indexOf('/* Preview:', css.indexOf('.selection-rotate {')));
  assert.match(rotateRule, /display:\s*inline-flex/);
  assert.match(rotateRule, /align-items:\s*center/);
  assert.match(rotateRule, /justify-content:\s*center/);
  assert.match(rotateRule, /line-height:\s*1/);
});

test('Shape selection has one writer and clears the emoji highlight', () => {
  const toolbar = read('js/ui/Toolbar.js');
  const emojiStore = read('js/tools/EmojiStore.js');
  // One writer owns the kind, the gallery highlight, the dropdown icon, the
  // emoji-picker highlight, and persistence, so they can never disagree.
  assert.match(toolbar, /_applyShapeSelection\(kind, btnEl = null, \{ activate = true \} = \{\}\)/);
  assert.match(toolbar, /selectShape\(kind, btnEl = null\) \{\s*this\._applyShapeSelection\(kind, btnEl\);\s*\}/);
  assert.match(toolbar, /_applyShapeSelection\(kind, btn, \{ activate: false \}\)/);
  // Restoring on load must not steal the active tool back from the restored one.
  assert.match(toolbar, /if \(!activate\) return;/);
  // Only the emoji shape owns the picker highlight; any other kind clears it so
  // the gallery never shows two selected tiles at once.
  assert.match(toolbar, /syncEmojiSelection\(this\._emojiGrid, \{ active: kind === 'emoji' \}\)/);
  // The grid renders unselected and syncEmojiSelection is the only writer.
  assert.match(emojiStore, /export const syncEmojiSelection = \(container, \{ active = true \} = \{\}\) =>/);
  assert.match(emojiStore, /syncEmojiSelection\(container, \{ active: true \}\)/);
  assert.doesNotMatch(emojiStore, /btn\.classList\.add\('active'\)/);
});

test('boot phases are measurable instead of guessed', () => {
  const bootTiming = read('js/app/bootTiming.js');
  assert.match(bootTiming, /export const markBoot = \(name, detail\) => \{/);
  assert.match(bootTiming, /export const bootTiming = \(\) => marks\.slice\(\);/);
  const app = read('js/app.js');
  // Bracket the deferred import itself; main.js's boot:start runs only after
  // its static dependency graph has already loaded and evaluated.
  assert.match(app, /markBoot\('boot:editor-import-start'\);[\s\S]*?await import\('\.\/main\.js'\)/);
  // The timeline must bracket the parts that decide when the app feels ready.
  assert.match(main, /markBoot\("boot:start"\);/);
  const beforeHydrate = main.indexOf('markBoot("boot:before-hydrate");');
  const hydrate = main.indexOf('applySavedSettings();', beforeHydrate);
  const afterHydrate = main.indexOf('markBoot("boot:after-hydrate");', hydrate);
  assert.ok(beforeHydrate >= 0 && hydrate > beforeHydrate && afterHydrate > hydrate);
  assert.match(app, /markBoot\('boot:main-module-evaluated'\);/);
  assert.match(app, /markBoot\('boot:header-ready'\);/);
  assert.match(app, /markBoot\('boot:interactive'\);/);
  assert.match(main, /markBoot\("boot:background-start"\);[\s\S]*?markBoot\("boot:background-work-start"\);[\s\S]*?markBoot\("boot:background-ready"\);/);
});

test('the offline shell is generated from the import graph and version-synced', () => {
  // Same contract `npm run verify:release` enforces, caught earlier here so a
  // newly added module cannot reach a handoff with a stale service worker.
  const worker = read('sw.js');
  const packageJson = JSON.parse(read('package.json'));
  const appVersion = read('js/version.js').match(/APP_VERSION\s*=\s*['"]([^'"]+)['"]/)?.[1];
  const cacheName = worker.match(/const CACHE_NAME\s*=\s*['"]([^'"]+)['"];/) ?.[1];
  // Version plus an optional shell-content hash. The hash busts the cache on every
  // deploy, so GitHub Pages users are not stuck on a same-version shell.
  assert.match(cacheName, new RegExp(`^paint-shell-v${appVersion.replace(/\./g, '-')}(-[0-9a-f]{8})?$`));
  assert.equal(packageJson.version, appVersion);

  // Every module reachable from the app entry must be precached.
  const shell = new Set([...worker.match(/const SHELL = \[([\s\S]*?)\];/)[1].matchAll(/['"](\.\/[^'"]+)['"]/g)].map((match) => match[1]));
  const seen = new Set();
  const visit = (file) => {
    const normalized = path.normalize(file);
    if (seen.has(normalized) || !fs.existsSync(path.join(root, normalized))) return;
    seen.add(normalized);
    for (const match of read(normalized).matchAll(/\b(?:import\s+|from\s+|import\s*\()\s*['"](\.\.?\/[^'"]+)['"]/g)) {
      let dependency = path.normalize(path.join(path.dirname(normalized), match[1]));
      if (!path.extname(dependency)) dependency += '.js';
      if (dependency.startsWith(`js${path.sep}`)) visit(dependency);
    }
  };
  visit('js/app.js');
  const missing = [...seen]
    .map((file) => `./${file.split(path.sep).join('/')}`)
    .filter((asset) => !shell.has(asset));
  assert.deepEqual(missing, [], `run: npm run sw:sync (missing ${missing.join(', ')})`);

  // The sync script is the documented way to fix drift.
  assert.match(read('scripts/sync-service-worker-shell.mjs'), /--check/);
  assert.match(packageJson.scripts.prebuild, /sync-service-worker-shell\.mjs/);
  assert.match(packageJson.scripts['preverify:release'], /sync-service-worker-shell\.mjs/);
});

test('global Ctrl+A capture prevents native selection before shortcut dispatch', () => {
  const keyboard = read('js/app/GlobalShortcutController.js');
  const shortcuts = read('js/settings/ShortcutManager.js');
  assert.match(keyboard, /addEventListener\?\.\('keydown', handleKeydown, true\)/);
  assert.match(keyboard, /event\.preventDefault\(\);\s*event\.stopPropagation\(\);\s*commandRegistry\.execute/);
  assert.match(shortcuts, /shortcutKeyFromCode\(event\.code\)/);
  assert.doesNotMatch(shortcuts.match(/export const shortcutFromEvent =[\s\S]*?;\n};/)?.[0] || '', /event\.key/);
  assert.match(main, /\[SHORTCUT_ACTIONS\.selectAll\]: selectAll/);
  assert.match(html, /id="btn-select-all"[^>]*data-action="selectAll"/);
  assert.match(main, /createActionDispatcher\(\{\s*commandRegistry,\s*root: document\.body,?\s*\}\)/);
});

test('pending session previews resolve the settled snapshot source', () => {
  const sidebar = read('js/ui/Sidebar.js');
  assert.match(sidebar, /const getHistoryPreviewEntry = \(entry\) => entry\?\._sourceEntry \|\| entry;/);
  assert.match(sidebar, /!sourceEntry\?\.pending \? sourceEntry\?\.dataUrl : ''/);
  assert.match(sidebar, /entry\.ready\.then\(\(\) => \{\s*const readyPreviewSrc = getHistoryPreviewUrl\(entry\)/);
});

test('Delete prioritizes a selected text object over pixel selection deletion', () => {
  assert.match(read('js/ui/TextSelectionOverlay.js'), /const deleteSelected = \(\) =>/);
  assert.match(main, /textSelectionOverlay\.deleteSelected\?\.\(\) \|\| deleteSelection\(\)/);
});

test('text editor Delete remains native while Escape cancels the editor', () => {
	const textTool = read('js/tools/TextTool.js');
	const keydown = textTool.match(/nextEditor\.addEventListener\('keydown', \(event\) => \{[\s\S]*?\n    \}\);/)?.[0] || '';
	assert.match(keydown, /event\.stopPropagation\(\)/);
	assert.match(keydown, /event\.key === 'Escape'/);
	assert.doesNotMatch(keydown, /event\.key === 'Delete'/);
});

test('Sidebar Select All reaches the shared selection command', () => {
	const selectionPanel = read('js/services/selection/selectionPropertiesPanel.js');
	assert.match(selectionPanel, /sidebar-mirror-btn-select-all[\s\S]*?document\.getElementById\('btn-select-all'\)\?\.click\(\)/);
	assert.match(html, /id="btn-select-all"[^>]*data-action="selectAll"/);
	assert.match(main, /\[SHORTCUT_ACTIONS\.selectAll\]: selectAll/);
	assert.match(main, /const selectAll = \(\) => \{[\s\S]*?selectAllCanvas\(\);/);
});

test('history cards delegate actions from their persistent grid root', () => {
	assert.match(sidebar, /this\.historyGrid\?\.addEventListener\('click'/);
	assert.match(sidebar, /event\.target\?\.closest\?\.\('\[data-history-action\]'\)/);
	assert.match(sidebar, /this\._historyItemsByKey\.clear\(\)/);
	assert.doesNotMatch(sidebar, /(?:img|deleteButton|saveButton)\.addEventListener\('click'/);
});

test('Brush option surfaces share BrushState and expose accessible controls', () => {
	const toolbar = read('js/ui/Toolbar.js');
	const toolsMirror = read('js/ui/mirrors/toolsMirror.js');
	const brushStudio = read('js/ui/BrushStudioPanel.js');
	const brushTool = read('js/tools/FreehandTools.js');
	const brushRenderer = read('js/tools/BrushStrokeRenderer.js');
	assert.match(html, /id="btn-brush-menu"[^>]*aria-haspopup="menu"/);
	assert.match(html, /data-brush-option="size"/);
	assert.match(html, /data-brush-option="alpha"/);
	assert.match(html, /data-brush-option="flow"/);
	assert.match(html, /data-brush-option="hardness"/);
	assert.match(html, /data-brush-option="spacing"/);
	assert.match(toolbar, /this\.brushState\?\.set\(\{ \[field\]/);
	assert.match(toolsMirror, /createBrushStudioPanel/);
	assert.match(brushStudio, /data-brush-control/);
	assert.match(brushStudio, /BUILT_IN_BRUSH_PRESETS/);
	assert.match(brushStudio, /dataset\.brushHistory/);
	assert.match(brushStudio, /createBrushStrokeRenderer/);
	assert.match(brushTool, /pressureSize/);
	assert.match(brushTool, /speedFlow/);
	assert.match(brushTool, /setBrushState\(\{ history:/);
	assert.match(brushRenderer, /createRadialGradient/);
	assert.match(brushRenderer, /distanceRemainder/);
	assert.match(read('js/tools/BrushState.js'), /schemaVersion: BRUSH_STATE_SCHEMA_VERSION/);
});

test('text outline preview supports a longer sample and zero-width black outlines', () => {
  assert.match(html, /id="text-style-preview"[^>]*>AaBb1234</);
  assert.match(html, /id="text-outline-stroke-width"[^>]*min="0"[^>]*value="1"/);
  assert.match(html, /id="text-outline-stroke-width-value"[^>]*>1px</);
  assert.match(main, /saved === null \? Number\.NaN : Number\(saved\)/);
  assert.match(main, /value >= 0 && value <= 20 \? value : 1/);
  assert.match(read('js/tools/TextTool.js'), /ctx\.getTextStrokeWidth\?\.\(\) \?\? 1/);
  assert.match(read('js/document/TextLayerRenderer.js'), /context\.strokeStyle = styleSet\.has\('black-outline'\)/);
  assert.match(read('js/document/TextLayerRenderer.js'), /context\.strokeText\(text, segmentX, lineY\)/);
  assert.match(read('js/document/TextLayerRenderer.js'), /context\.fillText\(text, segmentX, lineY\)/);
});

test('sidebar identity, panels and disclosure sections behave as one contract', () => {
  const sidebar = read('js/ui/Sidebar.js');
  const mirror = read('js/ui/RibbonMirror.js');
  const css = read('css/styles.css');

  // 1. App icon / app name open Settings ▸ About; the clipboard icon-copy cycle is gone.
  // The icon is the click target; the app-name element is keyboard-only (Enter/Space)
  // so a wide text label is not an accidental click surface.
  assert.match(main, /const openAboutFromAppIdentity = \(\) => openSettingsDialog\("about"\);/);
  assert.match(main, /appIconBtn\?\.addEventListener\("click", openAboutFromAppIdentity\);/);
  assert.match(main, /appNameEntry\?\.addEventListener\("keydown"/);
  assert.doesNotMatch(main, /copyAppIcon|iconCopyFormats/);
  assert.match(html, /class="status-item app-name" data-tag="app-name-about"/);
  assert.match(html, /<button type="button" class="app-icon-btn" aria-label="About Paint"/);

  // 2. Every sidebar panel persists, addressed by a stable key (never a localised title).
  assert.match(sidebar, /this\.activeTab = `group:\$\{mirrorKey\}`;/);
  assert.doesNotMatch(sidebar, /this\.activeTab = 'group-' \+ titleText;/);
  assert.match(sidebar, /_restoreSidebarPanel\(activeTab\) \{/);
  assert.match(sidebar, /if \(activeTab\.startsWith\('group:'\)\)/);
  assert.match(sidebar, /document\.querySelector\(`\[data-ribbon-key="\$\{key\}"\]`\)/);
  assert.match(sidebar, /restorePendingPanel\(\) \{/);
  assert.match(main, /sidebar\.restorePendingPanel\(\);/);
  assert.match(mirror, /details\.dataset\.tag = `sidebar-mirror-\$\{section\.id\}`;/);
  assert.match(mirror, /panel\.dataset\.tag = `sidebar-mirror-panel-\$\{section\.id\}`;/);

  // 3. The header describes whichever panel is visible.
  assert.match(sidebar, /this\.title\.textContent = `\$\{titleText\} \$\{t\('settings\.title'\)\}`;/);
  // The static data-i18n in the markup must not undo a dynamic header title.
  assert.match(sidebar, /this\.title\.setAttribute\('data-i18n-ignore', ''\);/);

  // 4. Disclosure sections open by default, remember their state, and rotate the chevron.
  assert.match(
    mirror,
    /export const applySectionState = \(details, id, \{ defaultOpen = true \} = \{\}\) => \{[\s\S]*?details\.open = typeof remembered === 'boolean' \? remembered : defaultOpen;/,
  );
  assert.match(mirror, /details\.addEventListener\('toggle', \(\) => writeSectionState\(id, details\.open\)\);/);
  // Both section builders (descriptor sections and the visibility block) share it.
  assert.match(mirror, /applySectionState\(details, section\.id\);/);
  assert.match(mirror, /applySectionState\(mk\('details', 'disclosure-section mirror-visibility'\), 'visibility'\)/);
  assert.match(mirror, /const SECTION_STATE_KEY = 'paint:disclosure-sections';/);
  assert.match(mirror, /LEGACY_SECTION_STATE_KEY = 'paint:mirror-sections';/);
  assert.match(css, /\.disclosure-section\[open\]>\.disclosure-title \.menu-arrow \{\s*transform: rotate\(0deg\);/);
  assert.match(css, /html\[dir="rtl"\] \.disclosure-title \.menu-arrow \{/);
  // The Sidebar reuses the same disclosure for everything that shapes the
  // header ribbon (visibility rows first, then the custom palette).
  assert.match(sidebar, /applySectionState\(document\.createElement\('details'\), 'toolbar-view'\)/);
  assert.match(sidebar, /applySectionState\(document\.createElement\('details'\), 'custom-palette'\)/);
  assert.match(sidebar, /_appendPaletteSettings\(visibilityDetails\)/);
  assert.match(sidebar, /'palette-grid palette-grid-extended'/);

  // 5. Shortcuts is the last Settings tab.
  const tabs = [...html.matchAll(/data-settings-tab="([a-z]+)"/g)].map((match) => match[1]);
  assert.equal(tabs.at(-1), 'shortcuts', `tab order: ${tabs.join(', ')}`);
});

test('install prompt is captured and offered through Settings ▸ App', () => {
  const manager = read('js/pwa/PwaInstallManager.js');
  // The browser mini-infobar is suppressed on purpose, so the app must own the
  // install surface: capture -> hold -> prompt() from a real user action.
  // W4-09: preventDefault() only when an Install control exists to call
  // prompt() later; otherwise the native banner is left alone.
  assert.match(manager, /const onBeforeInstallPrompt = \(event\) => \{[\s\S]*?if \(installButton\) \{\s*event\.preventDefault\(\);\s*deferredPrompt = event;\s*\}[\s\S]*?syncInstallUi\(\);/);
  assert.match(manager, /window\.addEventListener\('beforeinstallprompt', onBeforeInstallPrompt\);/);
  assert.match(manager, /window\.addEventListener\('appinstalled', onAppInstalled\);/);
  assert.match(manager, /installButton\?\.addEventListener\('click', install\);/);
  assert.match(manager, /await prompt\.prompt\(\);/);
  // Both listeners are removed on dispose (no leaked document handlers).
  assert.match(manager, /window\.removeEventListener\?\.\('beforeinstallprompt', onBeforeInstallPrompt\);/);
  assert.match(manager, /window\.removeEventListener\?\.\('appinstalled', onAppInstalled\);/);
  // The control lives in the App tab and explains the manual fallback.
  assert.match(html, /id="pwa-install-button"[^>]*data-i18n="ui\.installPaint"/);
  assert.match(html, /id="pwa-install-action-status"[\s\S]*?aria-live="polite"/);
  assert.match(manager, /ui\.installStatusManual/);
  assert.match(manager, /ui\.installStatusReady/);
});

test('W4 text/studio/selection contracts (phase 1)', () => {
  // W4-01a: the shape "select after draw" checkbox sits at the top of the
  // "choose another shape" gallery, before the shape grid.
  const shapeGallery = html.match(/<div class="action-menu-items shape-gallery[\s\S]*?<div class="menu-checkbox shape-after-draw-row"[\s\S]*?<div class="shape-gallery-grid"/);
  assert.ok(shapeGallery, 'shape after-draw checkbox must precede the shape grid');
  // W4-12: Enter places text by default with Shift+Enter newline + OK button.
  assert.match(html, /id="text-enter-saves"/);
  assert.match(html, /data-i18n="ui\.textEnterSaves"/);
  assert.match(html, /id="text-enter-saves-note" data-i18n="ui\.textEnterSavesHint"/);
  const toolbar = read('js/ui/Toolbar.js');
  assert.match(toolbar, /getTextEnterSaves\(\) \{ return this\._textEnterSaves !== false; \}/);
  assert.match(read('js/core/constants.js'), /textEnterSaves: 'paint:text-enter-saves'/);
  const textTool = read('js/tools/TextTool.js');
  assert.match(textTool, /ctx\.getTextEnterSaves\?\.\(\) !== false/);
  assert.match(textTool, /!event\.shiftKey/);
  assert.match(textTool, /t\('ui\.textEditorOk'\)/);
  // W4-03: Brush preview canvas tracks its clipped fixed frame at the current DPR.
  const brushPanel = read('js/ui/BrushStudioPanel.js');
  const styles = read('css/styles.css');
  assert.match(brushPanel, /preview\.dataset\.tag = 'dom-canvas-brush-studio-preview';/);
  assert.match(
    brushPanel,
    /const previewWidth = Math\.max\(1, Math\.round\(logicalWidth \* pixelRatio\)\);/,
  );
  assert.match(
    brushPanel,
    /const previewHeight = Math\.max\(1, Math\.round\(logicalHeight \* pixelRatio\)\);/,
  );
  assert.match(brushPanel, /size,\s*spacing: state\.spacing,/);
  assert.match(brushPanel, /previewResizeObserver\?\.observe\(previewFrame\);/);
  assert.match(styles, /\.brush-studio-preview-frame\s*\{[^}]*height:\s*80px;[^}]*overflow:\s*hidden;/);
  assert.match(
    styles,
    /\.brush-studio-preview\s*\{[^}]*inset:\s*0;[^}]*width:\s*100%;[^}]*height:\s*100%;[^}]*overflow:\s*hidden;[^}]*pointer-events:\s*none;/,
  );
  // W4-05: slider-duplicated example rows collapse under an Advanced toggle.
  assert.match(read('js/ui/BrushStudioPanel.js'), /SLIDER_OWNED_IDS/);
  assert.match(read('js/ui/BrushStudioPanel.js'), /'brush-studio-advanced',\s*\{ defaultOpen: false \}/);
  assert.match(read('js/ui/BrushStudioPanel.js'), /'brush-studio-presets',\s*\{ defaultOpen: false \}/);
  assert.match(read('css/styles.css'), /\.brush-studio-advanced-toggle\s*\{[^}]*width:\s*100%;/);
  assert.match(read('css/styles.css'), /\.brush-studio-advanced-section\[open\]>.brush-studio-advanced-toggle/);
  // W4-07: the save-selection submenu is selection-gated and inner actions
  // disable together with the trigger.
  assert.match(html, /action-submenu-trigger[\s\S]*?data-requires-selection[\s\S]*?action-submenu-items/);
  assert.match(read('js/main.js'), /ui\.noSelectionSaveAs/);
});
