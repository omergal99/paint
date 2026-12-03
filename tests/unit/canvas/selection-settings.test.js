import assert from 'node:assert/strict';
import test from 'node:test';
import { createSelectionSettings } from '../../../js/services/selection/selectionSettings.js';

test('Selection menu and sidebar frame-free toggles synchronize from either control', () => {
	const listeners = new Map();
	const toggles = [
		{ checked: false, matches: (selector) => selector === '[data-selection-preview-toggle]' },
		{ checked: false, matches: (selector) => selector === '[data-selection-preview-toggle]' },
	];
	const documentRef = {
		querySelectorAll: (selector) => selector === '[data-selection-preview-toggle]' ? toggles : [],
		getElementById: () => null,
		addEventListener: (type, listener) => listeners.set(type, listener),
		removeEventListener: (type) => listeners.delete(type),
	};
	const rootStyle = new Map();
	const root = {
		style: {
			getPropertyValue: (key) => rootStyle.get(key) || '',
			setProperty: (key, value) => rootStyle.set(key, value),
			removeProperty: (key) => rootStyle.delete(key),
		},
	};
	let changes = 0;
	const settings = createSelectionSettings({
		root,
		documentRef,
		initialPreview: true,
		onChange: () => { changes += 1; },
	});

	settings.start();
	assert.deepEqual(toggles.map(({ checked }) => checked), [true, true]);
	toggles[1].checked = false;
	listeners.get('change')({ target: toggles[1] });
	assert.deepEqual(toggles.map(({ checked }) => checked), [false, false]);
	assert.equal(changes, 1);

	const lazySidebarToggle = {
		checked: true,
		matches: (selector) => selector === '[data-selection-preview-toggle]',
	};
	toggles.push(lazySidebarToggle);
	listeners.get('focusin')({ target: lazySidebarToggle });
	assert.equal(lazySidebarToggle.checked, false);

	toggles[0].checked = true;
	listeners.get('change')({ target: toggles[0] });
	assert.deepEqual(toggles.map(({ checked }) => checked), [true, true, true]);
	assert.equal(changes, 2);

	settings.destroy();
	assert.equal(listeners.size, 0);
});
