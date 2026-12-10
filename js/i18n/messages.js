// English-first localization contract.
//
// `t()` returns plain text for textContent, title, aria-label, and other
// attribute sinks. It deliberately does not construct HTML or accept markup
// templates; callers must not pass its result to innerHTML.

import { DEFAULT_LOCALE, localeCandidates, normalizeLocale } from './localeRegistry.js';
import {
	getAnnotatedMessageText,
	inspectMessageAnnotations,
	interpolateMessage,
	isAnnotatedMessage,
} from './messageAnnotations.js';
import { getRichTextPlainText, isRichTextMessage } from './richText.js';
import { ES_MESSAGES } from './catalogs/es.js';
import { UI_TEXT_KEYS } from './uiText.js';
import { PT_BR_MESSAGES, initializePtBr } from './catalogs/pt-br.js';
import { FR_MESSAGES, initializeFr } from './catalogs/fr.js';
import { DE_MESSAGES, initializeDe } from './catalogs/de.js';
import { AR_MESSAGES, initializeAr } from './catalogs/ar.js';
import { JA_MESSAGES, initializeJa } from './catalogs/ja.js';
import { HE_MESSAGES, initializeHe } from './catalogs/he.js';

export { DEFAULT_LOCALE, normalizeLocale } from './localeRegistry.js';
export { interpolateMessage };
export const I18N_LOCALE_STORAGE_KEY = 'paint:locale';

const deepFreeze = (value) => {
	if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
	Object.values(value).forEach((child) => deepFreeze(child));
	return Object.freeze(value);
};

export const EN_MESSAGES = deepFreeze({
	common: {
		appName: 'Paint',
		actions: {
			add: 'Add',
			apply: 'Apply',
			cancel: 'Cancel',
			clear: 'Clear',
			close: 'Close',
			confirm: 'Confirm',
			copy: 'Copy',
			cut: 'Cut',
			delete: 'Delete',
			discard: 'Discard',
			download: 'Download',
			import: 'Import',
			new: 'New',
			open: 'Open',
			paste: 'Paste',
			redo: 'Redo',
			rename: 'Rename',
			retry: 'Retry',
			save: 'Save',
			undo: 'Undo',
			ok: 'OK',
		},
	},
	ribbon: {
		groups: {
			clipboard: 'Clipboard',
			colors: 'Colors',
			customActions: 'Custom actions',
			file: 'File',
			history: 'History',
			image: 'Image',
			shapes: 'Shapes',
			tools: 'Tools',
		},
		file: {
			newDocument: 'New',
			openImage: 'Open image',
			importImage: 'Import image',
			saveImage: 'Save',
		},
		image: {
			cropToSelection: 'Crop to selection',
			moreActions: 'More image actions',
			resize: 'Resize',
		},
		tools: {
			colorPicker: 'Color picker',
			eraser: 'Eraser',
			fill: 'Fill',
			magnifier: 'Magnifier',
			pencil: 'Pencil',
			select: 'Select',
			text: 'Text',
		},
		annotations: {
			currentTool: 'Current tool: {tool}',
			more: 'More',
			moreTools: 'More tools',
			openOptions: 'Open options',
		},
	},
	settings: {
		title: 'Settings',
		language: 'Language',
		browserLanguage: 'Browser: {language}',
		languageDescription: 'Choose the language used by the Paint interface. More languages appear after review.',
		appearance: 'Appearance',
		storage: 'Storage',
		about: 'About',
			general: 'General',
		tools: 'Tools',
			canvas: 'Canvas',
			search: 'Search settings',
			languageReady: '{language} is ready',
			languagePlanned: '{language} is planned',
			resetConfirm: 'Reset all settings to their defaults? Colors, layout, tools, zoom, history preferences and other preferences will be reset. Saved images and history entries will not be deleted.',
			clearDataTitle: 'Clear all saved data',
			clearDataConfirm: 'Clear the saved canvas, workspace data, settings, and history? This cannot be undone.',
	},
	ui: {
		firstUseHelp: 'New here?', firstUseHelpTitle: 'Welcome to Paint', firstUseHelpBody: 'Choose a tool, draw or type on the canvas, then use Undo and History to adjust your work. More details are available in Settings and About.',
		featureGuideKicker: 'Quick tour', featureBrushTitle: 'Brush', featureBrushBody: 'Draw, choose a tip, adjust spacing and save presets.',
		featureBrushVisual: 'Brush and canvas preview', featureHistoryBody: 'Undo, redo and restore saved work locally.',
		featureHistoryVisual: 'History timeline preview', featureTextTitle: 'Text and emoji',
		featureTextBody: 'Write in LTR or RTL and place emojis on the canvas.', featureTextVisual: 'Text and emoji preview',
		featureGuideSettings: 'Open settings',
		crop: 'Crop', removeBackground: 'Remove Background', backgroundRemovalMode: 'Removal mode', backgroundRemovalColorKey: 'Color key (all matching pixels)', backgroundRemovalFloodFill: 'Flood fill (connected background)', backgroundRemovalSoftEdge: 'Soft edge (feathered alpha)', backgroundRemovalTolerance: 'Tolerance', backgroundRemovalSoftness: 'Edge softness', backgroundRemovalColor: 'Background color', backgroundRemovalSample: 'Sample', preview: 'Preview', noSelectionCrop: 'No Selection Area to Crop', openBackgroundRemovalOptions: 'Open background removal options', rotate: 'Rotate', rotate90: 'Rotate 90',
		rotate180: 'Rotate 180', rotate270: 'Rotate 270', freeRotate: 'Free Rotate', showRotateInSelection: 'Show Rotate in selection', keepSelectionFrameFixed: 'Keep selection frame fixed while rotating',
		selectionHandleSize: 'Selection handle size', selectionOutlineColor: 'Selection outline color',
		selectionActiveColor: 'Active selection outline color', selectionPreview: 'Previous selection without frame', selectionReset: 'Reset to Defaults',
		selectionLabel: 'Selection:', selectingArea: 'Selecting...', selectionMenu: 'Selection', selectAll: 'Select All', deselect: 'Deselect',
		selectRectangle: 'Rectangular Selection', selectLasso: 'Free-form Selection',
		selectionOptions: 'Selection options', shapeOptions: 'Shape options', textOptions: 'Text options',
		restoreRecentText: 'Restore recent text', searchRecentText: 'Search recent text',
		noRecentTextMatches: 'No recent text matches',
		noRecentTextInMemory: 'No text is stored in memory.',
		textHistoryLimit: 'Recent text history limit',
		textSettings: 'Text settings',
		showRibbonDragHandle: 'Show ribbon group drag handle', ribbonDragHandleIcon: 'Drag handle icon',
		ribbonDragHandleHand: 'Hand', ribbonDragHandleGrip: 'Grip',
		ribbonDragHandleSettings: 'Manage ribbon drag handle',
		textEnterSaves: 'Enter places the text', textEnterSavesHint: 'Enter places the text; Shift+Enter adds a new line. Tab reaches OK.',
		textEditorOk: 'OK (place text)',
		textLayerVisible: 'Show text layer', textLayerVisibleHint: 'Show the text-layer boxes when the pointer is over them. Off keeps the canvas clear until you place text.',
		autoScroll: 'Auto-scroll at viewport edges', autoScrollShort: 'Scroll while dragging near an edge.',
		autoScrollHint: 'When dragging a selection, scroll the viewport if the pointer reaches an edge.',
		clearRecentTextHistory: 'Clear recent text history',
		clearRecentTextHistoryConfirm: 'Are you sure you want to clear all recent text history?',
		flip: 'Flip', flipHorizontal: 'Flip Horizontal', flipVertical: 'Flip Vertical', showRecentTextToolbar: 'Show Recent text toolbar',
		systemUiDefaultFont: 'System UI (Default Sans-Serif)',
		selectTextAfterDraw: 'Select text after draw', textFocusHelp: 'Focus targets are safe; editing existing text remains deferred.',
		textStyle: 'Text style', outline: 'Outline', blackOutline: 'Black outline', blackOutlineStrokeWidth: 'Black outline width', blackOutlineStrokeColor: 'Black outline color', shadow: 'Shadow', neon: 'Neon', bold: 'Bold',
		textFontFamily: 'Text font family',
		textCopy: 'Copy text',
		resizeSummary: 'Current size: {currentWidth} × {currentHeight}px. New size: {newWidth} × {newHeight}px.',
		resizeNoChange: 'Resolution will stay the same: {width} × {height}px.',
		imageDimensionsInvalid: 'Image dimensions must be positive whole pixels.',
		imageDimensionLimit: 'Image is wider or taller than the canvas limit.',
		imagePixelLimit: 'Image exceeds the maximum canvas pixel limit.',
		imagePlacementDimensionLimit: 'Image placement would exceed the canvas dimension limit.',
		imagePlacementPixelLimit: 'Image placement would exceed the maximum canvas pixel limit.',
		brushSize: 'Brush size',
		brushOpacity: 'Brush opacity',
		brushFlow: 'Brush flow',
		brushOptions: 'Brush options',
		brushMoreOptions: 'More brush options',
		brushStudio: 'Brush',
		brushResetToDefault: 'Reset brush to default',
		brushHardness: 'Hardness',
		brushSpacing: 'Spacing',
		brushTipShape: 'Tip shape',
		brushStabilizer: 'Stabilizer',
		brushStrokePreview: 'Live brush stroke preview',
		brushPresets: 'Brush presets',
		brushSavePreset: 'Save current preset',
		brushHistory: 'Recent brushes',
		brushPressureSize: 'Pen pressure · size',
		brushPressureFlow: 'Pen pressure · flow',
		brushSpeedSize: 'Speed · size',
		brushSpeedFlow: 'Speed · flow',
		brushTipRound: 'Round tip',
		brushTipSoft: 'Soft tip',
		brushTipSquare: 'Square tip',
		brushTipDiamond: 'Diamond tip',
		brushTipEllipse: 'Ellipse tip',
		brushTipLine: 'Line tip',
		brushTipStar: 'Star tip',
		brushTipOctopus: 'Octopus tip',
		brushTipHeart: 'Heart tip',
		brushTipFlower: 'Flower tip',
		brushTipClover: 'Clover tip',
		brushTipCloud: 'Cloud tip',
		brushTipMoon: 'Moon tip',
		brushTipLightning: 'Lightning tip',
		brushTipLeaf: 'Leaf tip',
		brushTipTeardrop: 'Teardrop tip',
		brushTipHexagon: 'Hexagon tip',
		brushTipCross: 'Cross tip',
		brushTipPaw: 'Paw tip',
		brushTipSun: 'Sun tip',
		brushPresetPencil: 'Pencil',
		brushPresetHardRound: 'Hard Round',
		brushPresetSoftRound: 'Soft Round',
		brushPresetAirbrush: 'Airbrush',
		brushPresetMarker: 'Marker',
		brushCustomPreset: 'Custom {number}',
		brushHistoryTooltip: '{size}px brush · {opacity}% opacity',
		brushExamples: 'Examples',
		brushRoundness: 'Roundness',
		brushAngle: 'Angle',
		brushAngleJitter: 'Rotation jitter',
		brushScatter: 'Scatter',
		brushTexture: 'Texture',
		brushBlendMode: 'Blend mode',
		brushSaturation: 'Saturation',
		brushLightness: 'Lightness',
		brushBlendNormal: 'Normal',
		brushBlendMultiply: 'Multiply',
		brushBlendDarken: 'Darken',
		brushBlendLighten: 'Lighten',
		brushBlendScreen: 'Screen',
		brushBlendOverlay: 'Overlay',
		brushBlendSoftLight: 'Soft light',
		brushColorMode: 'Color mode',
		brushColorModeSingle: 'Single',
		brushColorModeRandom: 'Random',
		brushColorModeSeries: 'Series',
		brushStampColors: 'Stamp colors',
		brushMultipleShapes: 'Multiple shapes',
		brushRandomShape: 'Random shape',
		brushRandomShapeNeedsTwo: 'Select at least two shapes to use Random shape.',
		brushRandomSize: 'Random size (50%-200%)',
		brushBlendColorDodge: 'Color dodge',
		brushBlendColorBurn: 'Color burn',
		brushBlendDifference: 'Difference',
		restoreOverrideTitle: 'Restore Image by Override', restoreOverrideMessage: 'Replace the current canvas with this saved image? Unsaved changes will be lost.', restoreOverrideAction: 'Override',
		italic: 'Italic', underline: 'Underline', handPan: 'Hand / Pan', recentStyles: 'Recent styles', line: 'Line', arrow: 'Arrow',
		customActionsManage: 'Manage',
		customActionsManageAria: 'Manage custom actions',
		customActionsAvailable: 'Available actions',
		customActionsSelected: 'Your actions',
		customActionsInstructions: 'Right-click or drag ribbon actions here. Drag to reorder, or use the move controls.',
		customActionsLayout: 'Actions per line',
		customActionsLayoutSingle: 'One per line',
		customActionsLayoutGrid: 'Two per line',
		customActionsDisplay: 'Action labels',
		customActionsDisplayLabels: 'Icons and labels',
		customActionsDisplayIcons: 'Icons only',
		settingsSaveFailed: 'Settings could not be saved. Check this browser’s storage.',
		customActionsEmpty: 'No actions added yet.',
		customActionAdd: 'Add {action} to Custom actions',
		customActionRemove: 'Remove {action} from Custom actions',
		customActionMoveUp: 'Move {action} up',
		customActionMoveDown: 'Move {action} down',
		ribbonGroupDrag: 'Drag to move the {group} ribbon group; press Enter to manage it',
		customActionsSaveFailed: 'Custom actions could not be saved. Check this browser’s storage.',
		rectangle: 'Rectangle', rounded: 'Rounded', rightTriangle: 'Right Tri', diamond: 'Diamond', pentagon: 'Pentagon', hexagon: 'Hexagon',
		star: 'Star', heart: 'Heart', plus: 'Plus', doubleArrow: 'Du-Arrow', ellipse: 'Ellipse', triangle: 'Triangle', emoji: 'Emoji',
		selectAfterDraw: 'Select after draw', foreground: 'Foreground', background: 'Background', aiChat: 'AI Chat', extras: 'Extras',
		showRibbon: 'Show ribbon', sidebar: 'Sidebar', autoSaveLifecycle: 'Exit/refresh', fiftyImages: '50 images',
		openHistorySettings: 'Open', off: 'Off', tenImages: '10 images', twentyImages: '20 images', hundredImages: '100 images',
		actionsHistory: 'Actions: History', aiProvider: 'AI provider', connectionDetails: 'Connection details',
		aiHelp: 'Use Quick actions or type a supported command. I will show exactly what I apply.', send: 'Send',
		resizeCanvas: 'Resize canvas', quickSizes: 'Quick sizes', square: 'Square', a4Landscape: 'A4 landscape', a4Portrait: 'A4 portrait',
		fullHd: 'Full HD', squareCanvasSize: '1000 × 1000 (square)', a4LandscapeCanvasSize: 'A4 landscape (1123 × 794)', a4PortraitCanvasSize: 'A4 portrait (794 × 1123)', widthPx: 'Width (px)', heightPx: 'Height (px)', scalePercent: 'Scale (%)', wholeCanvas: 'Whole canvas', resizeTargetWholeCanvas: 'Target: Whole Canvas', resizeTargetSelection: 'Target: Active Selection', keepAspect: 'Maintain aspect ratio',
		zoom100: '100%', zoomTo100: 'Zoom to 100%',
		tabGeneral: 'GENERAL', tabCanvas: 'CANVAS', tabShortcuts: 'SHORTCUTS', tabHistory: 'HISTORY', tabRibbon: 'RIBBON', tabReleaseNotes: 'RELEASE NOTES',
		tabAbout: 'ABOUT', tabBrowser: 'BROWSER DATA', tabApp: 'APP', tabFeedback: 'FEEDBACK', darkMode: 'Dark Mode', showStatusBar: 'Show Status Bar', showColorInspector: 'Show Color Inspector',
		tabFooter: 'FOOTER', footerSettings: 'Footer', footerSettingsMenu: 'Footer settings',
		statusFlashDuration: 'Status message duration',
		oneSecond: '1 second', twoPointTwoSeconds: '2.2 seconds', fiveSeconds: '5 seconds',
		untilNextStatus: 'Until the next status', customStatusDuration: 'Custom duration (seconds)',
		statusHistoryTitle: 'Status message history',
		statusHistoryHelp: 'Newest first. Up to 50 messages are kept on this device.',
		statusHistoryEmpty: 'No status messages recorded yet.',
		statusHistoryStorageFailed: 'Status history could not be saved. Check this browser’s storage.',
		footerContextHelp: 'Status bar. Right-click or press Shift+F10 for the context menu.',
		showStatusPointer: 'Show pointer position',
		showStatusSelection: { format: 'rich-text', text: 'Show <strong>selection</strong> size' },
		showZoomSlider: { format: 'rich-text', text: 'Show zoom <strong>slider</strong>' },
		canvasBackground: 'Canvas Background', canvasViewportPadding: 'Canvas Viewport Padding', canvasViewportBackgroundColor: 'Canvas Viewport Background Color', solidColor: 'Solid Color', transparent: 'Transparent', transparentCheckerboard: 'Transparent Checkerboard',
		gridlines: 'Gridlines', selected: 'Selected:', defaultNewImage: 'Default new image', custom: 'Custom', initialZoom: 'Initial zoom',
		showZoomReset: 'Show the 100% zoom reset button',
		keyboardShortcuts: 'Keyboard shortcuts', shortcutHelp: 'Focus a shortcut field, press the keys you want, then leave the field. Changes are saved in this browser.',
		defaultsActive: 'Defaults are active.', autoSaveHistory: 'Auto-save to History', restoreLastImage: 'Load last image on startup',
		autoSaveSession: 'Auto-save to Session',
		autoSaveHistoryWhen: { format: 'rich-text', text: 'Auto-save <strong>History</strong> when' },
		autoSaveSessionWhen: { format: 'rich-text', text: 'Auto-save <strong>Session</strong> when' },
		sessionAutoSaveLifecycle: 'Exit/refresh', sessionAutoSaveAll: 'Every snapshot',
		sessionAutoSaveInterval: 'At a timed interval', sessionAutoSaveActionsCount: 'Every {count} actions',
		sessionAutoSaveActionsPerSave: 'Actions per save',
		sessionAutoSaveIntervalLength: 'Interval', sessionSaveLimit: 'Session save limit',
		sessionSeconds: 'seconds',
		sessionInterval10Seconds: '10 seconds', sessionInterval30Seconds: '30 seconds',
		sessionInterval1Minute: '1 minute', sessionInterval5Minutes: '5 minutes',
		restoreHelp: 'Off starts with a blank canvas. When enabled, Paint restores the last image saved in this browser. The header is ready first; the paint area can take longer while the image loads.',
		allAutomaticEvents: 'All automatic events', onlyManual: 'Only manually (Save Current button)', saveLimit: 'Save limit',
		exportAllHistory: 'Export All History', ribbon: 'Ribbon', ribbonHelp: 'Choose which ribbon groups are visible. Detailed group options open in the sidebar.',
		position: 'Position', tab: 'Tab',
		openGroupSettingsTab: 'Open {group} settings tab',
		top: 'Top', left: 'Left', right: 'Right', bottom: 'Bottom', floating: 'Floating', aboutPaint: 'About paint',
		aboutPaintText: 'paint is a local-first browser drawing workspace built for fast, private image editing.', version: 'Version', loading: 'Loading…', loadingHeader: 'Loading header…', loadingPaintArea: 'Loading paint area…',
		loadingApp: 'Loading app…',
		activity: 'Activity', storedData: 'Browser storage used (estimate)', freeSpace: 'Free space', usage: 'Usage', usagePercent: 'Usage ({percent}%)', storageQuota: 'Browser storage quota (estimate)', resetSettings: 'Reset Settings', clearData: 'Clear Data',
		browserData: 'Browser & device information', browserPrivacy: 'Shown locally on this device. Paint does not send this information anywhere.',
		browserName: 'Browser', browserSystem: 'System', browserDevice: 'Device type', browserDisplay: 'Screen / viewport', browserPixelRatio: 'Display scale',
		browserCapacity: 'CPU / memory estimate', browserLanguageZone: 'Language / time zone', browserBattery: 'Battery', browserNetwork: 'Network status',
		browserPointer: 'Live pointer position', browserUserAgent: 'User agent', browserShowLocation: 'Show my location',
		browserLocationOff: 'Location is only requested when you select this button.',
		browserUnavailable: 'Web pages cannot read your IP address, ISP, running processes, or installed extensions. Paint does not create a browser fingerprint.',
		browserValueUnavailable: 'Not available in this browser', browserMobile: 'Mobile', browserDesktop: 'Desktop', browserTouchCapable: 'Touch-capable',
		browserCores: 'cores', browserGigabytes: 'GB (approx.)', browserOnline: 'Online', browserOffline: 'Offline', browserCharging: 'charging',
		browserPointerIdle: 'Move the pointer over the page', browserLocationUnavailable: 'Location is not available in this browser.',
		browserLocationRequest: 'Waiting for location permission…', browserLocationDenied: 'Location permission was denied.',
		browserLocationError: 'Location could not be determined.', browserCoordinates: '{latitude}, {longitude} (±{accuracy} m)',
		expandColorInspector: 'Expand color inspector', collapseColorInspector: 'Collapse color inspector',
		saveAs: 'Save as', saveImageAs: 'Save image as', saveSelectionAs: 'Save selection as',
		noSelectionSaveAs: 'Select an area first to save it as an image.',
		canvasContextMenu: 'Canvas actions', formatPng: 'PNG image', formatJpeg: 'JPEG image', formatWebp: 'WebP image',
		exportFormatUnavailable: 'This image format is not supported by your browser.', exportFailed: 'The image could not be exported.',
		exportedImage: 'Downloaded as {format}', currentVersion: 'Current version:', updateNow: 'Update now',
		installNoPrompt: 'This browser does not offer a direct install prompt. Use its browser menu to install Paint.',
		releaseNotes: 'Release notes', releaseNotesHelp: 'What is new in each version. Newest first.', installUpdates: 'Install & updates',
		installHelp: 'Install Paint as an app for a focused window and quick launch. Availability depends on your browser.',
		installPaint: 'Install paint', checkingInstall: 'Checking install options…', versionUpdates: 'Version updates',
		updateHelp: 'Paint checks for a newer version and reports the result here. Nothing is applied until you select Update now.',
		checkUpdates: 'Check for updates', offlineUse: 'Offline use',
		offlineHelp: 'Prepare the app files currently available for use without an internet connection.',
		prepareOffline: 'Prepare offline use', checkingOffline: 'Checking offline shell…', feedbackSupport: 'Feedback & support',
		installStatusInstalled: 'Paint is installed on this device.', installStatusReady: 'Ready to install from this browser.',
		installStatusManual: 'Use your browser menu to install. On iPhone or iPad, use Share → Add to Home Screen.',
		installing: 'Installing Paint…',
		updateReady: 'A new version is ready. Finish the current edit, then select Update now.',
		updateBlockedAutosaveFailed: 'Update ready. Autosave has not finished safely. Resolve the storage warning or download a copy before updating.',
		updateBlockedAutosaveStarting: 'Update ready. Autosave is still starting. Try again in a moment.',
		updateBlockedAutosaveDisabled: 'Update ready. Automatic recovery is off. Save or download the image before updating.',
		updateSaving: 'Update ready. Saving the latest canvas change before applying it.',
		updateFinishEdit: 'Update ready. Finish the current edit, then reload to apply it.',
		offlineShellReady: 'All current app features are included in the offline shell.',
		offlineLoadFirst: 'Load Paint once while online before preparing offline use.',
		offlinePreparing: 'Preparing all Paint features for offline use…',
		offlinePrepared: 'Offline use is ready. Paint can open without internet.',
		offlineRetryOnline: 'Offline preparation needs a connection. Try again while online.',
		checkingUpdates: 'Checking for updates…', updateApplying: 'Applying the update…',
		upToDate: 'Paint is up to date.', updateUnavailable: 'Update check is unavailable right now.',
		showAiChat: 'Show AI Chat', autoSaveLabel: 'Auto-save', saveLimitLabel: 'Limit', use: 'Use', default: 'Default',
		shortcutAlreadyAssigned: 'That shortcut is already assigned.',
		shortcutSaved: '{action} shortcut saved.',
		shortcutReset: '{action} reset to default.',
		pointerIdle: 'Pointer: -',
		aiReadyLocal: 'Ready: local actions only', connected: 'Connected', customPalette: 'Custom palette', defaultSelectedColor: 'Default selected color', useCurrent: 'Use current', actionsSession: 'Actions: Session', showEntireGroup: 'Show Entire Group', showCurrentTool: 'Show Current tool', historyItemDeleted: 'History item deleted', loadedFromHistory: 'Loaded from history', restoredSessionStep: 'Restored session step',
		toolbarView: 'Toolbar view', toolsHeader: 'Tools Header', palettePicker: 'Color palette', palettePreset1: 'Palette 1 (default)', palettePreset2: 'Palette 2 (classic)', paletteCustom: 'Custom (saved)', paletteSaveCurrent: 'Save current', paletteSwatch: 'Palette color {hex}', palettePagePrevious: 'Previous palette', palettePageNext: 'Next palette',
		providerWebsiteSafe: 'Use the provider website; no credentials are stored here.', currentImageCopied: 'Current image copied. Open the provider website and paste it into the chat.', imageClipboardUnavailable: 'Image clipboard is unavailable in this browser. Export the image and upload it on the provider website.', imageCopyFailed: 'The image could not be copied. Export it and upload it on the provider website.',
		interfaceDirection: 'Interface direction', interfaceDensity: 'Interface density',
		interfaceDensityHelp: 'Adjusts ribbon height and spacing. Canvas content is unchanged.',
		interfaceDensityCompact: 'Compact', interfaceDensityRegular: 'Regular', interfaceDensityWide: 'Wide',
		interfaceSpacingScale: 'Spacing scale', interfaceSpacingQuarter: '25%', interfaceSpacingHalf: '50%',
		interfaceSpacingNormal: '100%', interfaceSpacingWide: '150%', interfaceSpacingDouble: '200%',
		textDirection: 'Text direction', directionAuto: 'Automatic', directionLtr: 'Left to right', directionRtl: 'Right to left',
		feedbackHelp: 'Your feedback is important because it helps prioritize fixes, accessibility improvements, and features that make paint useful in real workflows.',
		issueHelp: 'If something feels broken or confusing, please open a GitHub issue with what you expected, what happened, and-when possible-steps to reproduce it.',
		openIssue: 'Open a new GitHub issue', browseIssues: 'Browse existing issues', startNewImage: 'Start new image?', unsavedChanges: 'Unsaved changes will be lost.',
		pleaseConfirm: 'Please confirm', continue: 'Continue', providerPrivacy: 'Paint never asks for, stores, or receives your provider password or API key.',
		openProvider: 'Open provider website', copyCurrentImage: 'Copy current image',
		showLabel: 'Show {label}', settingsAlwaysVisible: '{group} (Settings always visible)',
		selectionMode: 'Selection mode', selectionRectangle: 'Rectangle', selectionFree: 'Free',
		quickAdjustments: 'Quick adjustments', countImages: '{count} images', onlyManualShort: 'Only manually', freeRotatePrompt: 'Enter the rotation angle in degrees.',
		mirrorVisibility: 'Visibility', mirrorVisibilityNote: 'Show/hide controls live here (collapsed by default).',
		mirrorDrawing: 'Drawing', mirrorAdvanced: 'Advanced', mirrorAllShapes: 'All shapes',
		mirrorFavorites: 'Favorites', mirrorSize: 'Size', mirrorOpacity: 'Opacity', mirrorLineSize: 'Line size',
		mirrorSearchShapes: 'Search shapes', mirrorNoShapeMatches: 'No matching shapes',
		mirrorNoFavorites: 'No favorite shapes yet.',
		adjustments: 'Adjustments', adjustment: 'Adjustment', adjustmentTarget: 'Apply to',
		adjustmentDocument: 'Entire image', adjustmentSelection: 'Selection', adjustmentBrushArea: 'Painted area',
		adjustmentValue: 'Amount', adjustmentPaintMask: 'Paint mask', adjustmentFinishMask: 'Finish mask',
		adjustmentClearMask: 'Clear mask', adjustmentInvertMask: 'Invert mask', adjustmentReset: 'Reset',
		adjustmentInvert: 'Invert', adjustmentBrightness: 'Brightness', adjustmentContrast: 'Contrast',
		adjustmentHue: 'Hue', adjustmentSaturation: 'Saturation', adjustmentBlur: 'Blur',
		adjustmentWarmCold: 'Warm / Cold', adjustmentPixelize: 'Pixelize', adjustmentNoise: 'Noise',
		adjustmentPattern: 'Image pattern', adjustmentNoSelection: 'Select an area before applying this adjustment.',
		adjustmentMaskEmpty: 'Paint a brush area before applying this adjustment.',
		toggleFavorite: 'Toggle favorite', historyPreferences: 'Preferences',
	},
	history: {
		title: 'History',
		global: 'History',
		session: 'Session',
		saveCurrent: 'Save Current',
		exportAll: 'Export All',
		clearAll: 'Clear All',
		noHistory: 'No history found',
		noSessionSteps: 'No session steps yet - draw something first',
		restoreSessionStep: 'Restore session step',
		deleteSessionStep: 'Delete session step',
		clearTitle: 'Clear history',
		clearConfirm: 'Are you sure you want to permanently delete all saved history? This cannot be undone.',
	},
	notepad: {
		title: 'Notes',
		empty: 'No notes yet',
		addNote: 'Add note',
		renameNote: 'Rename note',
		deleteNote: 'Delete note',
		noteTitle: 'Note title',
		placeholder: 'Write a note…',
		storageUnavailable: 'Notes are available for this visit, but could not be saved.',
		quotaExceeded: 'Notes could not be saved because browser storage is full.',
	},
	status: {
		pointer: 'Pointer: {position}',
		selection: 'Selection: {selection}',
		saved: 'Saved',
		restoredRecentImage: 'Restored recent image',
		imageOpened: 'Opened {name}',
		imageImported: 'Imported {name}',
		copied: 'Copied',
		textCopyFailed: 'Text could not be copied.',
		canvasAllocationFailed: 'The browser could not allocate memory for this canvas size.',
		pasted: 'Pasted',
		storageError: 'Could not save your work. Your image is still open.',
		undoSnapshotSkipped: 'Undo snapshot skipped to protect memory.',
		downloadReady: 'Download ready',
		historySaved: 'History image saved',
		noSessionStepsToExport: 'No session steps to export',
		exportedSessionImages: 'Exported {count} session images',
		noHistoryToExport: 'No history to export',
		exportedImages: 'Exported {count} images',
		historyAutoSaveOn: 'History auto-save on',
		historyAutoSaveOff: 'History auto-save off',
		historyCleared: 'History cleared',
	},
});

initializePtBr(EN_MESSAGES);
initializeFr(EN_MESSAGES);
initializeDe(EN_MESSAGES);
initializeAr(EN_MESSAGES);
initializeJa(EN_MESSAGES);
initializeHe(EN_MESSAGES);

export const MESSAGE_CATALOGS = deepFreeze({
	[DEFAULT_LOCALE]: EN_MESSAGES,
	es: ES_MESSAGES,
	'pt-br': PT_BR_MESSAGES,
	fr: FR_MESSAGES,
	de: DE_MESSAGES,
	ar: AR_MESSAGES,
	ja: JA_MESSAGES,
	he: HE_MESSAGES,
});

// This is the current markup/module usage contract. New data-i18n attributes
// or `t()` calls should add their key here until the future source scanner is
// introduced, so a missing English fallback cannot silently reach users.
export const REQUIRED_MESSAGE_KEYS = Object.freeze([
	'common.appName',
	'common.actions.cancel',
	'common.actions.close',
	'common.actions.save',
	'common.actions.undo',
	'common.actions.redo',
	'ribbon.groups.file',
	'ribbon.groups.tools',
	'ribbon.annotations.currentTool',
	'settings.title',
	'settings.language',
	'settings.languageDescription',
	'settings.general',
	'settings.search',
	'settings.languageReady',
	'settings.languagePlanned',
	'history.title',
	'history.session',
	'history.noSessionSteps',
	'notepad.title',
	'notepad.empty',
	'status.saved',
	'status.undoSnapshotSkipped',
	'ui.restoreRecentText',
	'ui.clearRecentTextHistory',
	...new Set(Object.values(UI_TEXT_KEYS)),
]);

const getMessageValue = (catalog, key) => {
	if (!catalog || typeof catalog !== 'object') return undefined;
	const segments = textValue(key).split('.').filter(Boolean);
	if (segments.length === 0) return undefined;
	let value = catalog;
	for (const segment of segments) {
		if (!value || typeof value !== 'object' || !hasOwn(value, segment)) return undefined;
		value = value[segment];
	}
	return value;
};

const hasOwn = (value, key) => Object.prototype.hasOwnProperty.call(value, key);

const textValue = (value) => {
	if (value === null || value === undefined) return '';
	return String(value).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
};

export const getMessageTemplate = (catalog, key) => {
	const message = getMessageValue(catalog, key);
	if (isRichTextMessage(message)) return getRichTextPlainText(message.text);
	return getAnnotatedMessageText(message);
};

export const listMessageKeys = (catalog, prefix = '') => {
	if (!catalog || typeof catalog !== 'object') return [];
	return Object.entries(catalog).flatMap(([name, value]) => {
		const key = prefix ? `${prefix}.${name}` : name;
		if (typeof value === 'string' || isAnnotatedMessage(value) || isRichTextMessage(value)) return [key];
		return listMessageKeys(value, key);
	});
};

export const ANNOTATED_MESSAGE_KEYS = Object.freeze(listMessageKeys(EN_MESSAGES)
	.filter((key) => isAnnotatedMessage(getMessageValue(EN_MESSAGES, key))));

export const RICH_TEXT_MESSAGE_KEYS = Object.freeze(listMessageKeys(EN_MESSAGES)
	.filter((key) => isRichTextMessage(getMessageValue(EN_MESSAGES, key))));

export const getMessageDefinition = (catalog, key) => getMessageValue(catalog, key);

const toKeyList = (keys) => {
	if (typeof keys === 'string') return [keys];
	if (!keys || typeof keys[Symbol.iterator] !== 'function') return [];
	return [...keys];
};

export const findMissingMessageKeys = (keys, catalog = EN_MESSAGES) => [...new Set(toKeyList(keys))]
	.filter((key) => getMessageTemplate(catalog, key) === undefined);

export const assertMessageCoverage = (keys, catalog = EN_MESSAGES) => {
	const missing = findMissingMessageKeys(keys, catalog);
	if (missing.length > 0) throw new Error(`Missing English message keys: ${missing.join(', ')}`);
	return true;
};

// Rich Text messages are validated and rendered through the safe DOM parser.
export const findMarkupMessageKeys = (catalog = EN_MESSAGES) => listMessageKeys(catalog)
	.filter((key) => !isRichTextMessage(getMessageValue(catalog, key)))
	.filter((key) => /[<>]/.test(getMessageTemplate(catalog, key) || ''));

export const findInvalidAnnotatedMessages = (catalog = EN_MESSAGES) => ANNOTATED_MESSAGE_KEYS
	.flatMap((key) => {
		const message = getMessageDefinition(catalog, key);
		if (message === undefined) return [`missing:${key}`];
		const inspected = inspectMessageAnnotations(message);
		return inspected.errors.map((error) => `${key}:${error}`);
	});

const resolveCatalogs = (catalogs) => {
	const source = catalogs && typeof catalogs === 'object' ? catalogs : {};
	const resolved = { [DEFAULT_LOCALE]: EN_MESSAGES };
	Object.entries(source).forEach(([locale, catalog]) => {
		if (catalog && typeof catalog === 'object') resolved[normalizeLocale(locale)] = catalog;
	});
	return resolved;
};

const readStoredLocale = (storage, storageKey) => {
	try { return storage?.getItem?.(storageKey) || null; } catch { return null; }
};

const writeStoredLocale = (storage, storageKey, locale) => {
	try { storage?.setItem?.(storageKey, locale); } catch {}
};

export const createI18n = ({
	locale,
	catalogs = MESSAGE_CATALOGS,
	storage = null,
	storageKey = I18N_LOCALE_STORAGE_KEY,
} = {}) => {
	const availableCatalogs = resolveCatalogs(catalogs);
	let activeLocale = normalizeLocale(locale ?? readStoredLocale(storage, storageKey));

	const templateFor = (key) => {
		for (const candidate of localeCandidates(activeLocale)) {
			const template = getMessageTemplate(availableCatalogs[candidate], key);
			if (template !== undefined) return template;
		}
		return getMessageTemplate(EN_MESSAGES, key);
	};

	const t = (key, variables = {}) => {
		const template = templateFor(key);
		if (template === undefined) return `[missing:${textValue(key)}]`;
		return interpolateMessage(template, variables);
	};

	return Object.freeze({
		t,
		getTemplate: (key) => templateFor(key),
		getMessage: (key) => {
			for (const candidate of localeCandidates(activeLocale)) {
				const message = getMessageValue(availableCatalogs[candidate], key);
				if (message !== undefined) return message;
			}
			return getMessageValue(EN_MESSAGES, key);
		},
		getLocale: () => activeLocale,
		setLocale: (nextLocale, { persist = true } = {}) => {
			activeLocale = normalizeLocale(nextLocale);
			if (persist) writeStoredLocale(storage, storageKey, activeLocale);
			return activeLocale;
		},
		has: (key) => templateFor(key) !== undefined,
		getCatalog: (locale = activeLocale) => {
			for (const candidate of localeCandidates(locale)) {
				if (availableCatalogs[candidate]) return availableCatalogs[candidate];
			}
			return EN_MESSAGES;
		},
	});
};

// Stable convenience export for feature modules that need a locale-aware text
// sink without passing the controller through every constructor.
const defaultI18n = createI18n({ locale: DEFAULT_LOCALE });
export const t = (key, variables = {}) => defaultI18n.t(key, variables);
export const setDefaultLocale = (locale) => defaultI18n.setLocale(locale, { persist: false });
