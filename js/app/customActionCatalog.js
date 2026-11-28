import { SHORTCUT_ACTIONS } from '../core/constants.js';

export const CUSTOM_ACTION_DEFINITIONS = Object.freeze([
	Object.freeze({ id: SHORTCUT_ACTIONS.newFile, labelKey: 'ribbon.file.newDocument', iconSelector: '#btn-new', sourceSelector: '#btn-new' }),
	Object.freeze({ id: SHORTCUT_ACTIONS.open, labelKey: 'ribbon.file.openImage', iconSelector: '#btn-open', sourceSelector: '#btn-open' }),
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
