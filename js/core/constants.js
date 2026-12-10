// Shared names and limits. Feature modules should import these contracts
// instead of introducing another raw key or event string.

export const STORAGE_KEYS = Object.freeze({
	settings: 'omerpaint:settings',
	settingsTab: 'omerpaint:settings-tab',
	statusHistory: 'paint:status-history',
	colors: 'paint:colors',
	viewport: 'paint:viewport',
	legacyZoom: 'paint:zoom',
	legacyInitialZoom: 'paint:initial-zoom',
	selectedTool: 'paint:selected-tool',
	fontSize: 'paint:font-size',
	textStyles: 'paint:text-styles',
	textStyle: 'paint:text-style',
	textHistory: 'paint:text-history',
	textHistoryToolbar: 'paint:text-history-toolbar',
	textEnterSaves: 'paint:text-enter-saves',
	textLayerVisible: 'paint:text-layer-visible',
	toolStyles: 'paint:tool-styles',
	styleHistory: 'paint:style-history',
	brushState: 'paint:brush',
	showCurrentTool: 'paint:show-current-tool',
	colorInspectorCollapsed: 'paint:color-inspector-collapsed',
	panelLayout: 'paint:panel-layout',
	sidebarState: 'paint:sidebar-state',
	sidebarWidth: 'paint:sidebar-width',
	shapeSelectAfterDraw: 'paint:shape-select-after-draw',
	textSelectAfterDraw: 'paint:text-select-after-draw',
	selectedEmoji: 'paint:selected-emoji',
	selectedShape: 'paint:selected-shape',
	ribbonButtonState: 'paint:ribbon-button-state',
	pendingHistorySave: 'paint:pending-history-save',
	aiConnection: 'paint:ai-connection',
	workspaceStripVisible: 'paint:workspace-strip-visible',
});

// Shared open-hand icon path for visible Pan controls and drag affordances.
// The 20px viewBox contract keeps it identifiable at compact 12–16px sizes.
export const OPEN_HAND_ICON_PATH = 'M6.5 9V4.5a1 1 0 0 1 2 0V9V3.5a1 1 0 0 1 2 0V9V4.5a1 1 0 0 1 2 0V9V6a1 1 0 0 1 2 0v5.2c0 3.2-2.1 5.3-5.1 5.3H8.6c-1.6 0-2.8-.8-3.6-2.1L3.6 12a1.2 1.2 0 0 1 2.1-1.1L6.5 12V9Z';

export const EVENTS = Object.freeze({
	settingsChanged: 'paint:settings-changed',
	headerReady: 'paint:header-ready',
	documentChanged: 'paint:document-changed',
	selectionChanged: 'paint:selection-changed',
	historyChanged: 'paint:history-changed',
	storageError: 'paint:storage-error',
	textFontFamilyChanged: 'paint:text-font-family-change',
	openAdjustments: 'paint:open-adjustments',
	ribbonGroupVisibilityChange: 'paint:ribbon-group-visibility-change',
});

export const KEYBOARD_KEYS = Object.freeze({
	arrowUp: 'ArrowUp',
	arrowDown: 'ArrowDown',
	arrowLeft: 'ArrowLeft',
	arrowRight: 'ArrowRight',
	contextMenu: 'ContextMenu',
	f10: 'F10',
	arrows: Object.freeze(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']),
	horizontalArrows: Object.freeze(['ArrowLeft', 'ArrowRight']),
});

const shortcut = (action, label, defaultBinding, aliases = []) => Object.freeze({
	action,
	label,
	defaultBinding,
	aliases: Object.freeze(aliases),
});

export const SHORTCUT_ACTIONS = Object.freeze({
	undo: 'undo',
	redo: 'redo',
	selectAll: 'selectAll',
	deselect: 'deselect',
	copy: 'copy',
	cut: 'cut',
	paste: 'paste',
	save: 'save',
	open: 'open',
	newFile: 'newFile',
	deleteSelection: 'deleteSelection',
	selectTool: 'selectTool',
	pencilTool: 'pencilTool',
	brushTool: 'brushTool',
	fillTool: 'fillTool',
	eraserTool: 'eraserTool',
	textTool: 'textTool',
	eyedropperTool: 'eyedropperTool',
	zoomTool: 'zoomTool',
	panTool: 'panTool',
	nudgeUp: 'nudgeUp',
	nudgeDown: 'nudgeDown',
	nudgeLeft: 'nudgeLeft',
	nudgeRight: 'nudgeRight',
});

export const SELECTION_MODES = Object.freeze({
	rectangle: 'rect',
	lasso: 'lasso',
});

export const SHORTCUT_DEFINITIONS = Object.freeze([
	shortcut(SHORTCUT_ACTIONS.undo, 'Undo', 'mod+z'),
	shortcut(SHORTCUT_ACTIONS.redo, 'Redo', 'mod+y', ['mod+shift+z']),
	shortcut(SHORTCUT_ACTIONS.selectAll, 'Select all', 'mod+a'),
	shortcut(SHORTCUT_ACTIONS.copy, 'Copy', 'mod+c'),
	shortcut(SHORTCUT_ACTIONS.cut, 'Cut', 'mod+x'),
	shortcut(SHORTCUT_ACTIONS.paste, 'Paste', 'mod+v'),
	shortcut(SHORTCUT_ACTIONS.save, 'Save', 'mod+s'),
	shortcut(SHORTCUT_ACTIONS.open, 'Open', 'mod+o'),
	shortcut(SHORTCUT_ACTIONS.newFile, 'New image', 'mod+n'),
	shortcut(SHORTCUT_ACTIONS.deleteSelection, 'Delete selection', 'delete', ['backspace']),
	shortcut(SHORTCUT_ACTIONS.selectTool, 'Select tool', 's'),
	shortcut(SHORTCUT_ACTIONS.pencilTool, 'Pencil tool', 'p'),
	shortcut(SHORTCUT_ACTIONS.brushTool, 'Brush tool', 'b'),
	shortcut(SHORTCUT_ACTIONS.fillTool, 'Fill tool', 'f'),
	shortcut(SHORTCUT_ACTIONS.eraserTool, 'Eraser tool', 'e'),
	shortcut(SHORTCUT_ACTIONS.textTool, 'Text tool', 't'),
	shortcut(SHORTCUT_ACTIONS.eyedropperTool, 'Eyedropper tool', 'k'),
	shortcut(SHORTCUT_ACTIONS.zoomTool, 'Zoom tool', 'z'),
	shortcut(SHORTCUT_ACTIONS.panTool, 'Pan tool', 'h'),
	shortcut(SHORTCUT_ACTIONS.nudgeUp, 'Nudge selection up', 'arrowup', ['shift+arrowup']),
	shortcut(SHORTCUT_ACTIONS.nudgeDown, 'Nudge selection down', 'arrowdown', ['shift+arrowdown']),
	shortcut(SHORTCUT_ACTIONS.nudgeLeft, 'Nudge selection left', 'arrowleft', ['shift+arrowleft']),
	shortcut(SHORTCUT_ACTIONS.nudgeRight, 'Nudge selection right', 'arrowright', ['shift+arrowright']),
]);

export const DEFAULT_SHORTCUT_BINDINGS = Object.freeze(
	Object.fromEntries(SHORTCUT_DEFINITIONS.map(({ action, defaultBinding }) => [action, defaultBinding])),
);

export const HISTORY_VIEWS = Object.freeze({
	history: 'history',
	session: 'session',
});

export const DEFAULT_TEXT_FONT_FAMILY = "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
export const TEXT_FONT_FAMILIES = Object.freeze([
	Object.freeze({ label: 'System UI (Default Sans-Serif)', value: DEFAULT_TEXT_FONT_FAMILY }),
	...[
		'Arial',
		'Helvetica',
		'Times New Roman',
		'Courier New',
		'Georgia',
		'Verdana',
		'Impact',
		'Trebuchet MS',
		'Comic Sans MS',
		'Palatino Linotype',
		'Garamond',
		'Bookman Old Style',
		'Arial Black',
		'Tahoma',
		'Lucida Console',
		'Monaco',
		'Brush Script MT',
		'Century Gothic',
		'Copperplate',
		'serif',
		'sans-serif',
		'monospace',
	].map((value) => Object.freeze({ label: value, value })),
]);

// Phase 3 / step-01: the save-limit options live next to the setting so the
// validator, the two selects, and the migration check share one list.
export const HISTORY_LIMIT_OPTIONS = Object.freeze([0, 10, 20, 50, 100]);
export const TEXT_HISTORY_LIMIT_OPTIONS = Object.freeze([5, 10, 20, 50, 75, 100]);
export const AUTOSAVE_MODES = Object.freeze({
	lifecycle: 'lifecycle',
	all: 'all',
	interval: 'interval',
	actions10: 'actions10',
	manual: 'manual',
	legacyClose: 'close',
});
export const HISTORY_AUTOSAVE_MODES = Object.freeze([
	AUTOSAVE_MODES.lifecycle,
	AUTOSAVE_MODES.all,
	AUTOSAVE_MODES.interval,
	AUTOSAVE_MODES.actions10,
	AUTOSAVE_MODES.manual,
	AUTOSAVE_MODES.legacyClose,
]);
export const SESSION_AUTOSAVE_MODES = Object.freeze([
	AUTOSAVE_MODES.lifecycle,
	AUTOSAVE_MODES.all,
	AUTOSAVE_MODES.interval,
	AUTOSAVE_MODES.actions10,
]);
export const SESSION_SAVE_LIMIT_OPTIONS = Object.freeze([0, 10, 20, 50, 100]);
export const AUTOSAVE_INTERVAL_OPTIONS = Object.freeze([10, 30, 60, 300]);
export const HISTORY_AUTOSAVE_INTERVAL_OPTIONS = AUTOSAVE_INTERVAL_OPTIONS;
export const SESSION_AUTOSAVE_INTERVAL_OPTIONS = AUTOSAVE_INTERVAL_OPTIONS;
export const AUTOSAVE_INTERVAL_SECONDS_MIN = 10;
export const AUTOSAVE_INTERVAL_SECONDS_MAX = 3600;
export const isValidAutoSaveIntervalSeconds = (value) => Number.isInteger(Number(value))
	&& Number(value) >= AUTOSAVE_INTERVAL_SECONDS_MIN
	&& Number(value) <= AUTOSAVE_INTERVAL_SECONDS_MAX;
export const AUTOSAVE_ACTION_QUICK_OPTIONS = Object.freeze([5, 10, 20, 50]);
export const AUTOSAVE_ACTIONS_PER_SAVE = 10;
export const AUTOSAVE_ACTIONS_PER_SAVE_MIN = 1;
export const AUTOSAVE_ACTIONS_PER_SAVE_MAX = 1000;
export const isValidAutoSaveActionsPerSave = (value) => Number.isInteger(Number(value))
	&& Number(value) >= AUTOSAVE_ACTIONS_PER_SAVE_MIN
	&& Number(value) <= AUTOSAVE_ACTIONS_PER_SAVE_MAX;
export const INTERFACE_DENSITIES = Object.freeze(['compact', 'regular', 'wide']);
export const INTERFACE_SPACING_SCALES = Object.freeze([0.25, 0.5, 1, 1.5, 2]);

export const RIBBON_POSITIONS = Object.freeze({
	top: 'top',
	left: 'left',
	right: 'right',
	bottom: 'bottom',
	float: 'float',
});
export const RIBBON_DRAG_HANDLE_ICONS = Object.freeze({
	hand: 'hand',
	grip: 'grip',
});

export const CUSTOM_ACTION_LAYOUTS = Object.freeze({
	single: 'single',
	grid: 'grid',
});

export const CUSTOM_ACTION_DISPLAY_MODES = Object.freeze({
	labels: 'labels',
	icons: 'icons',
});

export const CUSTOM_ACTION_COMMANDS = Object.freeze({
	resizeCanvas: 'resizeCanvas',
	crop: 'crop',
	removeBackground: 'removeBackground',
	rotate90: 'rotate90',
	rotate180: 'rotate180',
	rotate270: 'rotate270',
	rotateFree: 'rotateFree',
	flipHorizontal: 'flipHorizontal',
	flipVertical: 'flipVertical',
	adjustments: 'adjustments',
	selectRectangle: 'selectRectangle',
	selectLasso: 'selectLasso',
});

export const CUSTOM_ACTIONS_RIBBON_GROUP_KEY = 'custom-actions';

export const RIBBON_GROUP_KEYS = Object.freeze([
	'file',
	'clipboard',
	'image',
	'tools',
	'shapes',
	'colors',
	'history',
	CUSTOM_ACTIONS_RIBBON_GROUP_KEY,
	'extras',
]);

export const DEFAULT_RIBBON_GROUP_ORDER = Object.freeze([
	'file',
	'clipboard',
	'image',
	'tools',
	'shapes',
	'colors',
	'history',
	'extras',
	'custom-actions',
]);

export const isValidRibbonGroupOrder = (value) => (
	Array.isArray(value)
	&& value.length === RIBBON_GROUP_KEYS.length
	&& value.every((key) => RIBBON_GROUP_KEYS.includes(key))
	&& new Set(value).size === value.length
);

// Split right-click gesture: a right press becomes a tool stroke only after
// the pointer moves this many pixels, so a clean right-click can open the
// canvas context menu while right-drag painting keeps working. Shared by
// ToolManager (tool routing) and the canvas context menu (menu open rule).
export const RIGHT_DRAG_THRESHOLD_PX = 4;

export const LIMITS = Object.freeze({
	maxHistoryEntries: 20,
	maxTextHistoryEntries: 100,
	maxStatusHistoryEntries: 50,
	maxCanvasDimension: 10000,
	maxImportPixels: 40 * 1024 * 1024,
});

export const STATUS_FLASH_DURATION = Object.freeze({
	presets: Object.freeze([0, 1000, 2200, 5000]),
	minMs: 100,
	maxMs: 60000,
	defaultMs: 5000,
});

export const isValidStatusFlashDuration = (value) => {
	const duration = Number(value);
	return Number.isFinite(duration)
		&& (STATUS_FLASH_DURATION.presets.includes(duration)
			|| (duration >= STATUS_FLASH_DURATION.minMs && duration <= STATUS_FLASH_DURATION.maxMs));
};

export const SCHEMA_VERSIONS = Object.freeze({
	settings: 1,
	document: 1,
	globalHistory: 2,
	workingCanvas: 1,
	viewport: 1,
});

export const DEFAULT_SETTINGS = Object.freeze({
	darkMode: false,
	showStatusBar: true,
	showColorInspector: true,
	showAiChat: false,
	interfaceDirection: 'auto',
	interfaceDensity: 'regular',
	interfaceSpacingScale: 1,
	textDirectionMode: 'auto',
	canvasBackground: 'none',
	solidBackgroundColor: '#ffffff',
	solidBackgroundColorCustomized: false,
	canvasViewportPadding: 10,
	canvasViewportBackgroundColor: '#808080',
	defaultCanvasSize: '800x600',
	defaultZoom: 100,
	showZoomReset: false,
	selectionResizeKeepAspect: true,
	selectionPreviewWithoutFrame: false,
	historyAutoSave: true,
	historyAutoSaveMode: 'lifecycle',
	historyAutoSaveIntervalSeconds: 60,
	historyAutoSaveActionsPerSave: AUTOSAVE_ACTIONS_PER_SAVE,
	historyLimit: 50,
	sessionAutoSave: true,
	sessionAutoSaveMode: 'lifecycle',
	sessionSaveLimit: 20,
	sessionAutoSaveIntervalSeconds: 60,
	sessionAutoSaveActionsPerSave: AUTOSAVE_ACTIONS_PER_SAVE,
	textHistoryLimit: 20,
	statusFlashDuration: STATUS_FLASH_DURATION.defaultMs,
	showStatusPointer: true,
	showStatusSelection: true,
	showStatusCanvasSize: true, // Retained storage key for the Show zoom slider setting.
	restoreLastImage: false,
	ribbonLayout: null,
	// Clipboard lives in File > More and Custom Actions starts hidden until
	// the user enables it or pins an action. The version migrates older
	// visibility preferences without overwriting explicit choices.
	ribbonVisibility: { clipboard: false, [CUSTOM_ACTIONS_RIBBON_GROUP_KEY]: false },
	ribbonGroupVisibilityVersion: 2,
	buttonVisibility: {},
	favoriteShapes: [],
	customActions: [],
	customActionsLayout: CUSTOM_ACTION_LAYOUTS.grid,
	customActionsDisplay: CUSTOM_ACTION_DISPLAY_MODES.labels,
	ribbonGroupOrder: DEFAULT_RIBBON_GROUP_ORDER,
	showRibbonGroupDragHandle: true,
	ribbonGroupDragHandleIcon: RIBBON_DRAG_HANDLE_ICONS.grip,
	showRotateInSelection: true,
	keepSelectionFrameFixed: false,
	shortcuts: DEFAULT_SHORTCUT_BINDINGS,
	adjustParams: {},
});
