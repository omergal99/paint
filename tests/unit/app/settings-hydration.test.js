import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveSolidCanvasColor } from '../../../js/app/settingsHydration.js';

test('theme defaults change only an uncustomized solid canvas color', () => {
	assert.equal(resolveSolidCanvasColor({ darkMode: false }), '#ffffff');
	assert.equal(resolveSolidCanvasColor({ darkMode: true }), '#1a1a1a');
	assert.equal(resolveSolidCanvasColor({
		darkMode: true,
		color: '#fa8072',
		customized: true,
	}), '#fa8072');
	assert.equal(resolveSolidCanvasColor({
		darkMode: false,
		color: '#fa8072',
		customized: true,
	}), '#fa8072');
});
