import assert from 'node:assert/strict';
import test from 'node:test';
import { getStampColorOptions } from '../../../js/ui/BrushStudioPanel.js';

test('Stamp Colors keep the Paint palette hues and only three default neutrals', () => {
	const options = getStampColorOptions({
		palette: [
			'#000000',
			'#151515',
			'#3f3f3f',
			'#838383',
			'#c3c3c3',
			'#e7e7e7',
			'#ffffff',
			'#ef4444',
			'#2563eb',
		],
	});

	assert.deepEqual(options, ['#3f3f3f', '#c3c3c3', '#ffffff', '#ef4444', '#2563eb']);
});

test('Stamp Colors retain selected colors from outside the active Paint palette', () => {
	const options = getStampColorOptions({
		palette: ['#ef4444'],
		selectedColors: ['#00FF00', '#000000'],
	});

	assert.deepEqual(options, [
		'#3f3f3f',
		'#c3c3c3',
		'#ffffff',
		'#ef4444',
		'#00ff00',
		'#000000',
	]);
});
