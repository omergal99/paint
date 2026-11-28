import assert from 'node:assert/strict';
import test from 'node:test';
import { CUSTOM_ACTION_LAYOUTS, DEFAULT_SETTINGS, STORAGE_KEYS } from '../../../js/core/constants.js';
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

	const result = settings.set({
		customActions: ['pencilTool', 'brushTool'],
		customActionsLayout: CUSTOM_ACTION_LAYOUTS.single,
	});
	assert.equal(result.persisted, true);
	const restored = createPaintSettingsStore({ storage }).get();
	assert.deepEqual(restored.customActions, ['pencilTool', 'brushTool']);
	assert.equal(restored.customActionsLayout, CUSTOM_ACTION_LAYOUTS.single);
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
});
