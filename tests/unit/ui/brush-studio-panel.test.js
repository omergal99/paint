import assert from 'node:assert/strict';
import test from 'node:test';
import {
	getAdditionalStampColors,
	getStampColorOptions,
	mapBrushSizeToPreview,
} from '../../../js/ui/BrushStudioPanel.js';
import { COLOR_PALETTES } from '../../../js/utils/color.js';

test('Brush preview keeps small sizes true and continues scaling larger sizes within the frame', () => {
	const maxDisplaySize = 72;
	const sizes = [1, 16, 40, 64, 100, 150, 300].map((size) => (
		mapBrushSizeToPreview({ size, maxDisplaySize })
	));

	assert.equal(sizes[0], 1);
	assert.equal(sizes[1], 16);
	for (let index = 1; index < sizes.length; index += 1) {
		assert.ok(sizes[index] > sizes[index - 1], 'each larger brush remains visibly larger');
		assert.ok(sizes[index] <= maxDisplaySize, 'preview size stays inside the frame');
	}
	assert.equal(sizes.at(-1), maxDisplaySize);
});

test('Brush preview continues scaling when scatter reduces the available stamp size', () => {
	const maxDisplaySize = 42;
	const sizes = [16, 30, 75, 150, 300].map((size) => (
		mapBrushSizeToPreview({ size, maxDisplaySize })
	));

	for (let index = 1; index < sizes.length; index += 1) {
		assert.ok(sizes[index] > sizes[index - 1]);
		assert.ok(sizes[index] <= maxDisplaySize);
	}
	assert.equal(sizes.at(-1), maxDisplaySize);
});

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

test('Stamp Colors add twelve distinct saturated colors without extra blacks or grays', () => {
	const palette = COLOR_PALETTES[0];
	const additionalColors = getAdditionalStampColors({ palette });
	const options = getStampColorOptions({ palette, additionalColors });

	assert.deepEqual(additionalColors, [
		'#880015',
		'#ed1c24',
		'#ff7f27',
		'#fff200',
		'#22b14c',
		'#00a2e8',
		'#3f48cc',
		'#a349a4',
		'#b97a57',
		'#ffc90e',
		'#efe4b0',
		'#b5e61d',
	]);
	assert.ok(additionalColors.every((color) => !palette.includes(color)));
	assert.equal(options.length, 36);
	assert.deepEqual(options.slice(0, 3), ['#3f3f3f', '#c3c3c3', '#ffffff']);
	assert.ok(!options.includes('#000000'));
});
