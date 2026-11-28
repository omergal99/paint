import { CUSTOM_ACTION_COMMANDS, SHORTCUT_ACTIONS } from '../core/constants.js';

export const CUSTOM_ACTION_DEFINITIONS = Object.freeze([
	Object.freeze({ id: SHORTCUT_ACTIONS.newFile, labelKey: 'ribbon.file.newDocument', iconSelector: '#btn-new', sourceSelector: '#btn-new' }),
	Object.freeze({ id: SHORTCUT_ACTIONS.open, labelKey: 'ribbon.file.openImage', toolbarLabelKey: 'common.actions.open', iconSelector: '#btn-open', sourceSelector: '#btn-open' }),
	Object.freeze({ id: SHORTCUT_ACTIONS.save, labelKey: 'ribbon.file.saveImage', iconSelector: '#btn-save', sourceSelector: '#btn-save' }),
	Object.freeze({ id: SHORTCUT_ACTIONS.undo, labelKey: 'common.actions.undo', iconSelector: '#btn-undo', sourceSelector: '#btn-undo' }),
	Object.freeze({ id: SHORTCUT_ACTIONS.redo, labelKey: 'common.actions.redo', iconSelector: '#btn-redo', sourceSelector: '#btn-redo' }),
	Object.freeze({ id: SHORTCUT_ACTIONS.copy, labelKey: 'common.actions.copy', iconSelector: '#btn-copy', sourceSelector: '#btn-copy, #btn-file-copy' }),
	Object.freeze({ id: SHORTCUT_ACTIONS.cut, labelKey: 'common.actions.cut', iconSelector: '#btn-cut', sourceSelector: '#btn-cut, #btn-file-cut' }),
	Object.freeze({ id: SHORTCUT_ACTIONS.paste, labelKey: 'common.actions.paste', iconSelector: '#btn-paste', sourceSelector: '#btn-paste, #btn-file-paste' }),
	Object.freeze({ id: SHORTCUT_ACTIONS.selectAll, labelKey: 'ui.selectAll', iconSelector: '#btn-select-all', sourceSelector: '#btn-select-all' }),
	Object.freeze({ id: SHORTCUT_ACTIONS.deselect, labelKey: 'ui.deselect', iconSelector: '#btn-deselect', sourceSelector: '#btn-deselect' }),
	Object.freeze({ id: SHORTCUT_ACTIONS.selectTool, labelKey: 'ribbon.tools.select', iconSelector: 'button[data-tool="select"]', sourceSelector: 'button[data-tool="select"]' }),
	Object.freeze({ id: SHORTCUT_ACTIONS.pencilTool, labelKey: 'ribbon.tools.pencil', iconSelector: 'button[data-tool="pencil"]', sourceSelector: 'button[data-tool="pencil"]' }),
	Object.freeze({ id: SHORTCUT_ACTIONS.brushTool, labelKey: 'ui.brushStudio', iconSelector: 'button[data-tool="brush"]', sourceSelector: 'button[data-tool="brush"]' }),
	Object.freeze({ id: SHORTCUT_ACTIONS.fillTool, labelKey: 'ribbon.tools.fill', iconSelector: 'button[data-tool="fill"]', sourceSelector: 'button[data-tool="fill"]' }),
	Object.freeze({ id: SHORTCUT_ACTIONS.eraserTool, labelKey: 'ribbon.tools.eraser', iconSelector: 'button[data-tool="eraser"]', sourceSelector: 'button[data-tool="eraser"]' }),
	Object.freeze({ id: SHORTCUT_ACTIONS.textTool, labelKey: 'ribbon.tools.text', iconSelector: 'button[data-tool="text"]', sourceSelector: 'button[data-tool="text"]' }),
	Object.freeze({ id: SHORTCUT_ACTIONS.eyedropperTool, labelKey: 'ribbon.tools.colorPicker', iconSelector: 'button[data-tool="eyedropper"]', sourceSelector: 'button[data-tool="eyedropper"]' }),
	Object.freeze({ id: SHORTCUT_ACTIONS.zoomTool, labelKey: 'ribbon.tools.magnifier', iconSelector: 'button[data-tool="zoom"]', sourceSelector: 'button[data-tool="zoom"]' }),
	Object.freeze({ id: SHORTCUT_ACTIONS.panTool, labelKey: 'ui.handPan', iconSelector: 'button[data-tool="pan"]', sourceSelector: 'button[data-tool="pan"]' }),
	Object.freeze({ id: CUSTOM_ACTION_COMMANDS.resizeCanvas, labelKey: 'ui.resizeCanvas', toolbarLabelKey: 'ribbon.image.resize', iconSelector: '#btn-resize-quick', sourceSelector: '#btn-resize-quick, #btn-canvas-size' }),
	Object.freeze({ id: CUSTOM_ACTION_COMMANDS.crop, labelKey: 'ribbon.image.cropToSelection', toolbarLabelKey: 'ui.crop', iconSelector: '#btn-crop', sourceSelector: '#btn-crop' }),
	Object.freeze({ id: CUSTOM_ACTION_COMMANDS.removeBackground, labelKey: 'ui.removeBackground', iconSelector: '#btn-remove-bg', sourceSelector: '#btn-remove-bg' }),
	Object.freeze({ id: CUSTOM_ACTION_COMMANDS.rotate90, labelKey: 'ui.rotate90', toolbarLabelKey: 'ui.rotate90', iconSelector: '#btn-rotate-90', sourceSelector: '#btn-rotate-90' }),
	Object.freeze({ id: CUSTOM_ACTION_COMMANDS.rotate180, labelKey: 'ui.rotate180', toolbarLabelKey: 'ui.rotate180', iconSelector: '#btn-rotate-180', sourceSelector: '#btn-rotate-180' }),
	Object.freeze({ id: CUSTOM_ACTION_COMMANDS.rotate270, labelKey: 'ui.rotate270', toolbarLabelKey: 'ui.rotate270', iconSelector: '#btn-rotate-270', sourceSelector: '#btn-rotate-270' }),
	Object.freeze({ id: CUSTOM_ACTION_COMMANDS.rotateFree, labelKey: 'ui.freeRotate', toolbarLabelKey: 'ui.rotate', iconSelector: '#btn-rotate-free', sourceSelector: '#btn-rotate-free' }),
	Object.freeze({ id: CUSTOM_ACTION_COMMANDS.flipHorizontal, labelKey: 'ui.flipHorizontal', iconSelector: '#btn-flip-horizontal', sourceSelector: '#btn-flip-horizontal' }),
	Object.freeze({ id: CUSTOM_ACTION_COMMANDS.flipVertical, labelKey: 'ui.flipVertical', iconSelector: '#btn-flip-vertical', sourceSelector: '#btn-flip-vertical' }),
	Object.freeze({ id: CUSTOM_ACTION_COMMANDS.adjustments, labelKey: 'ui.adjustments', iconSelector: '#btn-adjustments', sourceSelector: '#btn-adjustments' }),
	Object.freeze({ id: CUSTOM_ACTION_COMMANDS.selectRectangle, labelKey: 'ui.selectRectangle', iconSelector: '#btn-select-rectangle', sourceSelector: '#btn-select-rectangle' }),
	Object.freeze({ id: CUSTOM_ACTION_COMMANDS.selectLasso, labelKey: 'ui.selectLasso', iconSelector: '#btn-select-lasso', sourceSelector: '#btn-select-lasso' }),
]);

const CUSTOM_ACTION_IDS = new Set(CUSTOM_ACTION_DEFINITIONS.map(({ id }) => id));

export const isValidCustomActionList = (value) => (
	Array.isArray(value)
	&& value.every((id) => typeof id === 'string' && CUSTOM_ACTION_IDS.has(id))
	&& new Set(value).size === value.length
);

export const normalizeCustomActionIds = (value) => {
	if (!Array.isArray(value)) return [];
	const seen = new Set();
	return value.filter((id) => {
		if (!CUSTOM_ACTION_IDS.has(id) || seen.has(id)) return false;
		seen.add(id);
		return true;
	});
};
