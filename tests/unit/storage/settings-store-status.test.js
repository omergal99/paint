import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_SETTINGS, STORAGE_KEYS } from '../../../js/core/constants.js';
import { createPaintSettingsStore } from '../../../js/app/settingsStore.js';

const createStorage = (initialValue) => {
	const values = new Map(initialValue ? [[STORAGE_KEYS.settings, JSON.stringify(initialValue)]] : []);
	return {
		getItem: (key) => values.get(key) ?? null,
		setItem: (key, value) => values.set(key, String(value)),
	};
};

test('new settings default to a five-second status duration', () => {
	const settings = createPaintSettingsStore({ storage: createStorage() });
	assert.equal(settings.get().statusFlashDuration, 5000);
});

test('existing duration choices are preserved while new settings use the new default', () => {
	const oldDefault = createPaintSettingsStore({
		storage: createStorage({ statusFlashDuration: 2200 }),
	});
	const oldCustom = createPaintSettingsStore({
		storage: createStorage({ statusFlashDuration: 3400 }),
	});

	assert.equal(oldDefault.get().statusFlashDuration, 2200);
	assert.equal(oldCustom.get().statusFlashDuration, 3400);
	assert.equal(createPaintSettingsStore({ storage: createStorage() }).get().statusFlashDuration,
		DEFAULT_SETTINGS.statusFlashDuration);
});

test('frame-free selection visibility and canvas color ownership have safe defaults', () => {
	const settings = createPaintSettingsStore({ storage: createStorage() });
	assert.equal(settings.get().selectionPreviewWithoutFrame, false);
	assert.equal(settings.get().solidBackgroundColorCustomized, false);
	assert.equal(settings.get().keepSelectionFrameFixed, false);

	settings.set({
		selectionPreviewWithoutFrame: true,
		solidBackgroundColorCustomized: true,
	});

	assert.equal(settings.get().selectionPreviewWithoutFrame, true);
	assert.equal(settings.get().solidBackgroundColorCustomized, true);
});

test('legacy rotation mode migrates to the compatible natural-bounds default', () => {
	for (const legacyValue of [false, true]) {
		const settings = createPaintSettingsStore({
			storage: createStorage({ rotateSelectionFrameWithContent: legacyValue }),
		});
		assert.equal(settings.get().keepSelectionFrameFixed, false);
		assert.equal(Object.hasOwn(settings.get(), 'rotateSelectionFrameWithContent'), false);
	}

	const settings = createPaintSettingsStore({ storage: createStorage() });
	settings.set({ keepSelectionFrameFixed: true });
	assert.equal(settings.get().keepSelectionFrameFixed, true);
});

test('all valid legacy solid colors are preserved as explicitly chosen colors', () => {
	for (const color of ['#ffffff', '#1e90ff', '#1a1a1a']) {
		const legacy = createPaintSettingsStore({
			storage: createStorage({ solidBackgroundColor: color }),
		});
		assert.equal(legacy.get().solidBackgroundColor, color);
		assert.equal(legacy.get().solidBackgroundColorCustomized, true);
	}

	const fresh = createPaintSettingsStore({ storage: createStorage() });
	assert.equal(fresh.get().solidBackgroundColor, DEFAULT_SETTINGS.solidBackgroundColor);
	assert.equal(fresh.get().solidBackgroundColorCustomized, false);
});
