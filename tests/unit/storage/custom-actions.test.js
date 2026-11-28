import assert from 'node:assert/strict';
import test from 'node:test';
import {
	CUSTOM_ACTION_DISPLAY_MODES,
	CUSTOM_ACTION_LAYOUTS,
	DEFAULT_SETTINGS,
	DEFAULT_RIBBON_GROUP_ORDER,
	STORAGE_KEYS,
} from '../../../js/core/constants.js';
import { createPaintSettingsStore } from '../../../js/app/settingsStore.js';

const createStorage = (initialValue) => {
	const values = new Map(initialValue ? [[STORAGE_KEYS.settings, JSON.stringify(initialValue)]] : []);
	return {
		getItem: (key) => values.get(key) ?? null,
		setItem: (key, value) => values.set(key, String(value)),
	};
};

test('Custom Actions persist their ordered IDs and restore them from local settings', () => {
	const storage = createStorage();
	const settings = createPaintSettingsStore({ storage });
	assert.deepEqual(settings.get().customActions, DEFAULT_SETTINGS.customActions);
	assert.equal(settings.get().customActionsLayout, CUSTOM_ACTION_LAYOUTS.grid);
	assert.equal(settings.get().customActionsDisplay, CUSTOM_ACTION_DISPLAY_MODES.labels);
	assert.deepEqual(settings.get().ribbonGroupOrder, DEFAULT_RIBBON_GROUP_ORDER);

	const result = settings.set({
		customActions: ['pencilTool', 'brushTool'],
		customActionsLayout: CUSTOM_ACTION_LAYOUTS.single,
		customActionsDisplay: CUSTOM_ACTION_DISPLAY_MODES.icons,
		ribbonGroupOrder: [...DEFAULT_RIBBON_GROUP_ORDER].reverse(),
	});
	assert.equal(result.persisted, true);
	const restored = createPaintSettingsStore({ storage }).get();
	assert.deepEqual(restored.customActions, ['pencilTool', 'brushTool']);
	assert.equal(restored.customActionsLayout, CUSTOM_ACTION_LAYOUTS.single);
	assert.equal(restored.customActionsDisplay, CUSTOM_ACTION_DISPLAY_MODES.icons);
	assert.deepEqual(restored.ribbonGroupOrder, [...DEFAULT_RIBBON_GROUP_ORDER].reverse());
});

test('Custom Actions reject invalid persisted IDs and duplicate IDs', () => {
	const unknown = createPaintSettingsStore({
		storage: createStorage({ customActions: ['brushTool', 'injected-command'] }),
	});
	const duplicate = createPaintSettingsStore({
		storage: createStorage({ customActions: ['brushTool', 'brushTool'] }),
	});

	assert.deepEqual(unknown.get().customActions, []);
	assert.deepEqual(duplicate.get().customActions, []);
	assert.equal(createPaintSettingsStore({
		storage: createStorage({ customActionsLayout: 'invalid' }),
	}).get().customActionsLayout, CUSTOM_ACTION_LAYOUTS.grid);
	assert.equal(createPaintSettingsStore({
		storage: createStorage({ customActionsDisplay: 'invalid' }),
	}).get().customActionsDisplay, CUSTOM_ACTION_DISPLAY_MODES.labels);
	assert.deepEqual(createPaintSettingsStore({
		storage: createStorage({ ribbonGroupOrder: ['image', 'image'] }),
	}).get().ribbonGroupOrder, DEFAULT_RIBBON_GROUP_ORDER);
});
